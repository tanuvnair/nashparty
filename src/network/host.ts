/**
 * Pure host-side transitions. The verified admin feeds the current room view
 * to these functions and writes any returned state. Keeping them pure makes
 * every phase change unit-testable without a network.
 */

import {
  GAME_META,
  activeParticipants,
  resolveGame,
} from '@/games/resolvers';
import { VOLUNTEER_BOMB_MS } from '@/games/resolvers/volunteersDilemma';
import {
  advancePirates,
  defaultProposal,
  validateProposal,
} from '@/games/resolvers/piratesGold';
import { pairRoster } from '@/games/resolvers/splitOrSteal';
import type {
  CommitPayload,
  GameId,
  Ledger,
  LedgerEntry,
  MatchState,
  Move,
  RevealPayload,
} from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

export const COMMIT_MS = 45_000;
export const REVEAL_MS = 15_000;
export const PROPOSE_MS = 60_000;

export interface HostView {
  match: MatchState;
  /** Everyone currently connected, including the host. */
  presentIds: string[];
  commits: Record<string, CommitPayload>;
  reveals: Record<string, RevealPayload>;
  /** Reveal verification results for the current round, by user id. */
  verified: Record<string, boolean>;
  now: number;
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
  return { steals: 0, casualties: 0, volunteers: 0 };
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
    entry.steals += increments.steals ?? 0;
    entry.casualties += increments.casualties ?? 0;
    entry.volunteers += increments.volunteers ?? 0;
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
    pairs: match.pairs,
    pirates: match.pirates,
    defusedBy: match.defusedBy,
  });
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
    round: folded.round,
    scoresBefore: folded.scoresBefore,
    ledgerBefore: folded.ledgerBefore,
    stamp: now,
  };
}

/** Starts `game` from the lobby (or straight from results for a rematch). */
export function planStartGame(
  match: MatchState,
  game: GameId,
  presentIds: string[],
  now: number,
  random: () => number = secureRandom,
): MatchState | null {
  const base = match.phase === 'LOBBY' ? match : planReturnToLobby(match, now);
  const meta = GAME_META[game];
  if (presentIds.length < meta.minPlayers) {
    return null;
  }
  const roster = shuffle(presentIds, random);
  const next: MatchState = {
    ...base,
    game,
    roster,
    stamp: now,
    pairs: [],
    pirates: null,
    defusedBy: null,
    forfeited: [],
    moves: null,
    deltas: null,
    endsAt: null,
  };

  if (meta.mode === 'timer') {
    return {
      ...next,
      round: base.round + 1,
      phase: 'TIMER',
      endsAt: now + VOLUNTEER_BOMB_MS,
    };
  }
  if (meta.mode === 'pirates') {
    return {
      ...next,
      phase: 'PROPOSE',
      endsAt: now + PROPOSE_MS,
      pirates: {
        alive: roster,
        eliminated: [],
        proposal: null,
        history: [],
      },
    };
  }
  return {
    ...next,
    round: base.round + 1,
    phase: 'COMMIT',
    endsAt: now + COMMIT_MS,
    pairs: game === 'split-or-steal' ? pairRoster(roster) : [],
  };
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

/** The pirate captain submits a split; the host validates and opens voting. */
export function planProposal(
  view: HostView,
  fromId: string,
  round: number,
  split: Record<string, number>,
): MatchState | null {
  const { match, now } = view;
  const pirates = match.pirates;
  if (
    match.phase !== 'PROPOSE' ||
    pirates === null ||
    round !== match.round ||
    pirates.alive[0] !== fromId ||
    !validateProposal(pirates.alive, split)
  ) {
    return null;
  }
  return {
    ...match,
    phase: 'COMMIT',
    round: match.round + 1,
    stamp: now,
    endsAt: now + COMMIT_MS,
    forfeited: [],
    pirates: { ...pirates, proposal: split },
  };
}

/** The first valid defuse before the deadline wins the dilemma. */
export function planDefuse(
  view: HostView,
  fromId: string,
  round: number,
): MatchState | null {
  const { match, now } = view;
  if (
    match.phase !== 'TIMER' ||
    round !== match.round ||
    match.defusedBy !== null ||
    !match.roster.includes(fromId) ||
    (match.endsAt !== null && now > match.endsAt)
  ) {
    return null;
  }
  return finishResults({ ...match, defusedBy: fromId }, {}, now);
}

function planProposeTick(view: HostView): MatchState | null {
  const { match, presentIds, now } = view;
  const pirates = match.pirates;
  const proposer = pirates?.alive[0];
  if (pirates === null || proposer === undefined) {
    return null;
  }

  if (!presentIds.includes(proposer)) {
    // The captain left the ship. Treat it as a rejected proposal.
    const alive = pirates.alive.slice(1);
    const nextPirates = {
      ...pirates,
      alive,
      eliminated: [...pirates.eliminated, proposer],
      proposal: null,
    };
    if (alive.length <= 1) {
      return finishResults({ ...match, pirates: nextPirates }, {}, now);
    }
    return { ...match, stamp: now, endsAt: now + PROPOSE_MS, pirates: nextPirates };
  }

  if (match.endsAt !== null && now >= match.endsAt) {
    // The captain stalled, so the host proposes an even split on their behalf.
    return planProposal(view, proposer, match.round, defaultProposal(pirates.alive));
  }
  return null;
}

function planCommitTick(view: HostView): MatchState | null {
  const { match, presentIds, commits, now } = view;
  const present = new Set(presentIds);
  const participants = activeParticipants(match);
  const missing = participants.filter((id) => commits[id]?.round !== match.round);
  const everyoneHereLocked = missing.every((id) => !present.has(id));
  const timeUp = match.endsAt !== null && now >= match.endsAt;
  if (!everyoneHereLocked && !timeUp) {
    return null;
  }
  return {
    ...match,
    phase: 'REVEAL',
    stamp: now,
    endsAt: now + REVEAL_MS,
    forfeited: missing,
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

  if (match.game === 'pirates-gold' && match.pirates !== null) {
    const advance = advancePirates(match.pirates, moves);
    if (!advance.done) {
      return {
        ...match,
        phase: 'PROPOSE',
        stamp: now,
        endsAt: now + PROPOSE_MS,
        forfeited: [],
        pirates: advance.pirates,
      };
    }
    return finishResults({ ...match, pirates: advance.pirates }, moves, now);
  }
  return finishResults(match, moves, now);
}

/** Advances the match when its current phase has everything it needs. */
export function planTick(view: HostView): MatchState | null {
  switch (view.match.phase) {
    case 'PROPOSE':
      return planProposeTick(view);
    case 'COMMIT':
      return planCommitTick(view);
    case 'REVEAL':
      return planRevealTick(view);
    case 'TIMER':
      if (view.match.endsAt !== null && view.now >= view.match.endsAt) {
        return finishResults(view.match, {}, view.now);
      }
      return null;
    default:
      return null;
  }
}
