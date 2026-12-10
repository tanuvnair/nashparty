import { describe, expect, it } from 'vitest';

import type { Move, PirateState, ResolveInput } from '@/types/game';

import { exampleWord, judgeWord } from './categories';
import { resolveDeadSwitch, switchMultiplier, switchPoints } from './deadSwitch';
import { resolveDinersDilemma } from './dinersDilemma';
import { replayReactor, resolveOverclock } from './overclock';
import { resolvePassTheBomb } from './passTheBomb';
import { resolveGuessTwoThirds } from './guessTwoThirds';
import {
  advancePirates,
  defaultProposal,
  resolvePiratesGold,
  tallyPirateVote,
  validateProposal,
} from './piratesGold';
import { resolveRedBlue } from './redBlue';
import { pairRoster, resolveSplitOrSteal } from './splitOrSteal';
import { resolveVolunteersDilemma } from './volunteersDilemma';

function input(moves: Record<string, Move | null>, extra: Partial<ResolveInput> = {}): ResolveInput {
  return {
    roster: Object.keys(moves),
    moves,
    pairs: [],
    pirates: null,
    defusedBy: null,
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

describe('split or steal', () => {
  const pairs: [string, string | null][] = [['a', 'b'], ['c', 'd']];

  it('pays 20/20, 40/0, and 0/0 for the three outcomes', () => {
    const out = resolveSplitOrSteal(
      input({ a: 'SPLIT', b: 'SPLIT', c: 'STEAL', d: 'SPLIT' }, { pairs }),
    );
    expect(out.deltas).toEqual({ a: 20, b: 20, c: 40, d: 0 });
    expect(out.stats['c']).toEqual({ steals: 1 });
    expect(out.stats['d']).toEqual({ casualties: 1 });
  });

  it('pays nothing when both steal', () => {
    const out = resolveSplitOrSteal(
      input({ a: 'STEAL', b: 'STEAL', c: 'SPLIT', d: 'SPLIT' }, { pairs }),
    );
    expect(out.deltas['a']).toBe(0);
    expect(out.deltas['b']).toBe(0);
  });

  it('gives the partner of a forfeiter a safe share', () => {
    const out = resolveSplitOrSteal(
      input({ a: null, b: 'STEAL', c: 'SPLIT', d: 'SPLIT' }, { pairs }),
    );
    expect(out.deltas['a']).toBe(0);
    expect(out.deltas['b']).toBe(20);
  });

  it('sits the odd player out', () => {
    const out = resolveSplitOrSteal(
      input({ a: 'SPLIT', b: 'SPLIT', c: 'SPLIT' }, { pairs: pairRoster(['a', 'b', 'c']) }),
    );
    expect(out.deltas).toEqual({ a: 20, b: 20, c: 0 });
  });
});

describe("diner's dilemma", () => {
  it('charges everyone an equal share of the bill', () => {
    const out = resolveDinersDilemma(input({ a: 'STEAK', b: 'SALAD', c: 'SALAD' }));
    // bill 28 + 4 + 4 = 36, share 12.
    expect(out.deltas).toEqual({ a: 23, b: 3, c: 3 });
  });

  it('makes all-salad better than all-steak', () => {
    const salad = resolveDinersDilemma(input({ a: 'SALAD', b: 'SALAD' }));
    const steak = resolveDinersDilemma(input({ a: 'STEAK', b: 'STEAK' }));
    expect(salad.deltas['a']).toBe(11);
    expect(steak.deltas['a']).toBe(7);
  });

  it('rounds to one decimal', () => {
    const out = resolveDinersDilemma(input({ a: 'STEAK', b: 'SALAD', c: 'SALAD', d: 'SALAD' }));
    // bill 40, share 10 exactly.
    expect(out.deltas['a']).toBe(25);
    const odd = resolveDinersDilemma(input({ a: 'STEAK', b: 'SALAD', c: 'SALAD' }));
    expect(odd.deltas['b']).toBe(3);
  });
});

describe("volunteer's dilemma", () => {
  it('pays the volunteer 0 and everyone else 20', () => {
    const out = resolveVolunteersDilemma(input({ a: null, b: null, c: null }, { defusedBy: 'b' }));
    expect(out.deltas).toEqual({ a: 20, b: 0, c: 20 });
    expect(out.stats['b']).toEqual({ volunteers: 1 });
  });

  it('costs everyone 15 when nobody defuses', () => {
    const out = resolveVolunteersDilemma(input({ a: null, b: null }));
    expect(out.deltas).toEqual({ a: -15, b: -15 });
  });
});

describe("pirate's gold", () => {
  const fresh = (alive: string[]): PirateState => ({
    alive,
    eliminated: [],
    proposal: null,
    history: [],
  });

  it('validates proposals', () => {
    expect(validateProposal(['a', 'b'], { a: 60, b: 40 })).toBe(true);
    expect(validateProposal(['a', 'b'], { a: 60, b: 30 })).toBe(false);
    expect(validateProposal(['a', 'b'], { a: 100 })).toBe(false);
    expect(validateProposal(['a', 'b'], { a: 150, b: -50 })).toBe(false);
    expect(validateProposal(['a', 'b'], { a: 50.5, b: 49.5 })).toBe(false);
  });

  it('builds an even default proposal summing to 100', () => {
    const split = defaultProposal(['a', 'b', 'c']);
    expect(Object.values(split).reduce((x, y) => x + y, 0)).toBe(100);
    expect(split['a']).toBe(34);
  });

  it('passes with at least half Yes and counts absentees as No', () => {
    expect(tallyPirateVote(['a', 'b'], { a: 'YES', b: 'NO' }).passed).toBe(true);
    expect(tallyPirateVote(['a', 'b', 'c'], { a: 'YES', b: null, c: null }).passed).toBe(false);
  });

  it('eliminates a rejected proposer and promotes the next rank', () => {
    const state = { ...fresh(['a', 'b', 'c']), proposal: { a: 98, b: 1, c: 1 } };
    const step = advancePirates(state, { a: 'YES', b: 'NO', c: 'NO' });
    expect(step.done).toBe(false);
    expect(step.pirates.alive).toEqual(['b', 'c']);
    expect(step.pirates.eliminated).toEqual(['a']);
  });

  it('ends with the last pirate taking everything', () => {
    const state = { ...fresh(['b', 'c']), proposal: { b: 99, c: 1 } };
    const step = advancePirates(state, { b: 'NO', c: 'NO' });
    expect(step.done).toBe(true);
    const out = resolvePiratesGold(
      input({ a: null, b: null, c: null }, { pirates: step.pirates }),
    );
    expect(out.deltas).toEqual({ a: 0, b: 0, c: 100 });
  });

  it('pays out the accepted split', () => {
    const state = { ...fresh(['a', 'b', 'c']), proposal: { a: 50, b: 25, c: 25 } };
    const step = advancePirates(state, { a: 'YES', b: 'YES', c: 'NO' });
    expect(step.done).toBe(true);
    const out = resolvePiratesGold(
      input({ a: null, b: null, c: null }, { pirates: step.pirates }),
    );
    expect(out.deltas).toEqual({ a: 50, b: 25, c: 25 });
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
              a: { holding: true, since: 0, banked: 20 },
              b: { holding: false, since: 0, banked: 12 },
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
            cap: 9,
            busted: 'b',
          },
        },
      ),
    );
    expect(out.deltas).toEqual({ a: 5, b: 0, c: 0 });
  });
});
