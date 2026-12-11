/**
 * Trystero 0.27 wiring. Opens one room and exposes typed state containers and
 * action channels. Game rules live elsewhere; this module only moves bytes.
 */

import {
  createUserIdentity,
  exportUserIdentity,
  importUserIdentity,
  joinRoom,
} from 'trystero';
import type {
  MessageAction,
  RoomError,
  SelfInfo,
  SharedState,
  UserIdentity,
  UserState,
} from 'trystero';

import type {
  ChatPayload,
  CommitPayload,
  DraftPayload,
  EmotePayload,
  GripPayload,
  JabPayload,
  MatchState,
  PassPayload,
  Profile,
  ReadyPayload,
  RevealPayload,
} from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

export const APP_ID = 'nashparty';
export const MAX_USERS = 12;
export const ROOM_CODE_LENGTH = 8;
const IDENTITY_KEY = 'nashparty.identity';
const ROOM_CODE_PATTERN = /^\d{8}$/;

/** The 8-digit room code, or `null` when the text is something else. */
export function parseRoomId(roomId: string): string | null {
  const code = roomId.trim().replace(/\s+/g, '');
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}

/** `48291736` shown as `4829 1736`. */
export function formatRoomCode(code: string): string {
  return code.length === ROOM_CODE_LENGTH ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

/** Extracts an 8-digit room code from a pasted invite link or a raw code. */
export function extractRoomId(input: string): string | null {
  const trimmed = input.trim();
  const hashIndex = trimmed.indexOf('#/');
  const candidate = hashIndex >= 0 ? trimmed.slice(hashIndex + 2) : trimmed.replace(/^\/+/, '');
  const decoded = decodeURIComponent(candidate.split(/[?#]/)[0] ?? '');
  return parseRoomId(decoded);
}

/** Eight random digits. Rejection sampling keeps each digit equally likely. */
export function generateRoomCode(): string {
  const digits: string[] = [];
  while (digits.length < ROOM_CODE_LENGTH) {
    const bytes = new Uint8Array(ROOM_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= 250) {
        continue;
      }
      digits.push(String(byte % 10));
      if (digits.length === ROOM_CODE_LENGTH) {
        break;
      }
    }
  }
  return digits.join('');
}

/** Peers drop a match write unless it comes from the room's host. */
function hostWritesMatch(
  next: MatchState,
  context: { prev: MatchState; userId: string },
): boolean {
  if (next.hostUserId === '' || next.hostUserId !== context.userId) {
    return false;
  }
  return context.prev.hostUserId === '' || context.prev.hostUserId === next.hostUserId;
}

let identityPromise: Promise<UserIdentity> | null = null;

async function resolveIdentity(): Promise<UserIdentity> {
  const saved = sessionStorage.getItem(IDENTITY_KEY);
  if (saved !== null) {
    try {
      return await importUserIdentity(saved);
    } catch {
      sessionStorage.removeItem(IDENTITY_KEY);
    }
  }
  const identity = await createUserIdentity();
  sessionStorage.setItem(IDENTITY_KEY, exportUserIdentity(identity));
  return identity;
}

/**
 * A per-tab identity, so two tabs in one browser are two distinct players. The
 * promise is shared so concurrent callers (React StrictMode mounts twice in
 * development) never mint two different identities.
 */
function loadIdentity(): Promise<UserIdentity> {
  identityPromise ??= resolveIdentity();
  return identityPromise;
}

export interface Session {
  room: ReturnType<typeof joinRoom>;
  self: SelfInfo;
  code: string;
  roomId: string;
  hostId: string;
  isHost: boolean;
  match: SharedState<MatchState>;
  profile: UserState<Profile | null>;
  commit: UserState<CommitPayload | null>;
  reveal: UserState<RevealPayload | null>;
  ready: MessageAction<ReadyPayload>;
  pass: MessageAction<PassPayload>;
  grip: MessageAction<GripPayload>;
  jab: MessageAction<JabPayload>;
  emote: MessageAction<EmotePayload>;
  chat: MessageAction<ChatPayload>;
  draft: MessageAction<DraftPayload>;
  onError: (handler: (error: RoomError) => void) => () => void;
  leave: () => Promise<void>;
}

export interface OpenOptions {
  /** `true` when this tab is opening the room and should claim host. */
  create: boolean;
  /** Eight-digit room code. */
  roomId: string;
}

/** Joins (or creates) a room and binds the typed channels. */
export async function openSession(options: OpenOptions): Promise<Session> {
  const code = parseRoomId(options.roomId);
  if (code === null) {
    throw new Error('This room code is not valid.');
  }
  const identity = await loadIdentity();
  const room = joinRoom(
    {
      appId: APP_ID,
      password: code,
      identity,
      maxUsers: MAX_USERS,
    },
    code,
  );

  const self = await room.getSelf();
  if (parseRoomId(self.roomId) === null) {
    await room.leave();
    throw new Error('This room code is not valid.');
  }

  const match = room.makeState<MatchState>('match', EMPTY_MATCH, {
    maxBytes: 65_536,
    validate: hostWritesMatch,
  });
  const profile = room.makeUserState<Profile | null>('profile', null);
  const commit = room.makeUserState<CommitPayload | null>('commit', null);
  const reveal = room.makeUserState<RevealPayload | null>('reveal', null);
  const ready = room.makeAction<ReadyPayload>('ready');
  const pass = room.makeAction<PassPayload>('pass');
  const grip = room.makeAction<GripPayload>('grip');
  const jab = room.makeAction<JabPayload>('jab');
  const emote = room.makeAction<EmotePayload>('emote');
  const chat = room.makeAction<ChatPayload>('chat');
  const draft = room.makeAction<DraftPayload>('draft');

  return {
    room,
    self,
    code,
    roomId: code,
    hostId: options.create ? self.userId : '',
    isHost: options.create,
    match: match as SharedState<MatchState>,
    profile,
    commit,
    reveal,
    ready,
    pass,
    grip,
    jab,
    emote,
    chat,
    draft,
    onError: (handler) => room.onError(handler),
    leave: () => room.leave(),
  };
}
