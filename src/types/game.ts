/** Shared types for the room, the match state machine, and the six games. */

export const GAME_IDS = [
  'red-blue',
  'guess-two-thirds',
  'pirates-gold',
  'split-or-steal',
  'diners-dilemma',
  'volunteers-dilemma',
] as const;

export type GameId = (typeof GAME_IDS)[number];

/** A secret move. Always a JSON primitive so it hashes deterministically. */
export type Move = string | number;

export type Phase =
  | 'LOBBY'
  | 'PROPOSE'
  | 'COMMIT'
  | 'REVEAL'
  | 'TIMER'
  | 'RESULTS';

/** Profile published by each player through `makeUserState('profile')`. */
export interface Profile {
  name: string;
  /** Index into the player swatch palette (0-11). */
  hue: number;
}

/** A connected (or the local) player. */
export interface Player {
  id: string;
  name: string;
  hue: number;
  isHost: boolean;
  isSelf: boolean;
}

/** Phase 1 payload: only the hash of the move leaves the device. */
export interface CommitPayload {
  round: number;
  hash: string;
}

/** Phase 2 payload: the move and salt that peers re-hash against the commit. */
export interface RevealPayload {
  round: number;
  move: Move;
  salt: string;
}

/** Message a player sends to the host to defuse the bomb. */
export interface DefusePayload {
  round: number;
}

/** Message the current pirate captain sends to the host. */
export interface ProposePayload {
  round: number;
  /** Coins offered to each living pirate. Must sum to 100. */
  split: Record<string, number>;
}

export interface PirateVote {
  proposer: string;
  split: Record<string, number>;
  yes: number;
  no: number;
  passed: boolean;
}

export interface PirateState {
  /** Living pirates in rank order. `alive[0]` is the current proposer. */
  alive: string[];
  eliminated: string[];
  /** The public proposal currently being voted on. */
  proposal: Record<string, number> | null;
  history: PirateVote[];
}

export interface LedgerEntry {
  steals: number;
  /** Times this player lost something to another player or to the room. */
  casualties: number;
  volunteers: number;
}

export type Ledger = Record<string, LedgerEntry>;

/** Authoritative match state, written only by the verified admin (host). */
export interface MatchState {
  /** Monotonic id of the current commit/timer cycle. */
  round: number;
  phase: Phase;
  game: GameId | null;
  /** Participants of this game. Rank order for Pirate's Gold. */
  roster: string[];
  /** Cumulative scores before the current game was played. */
  scoresBefore: Record<string, number>;
  /** Cumulative ledger before the current game was played. */
  ledgerBefore: Ledger;
  /** Host wall-clock time when this state was written. */
  stamp: number;
  /** Deadline of the current phase (host clock), if any. */
  endsAt: number | null;
  /** Split or Steal pairings. `null` marks the player who sits out. */
  pairs: [string, string | null][];
  pirates: PirateState | null;
  defusedBy: string | null;
  /** Players the host removed from this round (left or never locked in). */
  forfeited: string[];
  /** Host snapshot of the verified moves, published with RESULTS. */
  moves: Record<string, Move | null> | null;
  /** Host-computed per-player score changes, published with RESULTS. */
  deltas: Record<string, number> | null;
}

export const EMPTY_MATCH: MatchState = {
  round: 0,
  phase: 'LOBBY',
  game: null,
  roster: [],
  scoresBefore: {},
  ledgerBefore: {},
  stamp: 0,
  endsAt: null,
  pairs: [],
  pirates: null,
  defusedBy: null,
  forfeited: [],
  moves: null,
  deltas: null,
};

/** Everything a resolver needs, already reduced to verified moves. */
export interface ResolveInput {
  roster: string[];
  /** `null` means forfeited, absent, or tampered. */
  moves: Record<string, Move | null>;
  pairs: [string, string | null][];
  pirates: PirateState | null;
  defusedBy: string | null;
}

/** The result of pure game rules. */
export interface Outcome {
  deltas: Record<string, number>;
  headline: string;
  /** One line per player describing what happened to them. */
  notes: Record<string, string>;
  /** Ledger increments produced by this game. */
  stats: Record<string, Partial<LedgerEntry>>;
}

export interface GameMeta {
  id: GameId;
  title: string;
  principle: string;
  blurb: string;
  mode: 'commit' | 'timer' | 'pirates';
  minPlayers: number;
}
