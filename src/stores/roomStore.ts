/**
 * Room store: one external store that mirrors the Trystero room.
 *
 * React reads it through `useRoom()` (`useSyncExternalStore`). The Three.js
 * render loop calls `getSnapshot()` directly, so no React render ever sits
 * between the network and a frame.
 */

import { useSyncExternalStore } from 'react';

import { activeParticipants } from '@/games/resolvers';
import { loadDictionary } from '@/games/resolvers/categories';
import {
  planAddBots,
  planRemoveBots,
  planBegin,
  planGrip,
  planJab,
  planPass,
  planReady,
  planReturnToLobby,
  planSetReadyPercent,
  planStartGame,
  planStartGauntlet,
  humansHaveLocked,
  planSyncBots,
  planTick,
  type HostStep,
  type HostView,
  type LiveSecret,
} from '@/network/host';
import {
  acceptChatMessage,
  appendChat,
  cleanChatBody,
  cleanChatName,
  EMOTE_GLYPH,
  type ChatLine,
} from '@/network/chat';
import { pushEmote } from '@/stage/emoteBus';
import { generateSalt, hashMove, verifyMove } from '@/network/crypto';
import { generateRoomCode, openSession, type Session } from '@/network/p2p';
import {
  cumulativeLedger,
  cumulativeScores,
  deriveResults,
  type ResultsView,
} from '@/stores/derive';
import type {
  CommitPayload,
  EmoteId,
  GameId,
  JabTrick,
  Ledger,
  MatchState,
  Move,
  Player,
  RevealPayload,
} from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

export type RoomStatus = 'idle' | 'connecting' | 'ready' | 'error';

export interface RoomSnapshot {
  status: RoomStatus;
  error: string | null;
  roomId: string;
  code: string;
  selfId: string;
  hostId: string;
  isHost: boolean;
  hostPresent: boolean;
  players: Player[];
  match: MatchState;
  commits: Record<string, CommitPayload>;
  reveals: Record<string, RevealPayload>;
  /** Reveal verification for the current round. */
  verified: Record<string, boolean>;
  /** The move this device has locked in for the current round. */
  myMove: Move | null;
  locked: boolean;
  results: ResultsView | null;
  scores: Record<string, number>;
  ledger: Ledger;
  /** Live bomb typing, keyed by player id. Not part of the match. */
  drafts: Record<string, string>;
  /** Room chat. Ephemeral, and not part of the match. */
  chat: readonly ChatLine[];
}

const IDLE: RoomSnapshot = {
  status: 'idle',
  error: null,
  roomId: '',
  code: '',
  selfId: '',
  hostId: '',
  isHost: false,
  hostPresent: false,
  players: [],
  match: EMPTY_MATCH,
  commits: {},
  reveals: {},
  verified: {},
  myMove: null,
  locked: false,
  results: null,
  scores: {},
  ledger: {},
  drafts: {},
  chat: [],
};

interface Secret {
  round: number;
  move: Move;
  salt: string;
}

const NAME_KEY = 'nashparty.name';
const TICK_MS = 400;
const HUE_COUNT = 12;

let session: Session | null = null;
let snapshot: RoomSnapshot = IDLE;
let connecting: { roomId: string; promise: Promise<void> } | null = null;
let teardown: (() => void)[] = [];
let tickTimer: ReturnType<typeof setInterval> | null = null;
let clockOffset = 0;
let joinOrder: string[] = [];
let secret: Secret | null = null;
let liveSecret: LiveSecret | null = null;
let verifyCache = new Map<string, { key: string; ok: boolean }>();
let busyVerifying = false;
let lastError: string | null = null;
let drafts: Record<string, string> = {};
let draftRound = -1;
let chat: readonly ChatLine[] = [];
let lastBotDraft = '';
const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot(): RoomSnapshot {
  return snapshot;
}

export function useRoom(): RoomSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Host wall-clock estimate, used for countdowns. */
export function getHostNow(): number {
  return Date.now() - clockOffset;
}

export function getSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}

export function saveName(name: string): void {
  localStorage.setItem(NAME_KEY, name.trim());
}

function hueFor(userId: string): number {
  let hash = 0;
  for (const char of userId) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash % HUE_COUNT;
}

function secretKey(roomId: string): string {
  return `nashparty.secret.${roomId}`;
}

function liveKey(roomId: string): string {
  return `nashparty.live.${roomId}`;
}

function rememberSecret(next: LiveSecret | null, roomId: string): void {
  liveSecret = next;
  if (next === null) {
    sessionStorage.removeItem(liveKey(roomId));
  } else {
    sessionStorage.setItem(liveKey(roomId), JSON.stringify(next));
  }
}

function restoreLive(roomId: string): void {
  const raw = sessionStorage.getItem(liveKey(roomId));
  if (raw === null) {
    liveSecret = null;
    return;
  }
  try {
    liveSecret = JSON.parse(raw) as LiveSecret;
  } catch {
    liveSecret = null;
  }
}

function applyStep(s: Session, step: HostStep | null): void {
  if (step === null) {
    return;
  }
  if (step.secret !== undefined) {
    rememberSecret(step.secret, s.roomId);
  }
  void s.match.set(step.match);
  emit();
}

function persistSecret(roomId: string): void {
  if (secret === null) {
    sessionStorage.removeItem(secretKey(roomId));
  } else {
    sessionStorage.setItem(secretKey(roomId), JSON.stringify(secret));
  }
}

function restoreSecret(roomId: string): void {
  const raw = sessionStorage.getItem(secretKey(roomId));
  if (raw === null) {
    return;
  }
  try {
    secret = JSON.parse(raw) as Secret;
  } catch {
    secret = null;
  }
}

function presentIds(s: Session): string[] {
  return [s.self.userId, ...Object.keys(s.room.getUsers())];
}

/** Humans plus bots, unless a guest has arrived and the round is over. */
function planningIds(s: Session): string[] {
  const humans = presentIds(s);
  const match = s.match.get();
  const guests = humans.filter((id) => id !== match.hostUserId);
  const midRound = match.phase !== 'LOBBY' && match.phase !== 'RESULTS' && match.phase !== 'DRUM';
  const includeBots = match.bots.length > 0 && (guests.length === 0 || midRound);
  const botIds = includeBots ? match.bots.map((bot) => bot.id) : [];
  return [...humans, ...botIds.filter((id) => !humans.includes(id))];
}

function noteDraft(round: number, userId: string, text: string): void {
  const match = session?.match.get();
  if (match === undefined || round !== match.round) {
    return;
  }
  if (draftRound !== round) {
    drafts = {};
    draftRound = round;
  }
  drafts = { ...drafts, [userId]: text.slice(0, 24) };
}

function definedEntries<T>(all: Readonly<Record<string, T | null>>): Record<string, T> {
  const result: Record<string, T> = {};
  for (const [id, value] of Object.entries(all)) {
    if (value !== null) {
      result[id] = value;
    }
  }
  return result;
}

function buildSnapshot(s: Session, status: RoomStatus, error: string | null): RoomSnapshot {
  const match = s.match.get();
  const present = presentIds(s);
  const profiles = definedEntries(s.profile.getAll());

  const ordered = [
    ...present.filter((id) => id === s.hostId),
    ...joinOrder.filter((id) => present.includes(id) && id !== s.hostId),
    ...present.filter((id) => id !== s.hostId && !joinOrder.includes(id)),
  ];
  const players: Player[] = ordered.map((id) => {
    const profile = profiles[id];
    return {
      id,
      name: profile?.name ?? `Player ${id.slice(0, 4)}`,
      hue: profile?.hue ?? hueFor(id),
      isHost: id === s.hostId,
      isSelf: id === s.self.userId,
      isBot: false,
    };
  });
  for (const bot of match.bots) {
    if (players.some((player) => player.id === bot.id)) {
      continue;
    }
    players.push({
      id: bot.id,
      name: bot.name,
      hue: bot.hue,
      isHost: false,
      isSelf: false,
      isBot: true,
    });
  }

  const commits = Object.fromEntries(
    Object.entries(definedEntries(s.commit.getAll())).filter(
      ([, c]) => c.round === match.round,
    ),
  );
  const reveals = Object.fromEntries(
    Object.entries(definedEntries(s.reveal.getAll())).filter(
      ([, r]) => r.round === match.round,
    ),
  );
  const verified: Record<string, boolean> = {};
  for (const id of Object.keys(reveals)) {
    const entry = verifyCache.get(id);
    const reveal = reveals[id];
    const commit = commits[id];
    if (
      entry !== undefined &&
      reveal !== undefined &&
      commit !== undefined &&
      entry.key === verifyKey(id, commit, reveal)
    ) {
      verified[id] = entry.ok;
    }
  }

  const results = deriveResults(match, reveals, verified);
  const locked = commits[s.self.userId] !== undefined;

  return {
    status,
    error,
    roomId: s.roomId,
    code: s.code,
    selfId: s.self.userId,
    hostId: s.hostId,
    isHost: s.isHost,
    // Until the host's state arrives we do not know who the host is, which is
    // different from the host having left.
    hostPresent: s.isHost || s.hostId === '' || present.includes(s.hostId),
    players,
    match,
    commits,
    reveals,
    verified,
    myMove: secret !== null && secret.round === match.round ? secret.move : null,
    locked,
    results,
    scores: cumulativeScores(match, results),
    ledger: cumulativeLedger(match, results),
    drafts: draftRound === match.round ? drafts : {},
    chat,
  };
}

function emit(): void {
  if (session !== null) {
    snapshot = buildSnapshot(session, 'ready', lastError);
  }
  for (const listener of listeners) {
    listener();
  }
}

function verifyKey(id: string, commit: CommitPayload, reveal: RevealPayload): string {
  return `${id}|${commit.round}|${commit.hash}|${reveal.round}|${JSON.stringify(reveal.move)}|${reveal.salt}`;
}

/** Re-hashes every fresh reveal against its commit. */
async function verifyReveals(): Promise<void> {
  if (session === null || busyVerifying) {
    return;
  }
  busyVerifying = true;
  try {
    const s = session;
    const commits = definedEntries(s.commit.getAll());
    const reveals = definedEntries(s.reveal.getAll());
    let changed = false;
    for (const [id, reveal] of Object.entries(reveals)) {
      const commit = commits[id];
      if (commit === undefined || commit.round !== reveal.round) {
        continue;
      }
      const key = verifyKey(id, commit, reveal);
      if (verifyCache.get(id)?.key === key) {
        continue;
      }
      const ok = await verifyMove(commit.hash, reveal.move, reveal.salt, {
        round: reveal.round,
        userId: id,
      });
      verifyCache.set(id, { key, ok });
      changed = true;
    }
    if (changed) {
      onNetworkChange();
    }
  } finally {
    busyVerifying = false;
  }
}

function hostView(s: Session): HostView {
  const match = s.match.get();
  const view = buildSnapshot(s, 'ready', null);
  return {
    match,
    presentIds: planningIds(s),
    commits: view.commits,
    reveals: view.reveals,
    verified: view.verified,
    now: Date.now(),
    secret: liveSecret,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

let hostTickQueued = false;

/**
 * Runs `hostTick` on a fresh task. `match.set` notifies listeners synchronously,
 * before the write is queued. A tick run from inside that notification would
 * queue its own write first, and the shared state would then keep the older
 * value and silently drop the newer one.
 */
function scheduleHostTick(): void {
  if (hostTickQueued) {
    return;
  }
  hostTickQueued = true;
  setTimeout(() => {
    hostTickQueued = false;
    hostTick();
  }, 0);
}

function publishDraft(s: Session, draft: { userId: string; round: number; text: string }): void {
  const key = `${draft.userId}:${draft.text}`;
  if (key === lastBotDraft) {
    return;
  }
  lastBotDraft = key;
  noteDraft(draft.round, draft.userId, draft.text);
  if (draft.userId !== s.self.userId) {
    void s.draft.send({ round: draft.round, text: draft.text });
  }
}

function hostTick(): void {
  const s = session;
  if (s === null || !s.isHost) {
    return;
  }
  const synced = planSyncBots(s.match.get(), presentIds(s), Date.now());
  if (synced !== null) {
    void s.match.set(synced);
    emit();
  }
  for (let i = 0; i < 4; i += 1) {
    const current = s.match.get();
    const step = planTick(hostView(s));
    if (step === null) {
      return;
    }
    if (step.draft !== undefined) {
      publishDraft(s, step.draft);
    }
    if (step.secret !== undefined) {
      rememberSecret(step.secret, s.roomId);
    }
    if (step.match === current) {
      emit();
      return;
    }
    void s.match.set(step.match);
  }
}

/** Reveals this device's move once every commitment is visible locally. */
function maybeReveal(): void {
  const s = session;
  if (s === null || secret === null) {
    return;
  }
  const match = s.match.get();
  if (
    (match.phase !== 'COMMIT' && match.phase !== 'REVEAL') ||
    secret.round !== match.round ||
    s.reveal.get()?.round === match.round ||
    (match.game === 'overclock' && match.phase === 'COMMIT')
  ) {
    return;
  }
  const me = s.self.userId;
  const participants = activeParticipants(match);
  if (!participants.includes(me) || match.forfeited.includes(me)) {
    return;
  }
  const commits = definedEntries(s.commit.getAll());
  const everyoneLocked = humansHaveLocked(
    participants,
    match.forfeited,
    match.bots.map((bot) => bot.id),
    commits,
    match.round,
  );
  if (everyoneLocked) {
    void s.reveal.set({ round: secret.round, move: secret.move, salt: secret.salt });
  }
}

function onNetworkChange(): void {
  // Pass the Bomb checks words against a full word list. Fetch it during the
  // ready screen so it is in place before the bomb is lit.
  if (session?.match.get().game === 'pass-the-bomb') {
    void loadDictionary();
  }
  emit();
  maybeReveal();
  scheduleHostTick();
  void verifyReveals();
}

function bind(s: Session): void {
  joinOrder = [];
  verifyCache = new Map();
  restoreSecret(s.roomId);
  restoreLive(s.roomId);

  const name = getSavedName() || `Player ${s.self.userId.slice(0, 4)}`;
  void s.profile.set({ name, hue: hueFor(s.self.userId) });

  teardown = [
    s.room.onUserJoin(
      ({ userId }) => {
        if (!joinOrder.includes(userId)) {
          joinOrder.push(userId);
        }
        if (userId !== s.self.userId) {
          // A peer connected, so any earlier "could not connect" notice is stale.
          lastError = null;
        }
        onNetworkChange();
      },
      { replay: true },
    ),
    s.room.onUserLeave(() => onNetworkChange()),
    s.match.onChange(
      (match, context) => {
        if (match.hostUserId !== '') {
          s.hostId = match.hostUserId;
          s.isHost = match.hostUserId === s.self.userId;
        }
        if (context.userId !== s.self.userId && match.stamp > 0) {
          clockOffset = Date.now() - match.stamp;
        }
        if (secret !== null && secret.round < match.round) {
          secret = null;
          persistSecret(s.roomId);
        }
        onNetworkChange();
      },
      { replay: true },
    ),
    s.profile.onChange(() => emit()),
    s.commit.onChange(() => onNetworkChange()),
    s.reveal.onChange(() => onNetworkChange()),
    s.ready.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      const next = planReady(hostView(s), context.userId, data.ready);
      if (next !== null) {
        void s.match.set(next);
        emit();
        scheduleHostTick();
      }
    }),
    s.pass.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      applyStep(s, planPass(hostView(s), context.userId, data.round, data.word));
    }),
    s.grip.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      const next = planGrip(hostView(s), context.userId, data.round, data.holding);
      if (next !== null) {
        void s.match.set(next);
        emit();
      }
    }),
    s.jab.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      const next = planJab(hostView(s), context.userId, data.round, data.target, data.trick);
      if (next !== null) {
        void s.match.set(next);
        emit();
      }
    }),
    s.emote.onMessage((data, context) => {
      pushEmote(context.userId, data.emote);
    }),
    s.chat.onMessage((data, context) => {
      const line = acceptChatMessage(data, context.userId);
      if (line !== null) {
        rememberChat(line);
      }
    }),
    s.draft.onMessage((data, context) => {
      noteDraft(data.round, context.userId, data.text);
      emit();
    }),
    s.onError((error) => {
      const messages: Record<string, string> = {
        'room-full': 'This room is full.',
        banned: 'You were removed from this room.',
        'decrypt-failed': 'Could not decrypt the room. Check the invite link.',
        'relay-failed': 'Could not reach any signaling relay.',
        'peer-connect-failed':
          'Could not connect to a player. Their network may block peer-to-peer connections.',
      };
      const message = messages[error.code];
      if (message === undefined) {
        // Per-peer handshake hiccups (for example "DTLS fingerprint missing" when
        // a connection attempt is torn down mid-handshake) are retried by
        // Trystero and do not affect the room, so they are not shown to players.
        console.warn(`Trystero ${error.code}: ${error.message}`);
        return;
      }
      lastError = message;
      emit();
    }),
  ];

  tickTimer = setInterval(() => {
    maybeReveal();
    hostTick();
  }, TICK_MS);
}

/** Publishes this tab as the host when the room has none yet. */
async function claimHost(s: Session): Promise<void> {
  const current = s.match.get();
  if (current.hostUserId !== '') {
    s.hostId = current.hostUserId;
    s.isHost = current.hostUserId === s.self.userId;
    return;
  }
  if (!s.isHost) {
    return;
  }
  try {
    await s.match.set({ ...current, hostUserId: s.self.userId });
  } catch (error) {
    const latest = s.match.get();
    if (latest.hostUserId !== '' && latest.hostUserId !== s.self.userId) {
      s.hostId = latest.hostUserId;
      s.isHost = false;
      return;
    }
    throw error instanceof Error ? error : new Error('Could not claim the room.');
  }
}

async function connect(roomId: string, create: boolean): Promise<void> {
  lastError = null;
  chat = [];
  snapshot = { ...IDLE, status: 'connecting', roomId };
  for (const listener of listeners) {
    listener();
  }
  try {
    const s = await openSession({ create, roomId });
    session = s;
    bind(s);
    await claimHost(s);
    emit();
  } catch (error) {
    session = null;
    snapshot = {
      ...IDLE,
      status: 'error',
      roomId,
      error: error instanceof Error ? error.message : 'Could not join the room.',
    };
    for (const listener of listeners) {
      listener();
    }
  } finally {
    connecting = null;
  }
}

/** Leaves the current room, if any. */
export async function leaveRoom(): Promise<void> {
  const s = session;
  session = null;
  connecting = null;
  for (const off of teardown) {
    off();
  }
  teardown = [];
  if (tickTimer !== null) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
  secret = null;
  liveSecret = null;
  drafts = {};
  draftRound = -1;
  chat = [];
  clockOffset = 0;
  if (s !== null) {
    sessionStorage.removeItem(secretKey(s.roomId));
    sessionStorage.removeItem(liveKey(s.roomId));
    await s.leave();
  }
  snapshot = IDLE;
  for (const listener of listeners) {
    listener();
  }
}

/** Creates a room and returns its 8-digit code. */
export async function createRoom(): Promise<string> {
  await leaveRoom();
  const code = generateRoomCode();
  connecting = { roomId: code, promise: connect(code, true) };
  await connecting.promise;
  if (snapshot.status !== 'ready') {
    throw new Error(snapshot.error ?? 'Could not create the room.');
  }
  return snapshot.roomId;
}

/** Joins `roomId` once. Safe to call repeatedly for the same room. */
export async function ensureRoom(roomId: string): Promise<void> {
  if (session?.roomId === roomId) {
    return;
  }
  if (connecting?.roomId === roomId) {
    await connecting.promise;
    return;
  }
  // Claim the room synchronously so a second caller (StrictMode mounts effects
  // twice) waits on this attempt instead of joining the same room again.
  const promise = leaveRoom().then(() => connect(roomId, false));
  connecting = { roomId, promise };
  await promise;
}

/** Updates the local display name, here and for peers. */
export function updateName(name: string): void {
  const clean = name.trim().slice(0, 16);
  saveName(clean);
  if (session !== null && clean !== '') {
    void session.profile.set({ name: clean, hue: hueFor(session.self.userId) });
    emit();
  }
}

/** Host: send Chaos, Coward, and Greedy home. Only from the lobby. */
export function removeBots(): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const next = planRemoveBots(s.match.get(), Date.now());
  if (next === null) {
    return false;
  }
  void s.match.set(next);
  emit();
  return true;
}

/** Host: seat Chaos, Coward, and Greedy. */
export function addBots(): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const next = planAddBots(s.match.get(), Date.now());
  if (next === null) {
    return false;
  }
  void s.match.set(next);
  emit();
  return true;
}

/** Host: shuffle all five games and open the first. */
export function startGauntlet(): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const next = planStartGauntlet(s.match.get(), planningIds(s), Date.now());
  if (next === null) {
    return false;
  }
  rememberSecret(null, s.roomId);
  void s.match.set(next);
  emit();
  scheduleHostTick();
  return true;
}

function rememberChat(line: ChatLine): void {
  const next = appendChat(chat, line);
  if (next === chat) {
    return;
  }
  chat = next;
  emit();
}

function selfChatProfile(s: Session): { name: string; hue: number } | null {
  const player = snapshot.players.find((item) => item.id === s.self.userId);
  const name = cleanChatName(player?.name ?? getSavedName());
  if (name === null) {
    return null;
  }
  return { name, hue: player?.hue ?? hueFor(s.self.userId) };
}

function publishChat(s: Session, line: ChatLine): void {
  rememberChat(line);
  void s.chat.send({
    id: line.id,
    name: line.name,
    hue: line.hue,
    body: line.body,
    at: line.at,
    emote: line.emote,
  });
}

/** Broadcast a reaction. The stage plays it from this player's pawn. */
export function sendEmote(emote: EmoteId): void {
  const s = session;
  if (s === null) {
    return;
  }
  pushEmote(s.self.userId, emote);
  void s.emote.send({ emote });
}

/** Sends a one-tap reaction into the chat and out of this player's pawn. */
export function sendQuickReply(emote: EmoteId): boolean {
  const s = session;
  if (s === null) {
    return false;
  }
  const profile = selfChatProfile(s);
  if (profile === null) {
    return false;
  }
  sendEmote(emote);
  publishChat(s, {
    id: crypto.randomUUID(),
    userId: s.self.userId,
    name: profile.name,
    hue: profile.hue,
    body: EMOTE_GLYPH[emote],
    at: Date.now(),
    emote,
  });
  return true;
}

/** Sends a typed line to everyone in the room. */
export function sendChat(body: string): boolean {
  const s = session;
  if (s === null) {
    return false;
  }
  const text = cleanChatBody(body);
  const profile = selfChatProfile(s);
  if (text === null || profile === null) {
    return false;
  }
  publishChat(s, {
    id: crypto.randomUUID(),
    userId: s.self.userId,
    name: profile.name,
    hue: profile.hue,
    body: text,
    at: Date.now(),
    emote: null,
  });
  return true;
}

/** Tell the room what the bomb holder is typing. Throttle at the call site. */
export function sendDraft(text: string): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  noteDraft(round, s.self.userId, text);
  void s.draft.send({ round, text: text.slice(0, 24) });
  emit();
}

/** Host: open `game` on the ready screen. It begins once enough players are ready. */
export function startGame(game: GameId): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const next = planStartGame(s.match.get(), game, planningIds(s), Date.now());
  if (next === null) {
    return false;
  }
  rememberSecret(null, s.roomId);
  void s.match.set(next);
  emit();
  return true;
}

/** Marks this player ready or not ready on the ready screen. */
export function setReady(ready: boolean): void {
  const s = session;
  if (s === null) {
    return;
  }
  if (s.isHost) {
    const next = planReady(hostView(s), s.self.userId, ready);
    if (next !== null) {
      void s.match.set(next);
      emit();
      scheduleHostTick();
    }
    return;
  }
  void s.ready.send({ ready });
}

/** Host: begin now, without waiting for everyone who is not ready yet. */
export function beginNow(): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const started = planBegin(s.match.get(), planningIds(s), Date.now());
  if (started === null) {
    return false;
  }
  rememberSecret(started.secret, s.roomId);
  void s.match.set(started.match);
  emit();
  return true;
}

/** Host: choose what share of the room must be ready before a game begins. */
export function setReadyPercent(percent: number): void {
  const s = session;
  if (s === null || !s.isHost) {
    return;
  }
  const next = planSetReadyPercent(s.match.get(), percent, Date.now());
  if (next !== null) {
    void s.match.set(next);
    emit();
  }
}

/** Host: leave the results screen. */
export function returnToLobby(): void {
  const s = session;
  if (s === null || !s.isHost) {
    return;
  }
  rememberSecret(null, s.roomId);
  void s.match.set(planReturnToLobby(s.match.get(), Date.now()));
  emit();
}

/** Host: play the same game again with everyone who is here. */
export function rematch(): boolean {
  const game = session?.match.get().game;
  return game === null || game === undefined ? false : startGame(game);
}

/** Phase 1: hash the move with a fresh salt and publish only the hash. */
export async function lockIn(move: Move): Promise<void> {
  const s = session;
  if (s === null) {
    return;
  }
  const match = s.match.get();
  const me = s.self.userId;
  const already = s.commit.get()?.round === match.round;
  if (match.phase !== 'COMMIT' || !activeParticipants(match).includes(me)) {
    return;
  }
  if (already && match.game !== 'overclock') {
    return;
  }
  const salt = generateSalt();
  const hash = await hashMove(move, salt, { round: match.round, userId: me });
  secret = { round: match.round, move, salt };
  persistSecret(s.roomId);
  await s.commit.set({ round: match.round, hash });
  onNetworkChange();
}

/** Pass the Bomb: offer a word to the host. */
export function passBomb(word: string): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  if (s.isHost) {
    applyStep(s, planPass(hostView(s), s.self.userId, round, word));
    return;
  }
  void s.pass.send({ round, word });
}

/** Dead Man's Switch: tell the host you are holding or that you let go. */
export function setGrip(holding: boolean): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  if (s.isHost) {
    const next = planGrip(hostView(s), s.self.userId, round, holding);
    if (next !== null) {
      void s.match.set(next);
      emit();
    }
    return;
  }
  void s.grip.send({ round, holding });
}

/** Dead Man's Switch: spend banked points to rattle one friend. */
export function jabPlayer(target: string, trick: JabTrick): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  if (s.isHost) {
    const next = planJab(hostView(s), s.self.userId, round, target, trick);
    if (next !== null) {
      void s.match.set(next);
      emit();
    }
    return;
  }
  void s.jab.send({ round, target, trick });
}
