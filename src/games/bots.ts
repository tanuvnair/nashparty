/**
 * Personalities for the three host-simulated seats.
 * Pure: the host applies whatever these functions return.
 */

import { exampleWord } from '@/games/resolvers/categories';
import type { BotSeat, BotStyle, GameId, Move } from '@/types/game';

export const BOTS: readonly BotSeat[] = [
  { id: 'bot-chaos', name: 'Chaos Bot', hue: 0, style: 'chaos' },
  { id: 'bot-coward', name: 'Coward Bot', hue: 4, style: 'coward' },
  { id: 'bot-greedy', name: 'Greedy Bot', hue: 8, style: 'greedy' },
];

const CHUNKS = [1, 5, 10] as const;

/** Stable 0..1 roll so a bot's bid does not flicker between host ticks. */
export function botRoll(id: string, salt: number): number {
  let hash = 2166136261;
  const text = `${id}:${salt}`;
  for (const char of text) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

/** A legal lock-in for a commit game. */
export function botCommitMove(style: BotStyle, game: GameId, random: () => number): Move {
  if (game === 'red-blue') {
    if (style === 'coward') {
      return 'RED';
    }
    if (style === 'greedy') {
      return 'BLUE';
    }
    return random() < 0.5 ? 'RED' : 'BLUE';
  }
  if (game === 'guess-two-thirds') {
    if (style === 'coward') {
      return 0;
    }
    if (style === 'greedy') {
      return 22;
    }
    return Math.floor(random() * 101);
  }
  if (game === 'overclock') {
    if (style === 'coward') {
      return 1;
    }
    if (style === 'greedy') {
      return 10;
    }
    return CHUNKS[Math.floor(random() * CHUNKS.length)] ?? 1;
  }
  return 0;
}

/** How long this bot clings before letting go. */
export function botHoldMs(style: BotStyle, random: () => number): number {
  if (style === 'coward') {
    return 1_500;
  }
  if (style === 'greedy') {
    return 16_000;
  }
  return 2_000 + Math.floor(random() * 12_000);
}

/** How long the bot waits, after receiving the bomb, before offering a word. */
export function botBombDelayMs(style: BotStyle): number {
  if (style === 'coward') {
    return 700;
  }
  if (style === 'greedy') {
    return 2_800;
  }
  return 1_600;
}

/** The word this bot will try to pass. Chaos sometimes offers junk. */
export function botBombWord(style: BotStyle, categoryId: string, random: () => number): string {
  const good = exampleWord(categoryId) ?? 'apple';
  if (style === 'chaos' && random() < 0.35) {
    return 'zznotaword';
  }
  return good;
}

/** What the room sees while the bot is still typing. */
export function botDraftText(word: string, elapsedMs: number, delayMs: number): string {
  if (delayMs <= 0) {
    return word;
  }
  const count = Math.max(1, Math.min(word.length, Math.ceil((elapsedMs / delayMs) * word.length)));
  return word.slice(0, count);
}
