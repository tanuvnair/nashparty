/** Ephemeral reactions. The stage drains this once per frame. */

import type { EmoteId } from '@/types/game';

export interface EmoteEvent {
  playerId: string;
  emote: EmoteId;
}

const pending: EmoteEvent[] = [];

export function pushEmote(playerId: string, emote: EmoteId): void {
  pending.push({ playerId, emote });
  if (pending.length > 24) {
    pending.shift();
  }
}

export function drainEmotes(): EmoteEvent[] {
  const events = pending.slice();
  pending.length = 0;
  return events;
}
