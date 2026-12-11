/** Shared types for the room, the match state machine, and the games. */

export const GAME_IDS = [
  'pass-the-bomb',
  'dead-switch',
  'overclock',
  'red-blue',
  'guess-two-thirds',
] as const;

export type GameId = (typeof GAME_IDS)[number];

/** A secret move. Always a JSON primitive so it hashes deterministically. */
export type Move = string | number;

export type Phase =
  | 'LOBBY'
  | 'READY'
  | 'COMMIT'
  | 'REVEAL'
  | 'TIMER'
  | 'DRUM'
  | 'RESULTS';

export type BotStyle = 'chaos' | 'coward' | 'greedy';

/** A host-simulated seat. Not a WebRTC peer. */
export interface BotSeat {
  id: string;
  name: string;
  hue: number;
  style: BotStyle;
}

/** Five games, played in order. Index 4 is the 2x finale. */
export interface Gauntlet {
  index: number;
  queue: GameId[];
}

export const EMOTE_IDS = ['skull', 'clown', 'fire', 'eyes'] as const;

export type EmoteId = (typeof EMOTE_IDS)[number];

export interface EmotePayload {
  emote: EmoteId;
}

/** One chat line. Ephemeral. Never stored on the match. */
export interface ChatPayload {
  id: string;
  name: string;
  hue: number;
  body: string;
  at: number;
  emote: EmoteId | null;
}

/** Live typing. Ephemeral. Never stored on the match. */
export interface DraftPayload {
  round: number;
  text: string;
}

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
  isBot: boolean;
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

/** Message a player sends to the host to mark themselves ready or not ready. */
export interface ReadyPayload {
  ready: boolean;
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
  /** Longest single hold this round, in milliseconds. Kept after release. */
  peakMs: number;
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
  /** Shove order for the burst in progress. Shuffled again every burst. */
  order: string[];
  /** Hidden until the core trips, then published so every phone can check the math. */
  cap: number | null;
  busted: string | null;
}

export type LiveState = BombLive | SwitchLive | ReactorLive;

export interface LedgerEntry {
  /** Times this player lost something to another player or to the room. */
  casualties: number;
  /** Red or Blue rounds where this player locked Red. */
  redPicks: number;
  /** Overclock rounds where this player tripped the core. */
  reactorBusts: number;
  /** Longest single Dead Man's Switch hold, in milliseconds. */
  longestHoldMs: number;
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
  /** Participants of this game. Empty until the game begins. */
  roster: string[];
  /**
   * Percent of the people in the room who must be ready before a game starts.
   * Set by the host in the lobby and kept between games.
   */
  readyPercent: number;
  /** Host-simulated seats. Empty when the table is only people. */
  bots: BotSeat[];
  /** Set for a 5-round gauntlet. Null for a single game. */
  gauntlet: Gauntlet | null;
  /** Players who have marked themselves ready while the phase is READY. */
  ready: string[];
  /** Cumulative scores before the current game was played. */
  scoresBefore: Record<string, number>;
  /** Cumulative ledger before the current game was played. */
  ledgerBefore: Ledger;
  /** Host wall-clock time when this state was written. */
  stamp: number;
  /** Deadline of the current phase (host clock), if any. */
  endsAt: number | null;
  /** Players the host removed from this round (left or never locked in). */
  forfeited: string[];
  /** Public live-game board. Hidden timers stay off this object. */
  live: LiveState | null;
  /** Host snapshot of the verified moves, published with RESULTS. */
  moves: Record<string, Move | null> | null;
  /** Host-computed per-player score changes, published with RESULTS. */
  deltas: Record<string, number> | null;
}

export const DEFAULT_READY_PERCENT = 100;

export const EMPTY_MATCH: MatchState = {
  hostUserId: '',
  round: 0,
  phase: 'LOBBY',
  game: null,
  roster: [],
  readyPercent: DEFAULT_READY_PERCENT,
  bots: [],
  gauntlet: null,
  ready: [],
  scoresBefore: {},
  ledgerBefore: {},
  stamp: 0,
  endsAt: null,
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

export type GameTag = 'PANIC' | 'BLUFF' | 'GREED';

export interface GameMeta {
  id: GameId;
  title: string;
  /** One or two plain sentences on the picker. Enough to choose, not the whole rule. */
  blurb: string;
  /** Four to six words on the picker, beside `tag`. */
  hook: string;
  tag: GameTag;
  /** Three short steps shown on the ready screen before every game. */
  steps: readonly [string, string, string];
  mode: 'commit' | 'bomb' | 'switch' | 'reactor';
  minPlayers: number;
}
