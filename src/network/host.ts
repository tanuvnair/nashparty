/**
 * Pure host-side transitions. The verified admin feeds the current room view
 * to these functions and writes any returned state. Keeping them pure makes
 * every phase change unit-testable without a network.
 */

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
  GameId,
  JabTrick,
  Ledger,
  LedgerEntry,
  LiveState,
  MatchState,
  Move,
  ReactorLive,
  RevealPayload,
  SwitchLive,
} from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

export const COMMIT_MS = 45_000;
export const REVEAL_MS = 15_000;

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
  return { casualties: 0 };
}

/** Adds ledger increments from a finished game. */
export function mergeLedger(
  ledger: Ledger,
  stats: Record<string, Partial<LedgerEntry>>,
): Ledger {
  const merged: Ledger = {};
  for (const [id, entry] of Object.entries(ledger)) {
    merged[id] = { ...entry };
  }
  for (const [id, increments] of Object.entries(stats)) {
    const entry = merged[id] ?? emptyLedgerEntry();
    entry.casualties += increments.casualties ?? 0;
    merged[id] = entry;
  }
  return merged;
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
  if (match.phase !== 'RESULTS' || match.game === null) {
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

/** Moves from RESULTS back to the lobby, keeping cumulative scores. */
export function planReturnToLobby(match: MatchState, now: number): MatchState {
  const folded = foldResults(match);
  return {
    ...EMPTY_MATCH,
    hostUserId: folded.hostUserId,
    readyPercent: folded.readyPercent,
    round: folded.round,
    scoresBefore: folded.scoresBefore,
    ledgerBefore: folded.ledgerBefore,
    stamp: now,
  };
}

function emptyGrips(roster: readonly string[]): SwitchLive['grips'] {
  const grips: SwitchLive['grips'] = {};
  for (const id of roster) {
    grips[id] = { holding: false, since: 0, banked: 0 };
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
  const base = match.phase === 'LOBBY' ? match : planReturnToLobby(match, now);
  if (presentIds.length < GAME_META[game].minPlayers) {
    return null;
  }
  const host = base.hostUserId;
  return {
    ...base,
    phase: 'READY',
    game,
    roster: [],
    // The host just picked this game, so they are ready already.
    ready: presentIds.includes(host) ? [host] : [],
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
  const grip = live.grips[fromId] ?? { holding: false, since: 0, banked: 0 };
  if (holding === grip.holding) {
    return null;
  }
  const nextGrip = holding
    ? { holding: true, since: now, banked: grip.banked }
    : {
        holding: false,
        since: 0,
        banked: grip.banked + (grip.holding ? switchPoints(now - grip.since) : 0),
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
): MatchState {
  const outcome = resolveFromMatch(match, moves);
  return {
    ...match,
    phase: 'RESULTS',
    stamp: now,
    endsAt: null,
    moves,
    deltas: outcome?.deltas ?? {},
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
  const dumps = [...live.dumps, { order: [...match.roster], adds }];
  const replay = replayReactor(dumps, cap);
  const nextLive: ReactorLive = {
    ...live,
    charge: replay.charge,
    banked: replay.banked,
    dumps,
    cap: replay.busted === null ? null : cap,
    busted: replay.busted,
  };
  if (replay.busted !== null) {
    return finishResults({ ...match, live: nextLive }, moves, now);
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
    live: { ...nextLive, burst: live.burst + 1 },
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

  return finishResults(match, moves, now);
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
      return step(finishResults(match, {}, now));
    }
    return handBomb(match, live, next, now, randomOf(view), live.banked, live.used);
  }
  const fuse = view.secret?.fuseEndsAt;
  if (view.secret?.deal === live.deal && fuse !== null && fuse !== undefined && now >= fuse) {
    return step(finishResults(match, {}, now));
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
      return step(finishResults(match, {}, now));
    }
  }
  return null;
}

/** Starts the game once enough of the people who are here have said they are ready. */
function planReadyTick(view: HostView): HostStep | null {
  const { match, presentIds, now } = view;
  const present = new Set(presentIds);
  const ready = match.ready.filter((id) => present.has(id)).length;
  if (ready < readyNeeded(match.readyPercent, presentIds.length)) {
    return null;
  }
  const started = planBegin(match, presentIds, now, randomOf(view));
  return started === null ? null : { match: started.match, secret: started.secret };
}

/** Advances the match when its current phase has everything it needs. */
export function planTick(view: HostView): HostStep | null {
  switch (view.match.phase) {
    case 'READY':
      return planReadyTick(view);
    case 'COMMIT':
      return asStep(planCommitTick(view));
    case 'REVEAL':
      return asStep(planRevealTick(view));
    case 'TIMER':
      return planTimerTick(view);
    default:
      return null;
  }
}
