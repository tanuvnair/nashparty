import { describe, expect, it } from 'vitest';

import type { Ledger } from '@/types/game';

import { awardTitles } from './superlatives';

function entry(patch: Partial<Ledger[string]> = {}): Ledger[string] {
  return { casualties: 0, redPicks: 0, reactorBusts: 0, longestHoldMs: 0, ...patch };
}

describe('superlatives', () => {
  it('awards each title to a strict non-zero leader', () => {
    const ledger: Ledger = {
      ada: entry({ redPicks: 3, reactorBusts: 1, longestHoldMs: 4_000 }),
      bea: entry({ redPicks: 1, reactorBusts: 2, longestHoldMs: 9_000 }),
      cy: entry({ redPicks: 0, reactorBusts: 0, longestHoldMs: 1_000 }),
    };
    expect(awardTitles(ledger)).toEqual([
      { id: 'cockroach', title: 'The Cockroach', playerId: 'ada' },
      { id: 'liability', title: 'Walking Liability', playerId: 'bea' },
      { id: 'cold-blooded', title: 'Cold-Blooded', playerId: 'bea' },
    ]);
  });

  it('awards nothing on a tie or a zero', () => {
    const ledger: Ledger = {
      ada: entry({ redPicks: 2, reactorBusts: 0, longestHoldMs: 5_000 }),
      bea: entry({ redPicks: 2, reactorBusts: 0, longestHoldMs: 5_000 }),
    };
    expect(awardTitles(ledger)).toEqual([]);
  });
});
