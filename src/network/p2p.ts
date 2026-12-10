/**
 * Trystero 0.27 wiring. Opens one room and exposes typed state containers and
 * action channels. Game rules live elsewhere; this module only moves bytes.
 */

import {
  createUserIdentity,
  exportUserIdentity,
  importUserIdentity,
  joinRoom,
  roles,
} from 'trystero';
import type {
  MessageAction,
  RoomError,
  RoomPlugin,
  RoomWithPlugins,
  RolesPluginApi,
  SelfInfo,
  SharedState,
  UserIdentity,
  UserState,
} from 'trystero';

import type {
  CommitPayload,
  DefusePayload,
  GripPayload,
  JabPayload,
  MatchState,
  PassPayload,
  ProposePayload,
  Profile,
  RevealPayload,
} from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

export const APP_ID = 'nashparty';
export const MAX_USERS = 12;
const IDENTITY_KEY = 'nashparty.identity';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ROOM_ID_PATTERN = /^([A-Z]{4})(?:~([A-Za-z0-9]+))?$/;

type RolesPlugin = RoomPlugin<'roles', RolesPluginApi>;
type NashRoom = RoomWithPlugins<readonly [RolesPlugin]>;

export interface ParsedRoomId {
  code: string;
  hostId: string;
}

/** Splits `ABCD~hostUserId`. Returns `null` for anything else. */
export function parseRoomId(roomId: string): ParsedRoomId | null {
  const match = ROOM_ID_PATTERN.exec(roomId.trim());
  const code = match?.[1];
  const hostId = match?.[2];
  if (code === undefined || hostId === undefined) {
    return null;
  }
  return { code, hostId };
}

/** Upper-cases only the 4 letter prefix so the case-sensitive host id survives. */
function normalizeCode(roomId: string): string {
  const [code = '', hostId] = roomId.trim().split('~');
  return hostId === undefined ? code.toUpperCase() : `${code.toUpperCase()}~${hostId}`;
}

/** Extracts a room id from a pasted invite link or a raw code. */
export function extractRoomId(input: string): string | null {
  const trimmed = input.trim();
  const hashIndex = trimmed.indexOf('#/');
  const candidate = hashIndex >= 0 ? trimmed.slice(hashIndex + 2) : trimmed.replace(/^\/+/, '');
  const normalized = normalizeCode(decodeURIComponent(candidate.split(/[?\s]/)[0] ?? ''));
  return parseRoomId(normalized) === null ? null : normalized;
}

/** Four random letters without look-alikes. */
export function generateRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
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
  room: NashRoom;
  self: SelfInfo;
  code: string;
  roomId: string;
  hostId: string;
  isHost: boolean;
  match: SharedState<MatchState>;
  profile: UserState<Profile | null>;
  commit: UserState<CommitPayload | null>;
  reveal: UserState<RevealPayload | null>;
  defuse: MessageAction<DefusePayload>;
  propose: MessageAction<ProposePayload>;
  pass: MessageAction<PassPayload>;
  grip: MessageAction<GripPayload>;
  jab: MessageAction<JabPayload>;
  onError: (handler: (error: RoomError) => void) => () => void;
  leave: () => Promise<void>;
}

export interface OpenOptions {
  /** `true` creates a fresh room and becomes its verified admin. */
  create: boolean;
  /** 4 letter code when creating, full `ABCD~hostId` when joining. */
  roomId: string;
}

/** Joins (or creates) a room and binds the typed channels. */
export async function openSession(options: OpenOptions): Promise<Session> {
  const code = options.roomId.slice(0, 4).toUpperCase();
  const identity = await loadIdentity();
  const room = joinRoom(
    {
      appId: APP_ID,
      password: code,
      identity,
      maxUsers: MAX_USERS,
      use: [roles({ selfAsAdmin: options.create })] as const,
    },
    options.roomId,
  ) as NashRoom;

  const self = await room.getSelf();
  const parsed = parseRoomId(self.roomId);
  if (parsed === null) {
    await room.leave();
    throw new Error('This room link is not valid.');
  }

  const match = room.makeState<MatchState>('match', EMPTY_MATCH, {
    roles: ['admin'],
    maxBytes: 65_536,
  });
  const profile = room.makeUserState<Profile | null>('profile', null);
  const commit = room.makeUserState<CommitPayload | null>('commit', null);
  const reveal = room.makeUserState<RevealPayload | null>('reveal', null);
  const defuse = room.makeAction<DefusePayload>('defuse');
  const propose = room.makeAction<ProposePayload>('propose');
  const pass = room.makeAction<PassPayload>('pass');
  const grip = room.makeAction<GripPayload>('grip');
  const jab = room.makeAction<JabPayload>('jab');

  return {
    room,
    self,
    code: parsed.code,
    roomId: self.roomId,
    hostId: parsed.hostId,
    isHost: self.isAdmin,
    match: match as SharedState<MatchState>,
    profile,
    commit,
    reveal,
    defuse,
    propose,
    pass,
    grip,
    jab,
    onError: (handler) => room.onError(handler),
    leave: () => room.leave(),
  };
}
