import { describe, expect, it } from 'vitest';

import type { Move, ResolveInput } from '@/types/game';

import {
  CATEGORIES,
  exampleWord,
  installDictionary,
  isDictionaryLoaded,
  judgeWord,
  mightBeValidLater,
} from './categories';
import { resolveDeadSwitch, switchMultiplier, switchPoints } from './deadSwitch';
import { describeBurst, replayReactor, resolveOverclock } from './overclock';
import { resolvePassTheBomb } from './passTheBomb';
import { resolveGuessTwoThirds } from './guessTwoThirds';
import { resolveRedBlue } from './redBlue';

function input(moves: Record<string, Move | null>, extra: Partial<ResolveInput> = {}): ResolveInput {
  return {
    roster: Object.keys(moves),
    moves,
    live: null,
    ...extra,
  };
}

describe('red or blue', () => {
  it('pays Blue 25 when at least half pick Blue', () => {
    const out = resolveRedBlue(input({ a: 'BLUE', b: 'BLUE', c: 'RED', d: 'RED' }));
    expect(out.deltas).toEqual({ a: 25, b: 25, c: 10, d: 10 });
  });

  it('kills Blue when under half pick Blue', () => {
    const out = resolveRedBlue(input({ a: 'BLUE', b: 'RED', c: 'RED' }));
    expect(out.deltas).toEqual({ a: 0, b: 10, c: 10 });
    expect(out.stats['a']).toEqual({ casualties: 1 });
  });

  it('ignores forfeits when counting the room', () => {
    const out = resolveRedBlue(input({ a: 'BLUE', b: null }));
    expect(out.deltas).toEqual({ a: 25, b: 0 });
  });
});

describe('guess two thirds', () => {
  it('rewards the closest guess to two thirds of the average', () => {
    const out = resolveGuessTwoThirds(input({ a: 0, b: 30, c: 60 }));
    // average 30, target 20: a is 20 away, b is 10 away, c is 40 away.
    expect(out.deltas).toEqual({ a: 0, b: 30, c: 0 });
  });

  it('shares the win between ties', () => {
    const out = resolveGuessTwoThirds(input({ a: 10, b: 10, c: 90 }));
    expect(out.deltas['a']).toBe(30);
    expect(out.deltas['b']).toBe(30);
    expect(out.deltas['c']).toBe(0);
  });

  it('rejects out-of-range and fractional guesses', () => {
    const out = resolveGuessTwoThirds(input({ a: 101, b: 2.5, c: 50 }));
    expect(out.deltas).toEqual({ a: 0, b: 0, c: 30 });
  });
});

describe('pass the bomb words', () => {
  it('accepts a sticky word and rejects a repeat', () => {
    expect(judgeWord('sticky', 'Honey!', []).ok).toBe(false);
    expect(judgeWord('sticky', 'honey', [])).toEqual({ ok: true, normal: 'honey' });
    expect(judgeWord('sticky', 'honey', ['honey']).ok).toBe(false);
    expect(judgeWord('sticky', 'chair', []).ok).toBe(false);
  });

  it('keeps prefix words inside the room dictionary', () => {
    const word = exampleWord('pre:str');
    expect(word).not.toBeNull();
    expect(judgeWord('pre:str', word ?? '', []).ok).toBe(true);
    expect(judgeWord('pre:str', 'straaa', []).ok).toBe(false);
  });

  it('accepts its own example in every category before the word list loads', () => {
    for (const category of CATEGORIES) {
      expect(judgeWord(category.id, category.example, []).ok, category.id).toBe(true);
    }
  });

  it('accepts plurals and rejects a plural of a word already said', () => {
    expect(judgeWord('animals', 'dogs', []).ok).toBe(true);
    expect(judgeWord('animals', 'ponies', []).ok).toBe(false);
    expect(judgeWord('animals', 'foxes', []).ok).toBe(true);
    expect(judgeWord('animals', 'dogs', ['dog']).ok).toBe(false);
    expect(judgeWord('animals', 'dog', ['dogs']).ok).toBe(false);
  });

  it('judges letter categories against the full word list once it loads', () => {
    expect(judgeWord('pre:str', 'strudel', []).ok).toBe(false);
    expect(mightBeValidLater('pre:str', 'strudel', [])).toBe(true);
    expect(mightBeValidLater('animals', 'strudel', [])).toBe(false);
    installDictionary('strudel\nstrumpet\nzzz\n');
    expect(isDictionaryLoaded()).toBe(true);
    expect(judgeWord('pre:str', 'strudel', []).ok).toBe(true);
    expect(judgeWord('pre:str', 'strudel', ['strudel']).ok).toBe(false);
    expect(judgeWord('pre:str', 'strzzz', []).ok).toBe(false);
    expect(mightBeValidLater('pre:str', 'strzzz', [])).toBe(false);
  });
});

describe('pass the bomb scoring', () => {
  it('punishes the holder and keeps everyone else their passes', () => {
    const out = resolvePassTheBomb(
      input(
        { a: null, b: null },
        {
          live: {
            kind: 'bomb',
            deal: 1,
            holder: 'a',
            category: 'sticky',
            prompt: 'Things that are sticky',
            used: ['honey'],
            banked: { b: 6 },
            heldAt: 0,
            reject: null,
          },
        },
      ),
    );
    expect(out.deltas).toEqual({ a: -18, b: 6 });
    expect(out.stats['a']).toEqual({ casualties: 1 });
  });
});

describe('dead man\'s switch', () => {
  it('climbs from 1x toward 10x and pays more the longer you cling', () => {
    expect(switchMultiplier(0)).toBe(1);
    expect(switchMultiplier(20_000)).toBe(10);
    expect(switchPoints(10_000)).toBeGreaterThan(switchPoints(5_000));
    expect(switchPoints(10_000)).toBe(15);
  });

  it('zeroes anyone still holding and keeps a clean release', () => {
    const out = resolveDeadSwitch(
      input(
        { a: null, b: null },
        {
          live: {
            kind: 'switch',
            deal: 1,
            startedAt: 0,
            grips: {
              a: { holding: true, since: 0, banked: 20, peakMs: 4_000 },
              b: { holding: false, since: 0, banked: 12, peakMs: 3_000 },
            },
            jab: null,
          },
        },
      ),
    );
    expect(out.deltas).toEqual({ a: 0, b: 12 });
  });
});

describe('overclock', () => {
  it('stops on the shove that crosses the hidden cap', () => {
    const replay = replayReactor(
      [{ order: ['a', 'b', 'c'], adds: { a: 5, b: 5, c: 10 } }],
      9,
    );
    expect(replay.busted).toBe('b');
    expect(replay.banked).toEqual({ a: 5 });
    expect(replay.charge).toBe(5);
    const out = resolveOverclock(
      input(
        { a: null, b: null, c: null },
        {
          live: {
            kind: 'reactor',
            deal: 1,
            charge: replay.charge,
            banked: replay.banked,
            burst: 1,
            dumps: [{ order: ['a', 'b', 'c'], adds: { a: 5, b: 5, c: 10 } }],
            order: ['a', 'b', 'c'],
            cap: 9,
            busted: 'b',
          },
        },
      ),
    );
    expect(out.deltas).toEqual({ a: 5, b: 0, c: 0 });
  });

  it('names the crossing add and drops everyone after it', () => {
    const steps = describeBurst(['a', 'b', 'c'], { a: 5, b: 5, c: 10 }, 0, 9);
    expect(steps.map((step) => step.id)).toEqual(['a', 'b', 'c']);
    expect(steps[1]?.crossed).toBe(true);
    expect(steps[2]?.landed).toBe(false);
    expect(steps[0]?.total).toBe(5);
  });
});
