import { describe, expect, it } from 'vitest';

import { GAME_IDS } from '@/types/game';

import {
  botBombWord,
  botCommitMove,
  botHoldMs,
  botRoll,
} from './bots';

describe('bot personalities', () => {
  const commitGames = ['red-blue', 'guess-two-thirds', 'overclock'] as const;

  it('keeps every personality inside the legal moves', () => {
    for (const style of ['chaos', 'coward', 'greedy'] as const) {
      for (const game of commitGames) {
        const move = botCommitMove(style, game, () => 0.1);
        if (game === 'red-blue') {
          expect(move === 'RED' || move === 'BLUE').toBe(true);
        } else if (game === 'overclock') {
          expect(move === 1 || move === 5 || move === 10).toBe(true);
        } else {
          expect(move).toBeGreaterThanOrEqual(0);
          expect(move).toBeLessThanOrEqual(100);
        }
      }
    }
    expect(GAME_IDS).toHaveLength(5);
  });

  it('makes the coward safe and the greedy bold', () => {
    expect(botCommitMove('coward', 'red-blue', () => 0.9)).toBe('RED');
    expect(botCommitMove('greedy', 'red-blue', () => 0)).toBe('BLUE');
    expect(botCommitMove('coward', 'overclock', () => 0.9)).toBe(1);
    expect(botCommitMove('greedy', 'overclock', () => 0)).toBe(10);
    expect(botCommitMove('coward', 'guess-two-thirds', () => 0.9)).toBe(0);
    expect(botCommitMove('greedy', 'guess-two-thirds', () => 0)).toBe(22);
    expect(botHoldMs('coward', () => 0.9)).toBeLessThan(3_000);
    expect(botHoldMs('greedy', () => 0)).toBeGreaterThan(10_000);
    expect(botBombWord('coward', 'pre:str', () => 0)).not.toBe('zznotaword');
    expect(botBombWord('chaos', 'pre:str', () => 0)).toBe('zznotaword');
    expect(botBombWord('chaos', 'pre:str', () => 0.9)).not.toBe('zznotaword');
  });

  it('rolls the same number for the same seat and salt', () => {
    expect(botRoll('bot-chaos', 1)).toBe(botRoll('bot-chaos', 1));
    expect(botRoll('bot-chaos', 1)).not.toBe(botRoll('bot-chaos', 2));
  });
});
