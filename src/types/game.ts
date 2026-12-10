/** Shared types for the room, the match state machine, and the games. */

export const GAME_IDS = [
  'pass-the-bomb',
  'dead-switch',
  'overclock',
  'red-blue',
  'split-or-steal',
  'guess-two-thirds',
  'pirates-gold',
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

/** Pass the Bomb: the holder offers a word. */
export interface PassPayload {
  round: number;
  word: string;
}

/** Dead Man's Switch: press or release the core. */
export interface GripPayload {
  round: number;
  holding: boolean;
}

export type JabTrick = 'flash' | 'flip' | 'fakeout';

/** Dead Man's Switch: spend banked points to rattle one friend. */
export interface JabPayload {
  round: number;
  target: string;
  trick: JabTrick;
}

export interface BombLive {
  kind: 'bomb';
  /** Stable id for this deal, so the host can keep the hidden fuse across refreshes. */
  deal: number;
  holder: string;
  category: string;
  prompt: string;
  used: string[];
  banked: Record<string, number>;
  /** Host clock when this player received the bomb. The fuse length stays on the host. */
  heldAt: number;
  reject: { word: string; reason: string } | null;
}

export interface SwitchGrip {
  holding: boolean;
  /** Host clock when the current hold started. 0 when released. */
  since: number;
  banked: number;
}

export interface SwitchJab {
  id: number;
  from: string;
  target: string;
  trick: JabTrick;
  at: number;
}

export interface SwitchLive {
  kind: 'switch';
  deal: number;
  startedAt: number;
  grips: Record<string, SwitchGrip>;
  jab: SwitchJab | null;
}

export interface ReactorDump {
  order: string[];
  adds: Record<string, number>;
}

export interface ReactorLive {
  kind: 'reactor';
  deal: number;
  charge: number;
  banked: Record<string, number>;
  burst: number;
  dumps: ReactorDump[];
  /** Hidden until the core trips, then published so every phone can check the math. */
  cap: number | null;
  busted: string | null;
}

export type LiveState = BombLive | SwitchLive | ReactorLive;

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

/** Authoritative match state. Peers accept writes only from `hostUserId`. */
export interface MatchState {
  /** The player who opened the room. Empty until they claim it. */
  hostUserId: string;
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
  /** Public live-game board. Hidden timers stay off this object. */
  live: LiveState | null;
  /** Host snapshot of the verified moves, published with RESULTS. */
  moves: Record<string, Move | null> | null;
  /** Host-computed per-player score changes, published with RESULTS. */
  deltas: Record<string, number> | null;
}

export const EMPTY_MATCH: MatchState = {
  hostUserId: '',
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
  live: null,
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
  live: LiveState | null;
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
  /** One line on the picker. Enough to choose, not the whole rule. */
  blurb: string;
  /** Three beats, shown in order the first time this game starts. */
  steps: readonly [string, string, string];
  mode: 'commit' | 'timer' | 'pirates' | 'bomb' | 'switch' | 'reactor';
  minPlayers: number;
}
