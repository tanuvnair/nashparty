/**
 * Pure host-side transitions. The verified admin feeds the current room view
 * to these functions and writes any returned state. Keeping them pure makes
 * every phase change unit-testable without a network.
 */

import {
  BOTS,
  botBombDelayMs,
  botBombWord,
  botCommitMove,
  botDraftText,
  botHoldMs,
  botRoll,
} from '@/games/bots';
import { judgeWord, pickCategory } from '@/games/resolvers/categories';
import { rollBlowMs, SWITCH_COST, switchPoints } from '@/games/resolvers/deadSwitch';
import {
  GAME_META,
  activeParticipants,
  resolveGame,
} from '@/games/resolvers';
import {
  REACTOR_BURST_MS,
  REACTOR_REVEAL_MS,
  reactorChunk,
  replayReactor,
  rollCap,
} from '@/games/resolvers/overclock';
import { PASS_POINTS, rollFuseMs } from '@/games/resolvers/passTheBomb';
import type {
  BombLive,
  CommitPayload,
  DraftPayload,
  GameId,
  JabTrick,
  Ledger,
  LedgerEntry,
  LiveState,
  MatchState,
  Move,
  ReactorLive,
  RevealPayload,
  SwitchGrip,
  SwitchLive,
} from '@/types/game';
import { EMPTY_MATCH, GAME_IDS } from '@/types/game';

export const COMMIT_MS = 45_000;
export const REVEAL_MS = 15_000;
export const DRUM_MS = 1_500;
export const DRUM_REDUCED_MS = 400;
export const RESULTS_BEAT_MS = 4_000;
export const GAUNTLET_ROUNDS = 5;
export const FINALE_INDEX = GAUNTLET_ROUNDS - 1;
export const FINALE_SCALE = 2;

/** Hidden numbers that must never ride along in the shared match. */
export interface LiveSecret {
  deal: number;
  fuseEndsAt: number | null;
  blowAt: number | null;
  capacity: number | null;
}

export interface HostStep {
  match: MatchState;
  /** Set when the hidden timer or cap changed. Omit to leave the host's secret alone. */
  secret?: LiveSecret | null;
  /** Ephemeral typing. Never written onto the match. */
  draft?: DraftPayload & { userId: string };
}

export interface StartedGame {
  match: MatchState;
  secret: LiveSecret | null;
}

export interface HostView {
  match: MatchState;
  /** Everyone currently connected, including the host. */
  presentIds: string[];
  commits: Record<string, CommitPayload>;
  reveals: Record<string, RevealPayload>;
  /** Reveal verification results for the current round, by user id. */
  verified: Record<string, boolean>;
  now: number;
  secret: LiveSecret | null;
  random?: () => number;
  /** Shortens the drumroll. The stage reads the same media query on its own. */
  reduced?: boolean;
}

export function secureRandom(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return (buffer[0] ?? 0) / 0x1_0000_0000;
}

/** Fisher-Yates shuffle. */
export function shuffle<T>(items: readonly T[], random: () => number = secureRandom): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    result[i] = result[j] as T;
    result[j] = a;
  }
  return result;
}

function emptyLedgerEntry(): LedgerEntry {
  return { casualties: 0, redPicks: 0, reactorBusts: 0, longestHoldMs: 0 };
}

/** Adds ledger increments from a finished game. */
export function mergeLedger(
  ledger: Ledger,
  stats: Record<string, Partial<LedgerEntry>>,
): Ledger {
  const merged: Ledger = {};
  for (const [id, entry] of Object.entries(ledger)) {
    merged[id] = { ...emptyLedgerEntry(), ...entry };
  }
  for (const [id, increments] of Object.entries(stats)) {
    const entry = merged[id] ?? emptyLedgerEntry();
    entry.casualties += increments.casualties ?? 0;
    entry.redPicks += increments.redPicks ?? 0;
    entry.reactorBusts += increments.reactorBusts ?? 0;
    entry.longestHoldMs = Math.max(entry.longestHoldMs, increments.longestHoldMs ?? 0);
    merged[id] = entry;
  }
  return merged;
}

/** 2 on the gauntlet finale, 1 otherwise. */
export function pointScale(match: MatchState): number {
  return match.gauntlet !== null && match.gauntlet.index === FINALE_INDEX ? FINALE_SCALE : 1;
}

export function scaleDeltas(
  deltas: Record<string, number>,
  scale: number,
): Record<string, number> {
  if (scale === 1) {
    return deltas;
  }
  const scaled: Record<string, number> = {};
  for (const [id, delta] of Object.entries(deltas)) {
    scaled[id] = delta * scale;
  }
  return scaled;
}

function resolveFromMatch(match: MatchState, moves: Record<string, Move | null>) {
  if (match.game === null) {
    return null;
  }
  return resolveGame(match.game, {
    roster: match.roster,
    moves,
    live: match.live,
  });
}

function rollDeal(random: () => number): number {
  return Math.floor(random() * 1_000_000_000);
}

function step(match: MatchState, secret?: LiveSecret | null): HostStep {
  return secret === undefined ? { match } : { match, secret };
}

function randomOf(view: HostView): () => number {
  return view.random ?? secureRandom;
}

/** Folds a finished game's scores and ledger into the cumulative totals. */
function foldResults(match: MatchState): MatchState {
  if ((match.phase !== 'RESULTS' && match.phase !== 'DRUM') || match.game === null) {
    return match;
  }
  const outcome = resolveFromMatch(match, match.moves ?? {});
  const scoresBefore = { ...match.scoresBefore };
  for (const id of match.roster) {
    scoresBefore[id] = (scoresBefore[id] ?? 0) + (match.deltas?.[id] ?? 0);
  }
  return {
    ...match,
    scoresBefore,
    ledgerBefore: mergeLedger(match.ledgerBefore, outcome?.stats ?? {}),
  };
}

/** Folds the round and keeps the table (bots, gauntlet) for the next game. */
function carryForward(match: MatchState, now: number): MatchState {
  const folded = foldResults(match);
  return {
    ...EMPTY_MATCH,
    hostUserId: folded.hostUserId,
    readyPercent: folded.readyPercent,
    round: folded.round,
    scoresBefore: folded.scoresBefore,
    ledgerBefore: folded.ledgerBefore,
    bots: folded.bots,
    gauntlet: folded.gauntlet,
    stamp: now,
  };
}

/** Moves from RESULTS back to the lobby, keeping cumulative scores. */
export function planReturnToLobby(match: MatchState, now: number): MatchState {
  return { ...carryForward(match, now), gauntlet: null };
}

function emptyGrips(roster: readonly string[]): SwitchLive['grips'] {
  const grips: SwitchLive['grips'] = {};
  for (const id of roster) {
    grips[id] = { holding: false, since: 0, banked: 0, peakMs: 0 };
  }
  return grips;
}

function freshSecret(deal: number, patch: Partial<LiveSecret>): LiveSecret {
  return {
    deal,
    fuseEndsAt: null,
    blowAt: null,
    capacity: null,
    ...patch,
  };
}

/**
 * How many people must be ready before a game begins. Always a whole person,
 * never fewer than two (or everyone, in a room of one), never more than the room.
 */
export function readyNeeded(percent: number, present: number): number {
  const wanted = Math.ceil((percent * present) / 100);
  return Math.min(present, Math.max(Math.min(2, present), wanted));
}

/**
 * True when every real player in the round has a commitment for `round`.
 * Bots never publish on the commit channel; the host fills those in itself.
 */
export function humansHaveLocked(
  participants: readonly string[],
  forfeited: readonly string[],
  botIds: readonly string[],
  commits: Readonly<Record<string, { round: number } | undefined>>,
  round: number,
): boolean {
  const bots = new Set(botIds);
  const out = new Set(forfeited);
  return participants
    .filter((id) => !out.has(id) && !bots.has(id))
    .every((id) => commits[id]?.round === round);
}

export const MIN_READY_PERCENT = 10;

/** Host: change how much of the room must be ready. Only meaningful in the lobby. */
export function planSetReadyPercent(match: MatchState, percent: number, now: number): MatchState | null {
  const clean = Math.round(Math.min(100, Math.max(MIN_READY_PERCENT, percent)));
  if (match.phase !== 'LOBBY' || clean === match.readyPercent) {
    return null;
  }
  return { ...match, readyPercent: clean, stamp: now };
}

/**
 * Opens `game` on the ready screen, from the lobby or straight from results
 * for a rematch. Nothing runs until enough players say they are ready.
 */
export function planStartGame(
  match: MatchState,
  game: GameId,
  presentIds: string[],
  now: number,
): MatchState | null {
  const base = match.phase === 'LOBBY' ? match : carryForward(match, now);
  if (presentIds.length < GAME_META[game].minPlayers) {
    return null;
  }
  const host = base.hostUserId;
  const seated = new Set(presentIds);
  const bots = base.bots.filter((bot) => seated.has(bot.id));
  const botIds = new Set(bots.map((bot) => bot.id));
  // Another person keeps the rules on screen, so the host who picked the game
  // can already be ready. Alone with bots, the host still has to read them.
  const hostAlreadyReady = presentIds.some((id) => id !== host && !botIds.has(id));
  return {
    ...base,
    bots,
    phase: 'READY',
    game,
    roster: [],
    ready: presentIds.filter((id) => botIds.has(id) || (id === host && hostAlreadyReady)),
    stamp: now,
    forfeited: [],
    live: null,
    moves: null,
    deltas: null,
    endsAt: null,
  };
}

/** A player marks themselves ready or not ready. */
export function planReady(view: HostView, fromId: string, ready: boolean): MatchState | null {
  const { match, presentIds, now } = view;
  if (match.phase !== 'READY' || !presentIds.includes(fromId)) {
    return null;
  }
  const already = match.ready.includes(fromId);
  if (already === ready) {
    return null;
  }
  return {
    ...match,
    stamp: now,
    ready: ready ? [...match.ready, fromId] : match.ready.filter((id) => id !== fromId),
  };
}

/** Moves the ready screen into the game itself, with everyone who is here. */
export function planBegin(
  match: MatchState,
  presentIds: string[],
  now: number,
  random: () => number = secureRandom,
): StartedGame | null {
  const game = match.game;
  if (match.phase !== 'READY' || game === null) {
    return null;
  }
  const meta = GAME_META[game];
  if (presentIds.length < meta.minPlayers) {
    return null;
  }
  const roster = shuffle(presentIds, random);
  const base = match;
  const next: MatchState = {
    ...base,
    roster,
    ready: [],
    stamp: now,
    forfeited: [],
    live: null,
    moves: null,
    deltas: null,
    endsAt: null,
  };

  if (meta.mode === 'bomb') {
    const deal = rollDeal(random);
    const category = pickCategory(random);
    const holder = roster[0];
    if (holder === undefined) {
      return null;
    }
    const live: LiveState = {
      kind: 'bomb',
      deal,
      holder,
      category: category.id,
      prompt: category.prompt,
      used: [],
      banked: {},
      heldAt: now,
      reject: null,
    };
    return {
      match: { ...next, round: base.round + 1, phase: 'TIMER', live },
      secret: freshSecret(deal, { fuseEndsAt: now + rollFuseMs(random) }),
    };
  }
  if (meta.mode === 'switch') {
    const deal = rollDeal(random);
    const live: LiveState = {
      kind: 'switch',
      deal,
      startedAt: now,
      grips: emptyGrips(roster),
      jab: null,
    };
    return {
      match: { ...next, round: base.round + 1, phase: 'TIMER', live },
      secret: freshSecret(deal, { blowAt: now + rollBlowMs(random) }),
    };
  }
  if (meta.mode === 'reactor') {
    const deal = rollDeal(random);
    const live: LiveState = {
      kind: 'reactor',
      deal,
      charge: 0,
      banked: {},
      burst: 1,
      dumps: [],
      order: [...roster],
      cap: null,
      busted: null,
    };
    return {
      match: {
        ...next,
        round: base.round + 1,
        phase: 'COMMIT',
        endsAt: now + REACTOR_BURST_MS,
        live,
      },
      secret: freshSecret(deal, { capacity: rollCap(random) }),
    };
  }
  return {
    match: {
      ...next,
      round: base.round + 1,
      phase: 'COMMIT',
      endsAt: now + COMMIT_MS,
    },
    secret: null,
  };
}

function handBomb(
  match: MatchState,
  live: BombLive,
  holder: string,
  now: number,
  random: () => number,
  banked: Record<string, number>,
  used: string[],
): HostStep {
  return step(
    {
      ...match,
      stamp: now,
      live: { ...live, holder, banked, used, heldAt: now, reject: null },
    },
    freshSecret(live.deal, { fuseEndsAt: now + rollFuseMs(random) }),
  );
}

/** The holder offers a word. A good one tosses the bomb. A bad one stays put. */
export function planPass(
  view: HostView,
  fromId: string,
  round: number,
  word: string,
): HostStep | null {
  const { match, now } = view;
  const live = match.live;
  if (
    match.phase !== 'TIMER' ||
    match.game !== 'pass-the-bomb' ||
    live?.kind !== 'bomb' ||
    round !== match.round ||
    live.holder !== fromId
  ) {
    return null;
  }
  const judged = judgeWord(live.category, word, live.used);
  if (!judged.ok) {
    return step({
      ...match,
      stamp: now,
      live: { ...live, reject: { word: word.trim().slice(0, 24), reason: judged.reason } },
    });
  }
  const others = match.roster.filter(
    (id) => id !== fromId && view.presentIds.includes(id),
  );
  const next = others[Math.floor(randomOf(view)() * others.length)];
  if (next === undefined) {
    return step({
      ...match,
      stamp: now,
      live: { ...live, reject: { word: judged.normal, reason: 'Nobody is left to catch it.' } },
    });
  }
  const banked = { ...live.banked, [fromId]: (live.banked[fromId] ?? 0) + PASS_POINTS };
  return handBomb(match, live, next, now, randomOf(view), banked, [...live.used, judged.normal]);
}

/** Press or release. Releasing banks the hold. Pressing does not reset a hold already in progress. */
export function planGrip(
  view: HostView,
  fromId: string,
  round: number,
  holding: boolean,
): MatchState | null {
  const { match, now } = view;
  const live = match.live;
  if (
    match.phase !== 'TIMER' ||
    match.game !== 'dead-switch' ||
    live?.kind !== 'switch' ||
    round !== match.round ||
    !match.roster.includes(fromId)
  ) {
    return null;
  }
  const grip = live.grips[fromId] ?? { holding: false, since: 0, banked: 0, peakMs: 0 };
  if (holding === grip.holding) {
    return null;
  }
  const heldMs = grip.holding ? Math.max(0, now - grip.since) : 0;
  const nextGrip: SwitchGrip = holding
    ? { holding: true, since: now, banked: grip.banked, peakMs: grip.peakMs }
    : {
        holding: false,
        since: 0,
        banked: grip.banked + (grip.holding ? switchPoints(heldMs) : 0),
        peakMs: Math.max(grip.peakMs, heldMs),
      };
  return {
    ...match,
    stamp: now,
    live: { ...live, grips: { ...live.grips, [fromId]: nextGrip } },
  };
}

/** Spends banked points to rattle one other player. The effect is cosmetic. */
export function planJab(
  view: HostView,
  fromId: string,
  round: number,
  target: string,
  trick: JabTrick,
): MatchState | null {
  const { match, now } = view;
  const live = match.live;
  if (
    match.phase !== 'TIMER' ||
    match.game !== 'dead-switch' ||
    live?.kind !== 'switch' ||
    round !== match.round ||
    fromId === target ||
    !match.roster.includes(fromId) ||
    !match.roster.includes(target)
  ) {
    return null;
  }
  const grip = live.grips[fromId];
  if (grip === undefined || grip.banked < SWITCH_COST) {
    return null;
  }
  const jabbed: SwitchLive = {
    ...live,
    grips: {
      ...live.grips,
      [fromId]: { ...grip, banked: grip.banked - SWITCH_COST },
    },
    jab: {
      id: (live.jab?.id ?? 0) + 1,
      from: fromId,
      target,
      trick,
      at: now,
    },
  };
  return { ...match, stamp: now, live: jabbed };
}

function finishResults(
  match: MatchState,
  moves: Record<string, Move | null>,
  now: number,
  reduced = false,
): MatchState {
  const outcome = resolveFromMatch(match, moves);
  return {
    ...match,
    phase: 'DRUM',
    stamp: now,
    endsAt: now + (reduced ? DRUM_REDUCED_MS : DRUM_MS),
    moves,
    deltas: scaleDeltas(outcome?.deltas ?? {}, pointScale(match)),
  };
}

function planCommitTick(view: HostView): MatchState | null {
  const { match, presentIds, commits, now } = view;
  const present = new Set(presentIds);
  const participants = activeParticipants(match);
  const missing = participants.filter((id) => commits[id]?.round !== match.round);
  const everyoneHereLocked = missing.every((id) => !present.has(id));
  const timeUp = match.endsAt !== null && now >= match.endsAt;
  const reactor = match.game === 'overclock';
  // Overclock always runs the full burst, so a mash can still change the bid.
  const waiting = reactor ? !timeUp : !everyoneHereLocked && !timeUp;
  if (waiting) {
    return null;
  }
  return {
    ...match,
    phase: 'REVEAL',
    stamp: now,
    endsAt: now + (reactor ? REACTOR_REVEAL_MS : REVEAL_MS),
    forfeited: missing,
  };
}

function settleReactor(view: HostView, moves: Record<string, Move | null>): MatchState | null {
  const { match, now } = view;
  const live = match.live;
  const cap = view.secret?.capacity ?? null;
  if (live?.kind !== 'reactor' || cap === null || view.secret?.deal !== live.deal) {
    return null;
  }
  const adds: Record<string, number> = {};
  for (const id of match.roster) {
    adds[id] = reactorChunk(moves[id] ?? null);
  }
  const order = live.order.length > 0 ? [...live.order] : [...match.roster];
  const dumps = [...live.dumps, { order, adds }];
  const replay = replayReactor(dumps, cap);
  const nextLive: ReactorLive = {
    ...live,
    charge: replay.charge,
    banked: replay.banked,
    dumps,
    order,
    cap: replay.busted === null ? null : cap,
    busted: replay.busted,
  };
  if (replay.busted !== null) {
    return finishResults({ ...match, live: nextLive }, moves, now, view.reduced === true);
  }
  return {
    ...match,
    phase: 'COMMIT',
    round: match.round + 1,
    stamp: now,
    endsAt: now + REACTOR_BURST_MS,
    forfeited: [],
    moves: null,
    deltas: null,
    live: { ...nextLive, burst: live.burst + 1, order: shuffle(match.roster, randomOf(view)), cap: null, busted: null },
  };
}

function planRevealTick(view: HostView): MatchState | null {
  const { match, presentIds, reveals, verified, now } = view;
  const present = new Set(presentIds);
  const participants = activeParticipants(match);
  const actors = participants.filter((id) => !match.forfeited.includes(id));
  const waiting = actors.filter(
    (id) => present.has(id) && (reveals[id]?.round !== match.round || verified[id] === undefined),
  );
  const timeUp = match.endsAt !== null && now >= match.endsAt;
  if (waiting.length > 0 && !timeUp) {
    return null;
  }

  const moves: Record<string, Move | null> = {};
  for (const id of match.roster) {
    const reveal = reveals[id];
    const valid =
      actors.includes(id) && reveal?.round === match.round && verified[id] === true;
    moves[id] = valid && reveal !== undefined ? reveal.move : null;
  }

  if (match.game === 'overclock') {
    return settleReactor(view, moves);
  }

  return finishResults(match, moves, now, view.reduced === true);
}

function asStep(match: MatchState | null): HostStep | null {
  return match === null ? null : { match };
}

function planBombTick(view: HostView, live: BombLive): HostStep | null {
  const { match, now } = view;
  if (!view.presentIds.includes(live.holder)) {
    const others = match.roster.filter(
      (id) => id !== live.holder && view.presentIds.includes(id),
    );
    const next = others[Math.floor(randomOf(view)() * others.length)];
    if (next === undefined) {
      return step(finishResults(match, {}, now, view.reduced === true));
    }
    return handBomb(match, live, next, now, randomOf(view), live.banked, live.used);
  }
  const fuse = view.secret?.fuseEndsAt;
  if (view.secret?.deal === live.deal && fuse !== null && fuse !== undefined && now >= fuse) {
    return step(finishResults(match, {}, now, view.reduced === true));
  }
  return null;
}

function planTimerTick(view: HostView): HostStep | null {
  const { match, now } = view;
  if (match.game === 'pass-the-bomb' && match.live?.kind === 'bomb') {
    return planBombTick(view, match.live);
  }
  if (match.game === 'dead-switch' && match.live?.kind === 'switch') {
    const blow = view.secret?.blowAt;
    if (view.secret?.deal === match.live.deal && blow !== null && blow !== undefined && now >= blow) {
      return step(finishResults(match, {}, now, view.reduced === true));
    }
  }
  return null;
}

/** Puts the three bots in the lobby. */
export function planAddBots(match: MatchState, now: number): MatchState | null {
  if (match.phase !== 'LOBBY') {
    return null;
  }
  const same = match.bots.length === BOTS.length && BOTS.every((bot, index) => match.bots[index]?.id === bot.id);
  if (same) {
    return null;
  }
  return { ...match, bots: BOTS.map((bot) => ({ ...bot })), stamp: now };
}

/** Host: send the bots home. Only in the lobby, where they were seated. */
export function planRemoveBots(match: MatchState, now: number): MatchState | null {
  if (match.phase !== 'LOBBY' || match.bots.length === 0) {
    return null;
  }
  return { ...match, bots: [], stamp: now };
}

/**
 * Drops bots when a second human is in the lobby.
 * Mid-round they stay seated; the next game leaves them out.
 */
export function planSyncBots(match: MatchState, humanIds: string[], now: number): MatchState | null {
  const guests = humanIds.filter((id) => id !== match.hostUserId && id !== '');
  if (guests.length === 0 || match.bots.length === 0 || match.phase !== 'LOBBY') {
    return null;
  }
  return { ...match, bots: [], stamp: now };
}

/** Shuffles all five games and opens the first on the ready screen. */
export function planStartGauntlet(
  match: MatchState,
  presentIds: string[],
  now: number,
  random: () => number = secureRandom,
): MatchState | null {
  if (match.phase !== 'LOBBY') {
    return null;
  }
  const queue = shuffle([...GAME_IDS], random);
  const first = queue[0];
  if (first === undefined) {
    return null;
  }
  return planStartGame({ ...match, gauntlet: { index: 0, queue } }, first, presentIds, now);
}

/** Fills lock-ins for bots so a solo host does not wait on seats that have no phone. */
function applyBotCommitments(view: HostView): HostView {
  const { match } = view;
  if (match.bots.length === 0 || match.game === null) {
    return view;
  }
  if (match.phase !== 'COMMIT' && match.phase !== 'REVEAL') {
    return view;
  }
  if (match.game === 'pass-the-bomb' || match.game === 'dead-switch') {
    return view;
  }
  const commits = { ...view.commits };
  const reveals = { ...view.reveals };
  const verified = { ...view.verified };
  for (const bot of match.bots) {
    if (match.roster.length > 0 && !match.roster.includes(bot.id)) {
      continue;
    }
    const move = botCommitMove(bot.style, match.game, () => botRoll(bot.id, match.round));
    commits[bot.id] = { round: match.round, hash: `bot:${bot.id}:${match.round}` };
    reveals[bot.id] = { round: match.round, move, salt: 'bot' };
    verified[bot.id] = true;
  }
  return { ...view, commits, reveals, verified };
}

/** One bot action for a live game. A draft leaves the match untouched. */
function planBotAct(view: HostView): HostStep | null {
  const { match, now } = view;
  if (match.bots.length === 0 || match.phase !== 'TIMER' || match.live === null) {
    return null;
  }
  if (match.live.kind === 'bomb') {
    const live = match.live;
    const bot = match.bots.find((seat) => seat.id === live.holder);
    if (bot === undefined) {
      return null;
    }
    const delay = botBombDelayMs(bot.style);
    const elapsed = Math.max(0, now - live.heldAt);
    const salt = match.round + live.used.length * 10 + (live.reject === null ? 0 : 1);
    const word = botBombWord(bot.style, live.category, () => botRoll(bot.id, salt));
    if (elapsed < delay) {
      return {
        match,
        draft: { userId: bot.id, round: match.round, text: botDraftText(word, elapsed, delay) },
      };
    }
    return planPass(view, bot.id, match.round, word);
  }
  if (match.live.kind === 'switch') {
    const live = match.live;
    for (const bot of match.bots) {
      if (!match.roster.includes(bot.id)) {
        continue;
      }
      const grip = live.grips[bot.id] ?? { holding: false, since: 0, banked: 0, peakMs: 0 };
      if (!grip.holding && grip.peakMs === 0 && grip.banked === 0) {
        const pressed = planGrip(view, bot.id, match.round, true);
        if (pressed !== null) {
          return { match: pressed };
        }
      }
      const limit = botHoldMs(bot.style, () => botRoll(bot.id, match.round));
      if (grip.holding && now - grip.since >= limit) {
        const released = planGrip(view, bot.id, match.round, false);
        if (released !== null) {
          return { match: released };
        }
      }
    }
  }
  return null;
}

function planDrumTick(view: HostView): HostStep | null {
  const { match, now } = view;
  if (match.endsAt === null || now < match.endsAt) {
    return null;
  }
  return { match: { ...match, phase: 'RESULTS', stamp: now, endsAt: null } };
}

function planGauntletBeat(view: HostView): HostStep | null {
  const { match, now, presentIds } = view;
  const gauntlet = match.gauntlet;
  if (gauntlet === null || gauntlet.index >= FINALE_INDEX) {
    return null;
  }
  if (now < match.stamp + RESULTS_BEAT_MS) {
    return null;
  }
  const nextIndex = gauntlet.index + 1;
  const game = gauntlet.queue[nextIndex];
  if (game === undefined) {
    return null;
  }
  const started = planStartGame(
    { ...match, gauntlet: { index: nextIndex, queue: gauntlet.queue } },
    game,
    presentIds,
    now,
  );
  return started === null ? null : { match: started };
}

/** Starts the game once enough people, and enough humans, have said they are ready. */
function planReadyTick(view: HostView): HostStep | null {
  const { match, presentIds, now } = view;
  const present = new Set(presentIds);
  const bots = new Set(match.bots.map((bot) => bot.id));
  const humans = presentIds.filter((id) => !bots.has(id));
  const readyIds = match.ready.filter((id) => present.has(id));
  const humanReady = readyIds.filter((id) => !bots.has(id)).length;
  // Bots count toward the room, but they cannot skip the rules for the people.
  if (
    humans.length === 0
    || humanReady < readyNeeded(match.readyPercent, humans.length)
    || readyIds.length < readyNeeded(match.readyPercent, presentIds.length)
  ) {
    return null;
  }
  const started = planBegin(match, presentIds, now, randomOf(view));
  return started === null ? null : { match: started.match, secret: started.secret };
}

/** Advances the match when its current phase has everything it needs. */
export function planTick(view: HostView): HostStep | null {
  const acted = planBotAct(view);
  if (acted !== null && acted.match !== view.match) {
    return acted;
  }
  const seated = applyBotCommitments(view);
  let step: HostStep | null;
  switch (seated.match.phase) {
    case 'READY':
      step = planReadyTick(seated);
      break;
    case 'COMMIT':
      step = asStep(planCommitTick(seated));
      break;
    case 'REVEAL':
      step = asStep(planRevealTick(seated));
      break;
    case 'TIMER':
      step = planTimerTick(seated);
      break;
    case 'DRUM':
      step = planDrumTick(seated);
      break;
    case 'RESULTS':
      step = planGauntletBeat(seated);
      break;
    default:
      step = null;
  }
  if (step === null && acted?.draft !== undefined) {
    return { match: view.match, draft: acted.draft };
  }
  if (step !== null && acted?.draft !== undefined) {
    return { ...step, draft: acted.draft };
  }
  return step;
}
