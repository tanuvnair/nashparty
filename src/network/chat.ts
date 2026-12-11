/**
 * Room chat is ephemeral. Lines live on each device, never on the match.
 */

import { EMOTE_IDS, type EmoteId } from '@/types/game';

export const CHAT_MAX_LENGTH = 160;
export const CHAT_LOG_LIMIT = 80;
export const CHAT_NAME_MAX = 16;

export const EMOTE_GLYPH: Record<EmoteId, string> = {
  skull: '💀',
  clown: '🤡',
  fire: '🔥',
  eyes: '👀',
};

export const EMOTE_LABEL: Record<EmoteId, string> = {
  skull: 'Skull',
  clown: 'Clown',
  fire: 'Fire',
  eyes: 'Eyes',
};

export interface ChatLine {
  id: string;
  userId: string;
  name: string;
  hue: number;
  body: string;
  at: number;
  emote: EmoteId | null;
}

function withoutControls(value: string, replacement: string): string {
  let out = '';
  for (const char of value) {
    const code = char.charCodeAt(0);
    out += code <= 31 || code === 127 ? replacement : char;
  }
  return out;
}

/** A single-line message, or null when there is nothing worth sending. */
export function cleanChatBody(body: string): string | null {
  const text = withoutControls(body, ' ').replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > CHAT_MAX_LENGTH) {
    return null;
  }
  return text;
}

/** A display name short enough for the name gate, or null. */
export function cleanChatName(name: string): string | null {
  const text = withoutControls(name, '').trim();
  if (text.length === 0 || text.length > CHAT_NAME_MAX) {
    return null;
  }
  return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isEmoteId(value: string): value is EmoteId {
  for (const id of EMOTE_IDS) {
    if (id === value) {
      return true;
    }
  }
  return false;
}

/**
 * Accepts a peer's chat action. Rejects anything that is not a short line
 * from a named player, including a reaction whose text is not that glyph.
 */
export function acceptChatMessage(payload: unknown, userId: string): ChatLine | null {
  if (!isRecord(payload) || userId.length === 0) {
    return null;
  }
  const { id, at, hue, emote } = payload;
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) {
    return null;
  }
  if (typeof at !== 'number' || !Number.isFinite(at)) {
    return null;
  }
  if (typeof hue !== 'number' || !Number.isInteger(hue) || hue < 0 || hue > 11) {
    return null;
  }
  const name = typeof payload.name === 'string' ? cleanChatName(payload.name) : null;
  const body = typeof payload.body === 'string' ? cleanChatBody(payload.body) : null;
  if (name === null || body === null) {
    return null;
  }
  if (emote === null) {
    return { id, userId, name, hue, body, at, emote: null };
  }
  if (typeof emote !== 'string' || !isEmoteId(emote) || body !== EMOTE_GLYPH[emote]) {
    return null;
  }
  return { id, userId, name, hue, body, at, emote };
}

/** Appends a line, ignoring a duplicate id and keeping the newest cap. */
export function appendChat(log: readonly ChatLine[], line: ChatLine): readonly ChatLine[] {
  if (log.some((item) => item.id === line.id)) {
    return log;
  }
  const next = [...log, line];
  return next.length > CHAT_LOG_LIMIT ? next.slice(next.length - CHAT_LOG_LIMIT) : next;
}

/** How many other people's lines arrived after the one the reader last saw. */
export function unreadChatCount(
  lines: readonly ChatLine[],
  seenId: string | null,
  selfId: string,
): number {
  let start = 0;
  if (seenId !== null) {
    const index = lines.findIndex((line) => line.id === seenId);
    start = index === -1 ? 0 : index + 1;
  }
  let count = 0;
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.userId !== selfId) {
      count += 1;
    }
  }
  return count;
}
