/**
 * Room store: one external store that mirrors the Trystero room.
 *
 * React reads it through `useRoom()` (`useSyncExternalStore`). The Three.js
 * render loop calls `getSnapshot()` directly, so no React render ever sits
 * between the network and a frame.
 */

import { useSyncExternalStore } from 'react';

import { activeParticipants } from '@/games/resolvers';
import {
  planDefuse,
  planProposal,
  planReturnToLobby,
  planStartGame,
  planTick,
  type HostView,
} from '@/network/host';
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
  GameId,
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
};

interface Secret {
  round: number;
  move: Move;
  salt: string;
}

const NAME_KEY = 'nash.party.name';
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
let verifyCache = new Map<string, { key: string; ok: boolean }>();
let busyVerifying = false;
let lastError: string | null = null;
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
  return `nash.party.secret.${roomId}`;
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
    };
  });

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
    hostPresent: s.isHost || present.includes(s.hostId),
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
    presentIds: presentIds(s),
    commits: view.commits,
    reveals: view.reveals,
    verified: view.verified,
    now: Date.now(),
  };
}

function hostTick(): void {
  const s = session;
  if (s === null || !s.isHost) {
    return;
  }
  for (let i = 0; i < 4; i += 1) {
    const next = planTick(hostView(s));
    if (next === null) {
      return;
    }
    void s.match.set(next);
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
    s.reveal.get()?.round === match.round
  ) {
    return;
  }
  const me = s.self.userId;
  const participants = activeParticipants(match);
  if (!participants.includes(me) || match.forfeited.includes(me)) {
    return;
  }
  const commits = definedEntries(s.commit.getAll());
  const everyoneLocked = participants
    .filter((id) => !match.forfeited.includes(id))
    .every((id) => commits[id]?.round === match.round);
  if (everyoneLocked) {
    void s.reveal.set({ round: secret.round, move: secret.move, salt: secret.salt });
  }
}

function onNetworkChange(): void {
  emit();
  maybeReveal();
  hostTick();
  void verifyReveals();
}

function bind(s: Session): void {
  joinOrder = [];
  verifyCache = new Map();
  restoreSecret(s.roomId);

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
    s.defuse.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      const next = planDefuse(hostView(s), context.userId, data.round);
      if (next !== null) {
        void s.match.set(next);
        emit();
      }
    }),
    s.propose.onMessage((data, context) => {
      if (!s.isHost) {
        return;
      }
      const next = planProposal(hostView(s), context.userId, data.round, data.split);
      if (next !== null) {
        void s.match.set(next);
        emit();
      }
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

async function connect(roomId: string, create: boolean): Promise<void> {
  lastError = null;
  snapshot = { ...IDLE, status: 'connecting', roomId };
  for (const listener of listeners) {
    listener();
  }
  try {
    const s = await openSession({ create, roomId });
    session = s;
    bind(s);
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
  clockOffset = 0;
  if (s !== null) {
    sessionStorage.removeItem(secretKey(s.roomId));
    await s.leave();
  }
  snapshot = IDLE;
  for (const listener of listeners) {
    listener();
  }
}

/** Creates a room and returns its full id (`ABCD~hostId`). */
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

/** Host: start `game` with everyone currently connected. */
export function startGame(game: GameId): boolean {
  const s = session;
  if (s === null || !s.isHost) {
    return false;
  }
  const next = planStartGame(s.match.get(), game, presentIds(s), Date.now());
  if (next === null) {
    return false;
  }
  void s.match.set(next);
  emit();
  return true;
}

/** Host: leave the results screen. */
export function returnToLobby(): void {
  const s = session;
  if (s === null || !s.isHost) {
    return;
  }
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
  if (
    match.phase !== 'COMMIT' ||
    !activeParticipants(match).includes(me) ||
    s.commit.get()?.round === match.round
  ) {
    return;
  }
  const salt = generateSalt();
  const hash = await hashMove(move, salt, { round: match.round, userId: me });
  secret = { round: match.round, move, salt };
  persistSecret(s.roomId);
  await s.commit.set({ round: match.round, hash });
  onNetworkChange();
}

/** Volunteer's Dilemma: ask the host to register a defuse. */
export function defuseBomb(): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  if (s.isHost) {
    const next = planDefuse(hostView(s), s.self.userId, round);
    if (next !== null) {
      void s.match.set(next);
      emit();
    }
    return;
  }
  void s.defuse.send({ round });
}

/** Pirate captain: publish a split for the crew to vote on. */
export function submitProposal(split: Record<string, number>): void {
  const s = session;
  if (s === null) {
    return;
  }
  const round = s.match.get().round;
  if (s.isHost) {
    const next = planProposal(hostView(s), s.self.userId, round, split);
    if (next !== null) {
      void s.match.set(next);
      emit();
    }
    return;
  }
  void s.propose.send({ round, split });
}
