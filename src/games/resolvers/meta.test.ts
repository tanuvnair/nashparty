import { describe, expect, it } from 'vitest';

import { GAME_IDS } from '@/types/game';

import { GAME_META } from './index';

describe('picker copy', () => {
  it('gives every game a four-to-six word hook and a tag', () => {
    for (const id of GAME_IDS) {
      const meta = GAME_META[id];
      const words = meta.hook.trim().split(/\s+/);
      expect(words.length).toBeGreaterThanOrEqual(4);
      expect(words.length).toBeLessThanOrEqual(6);
      expect(['PANIC', 'BLUFF', 'GREED']).toContain(meta.tag);
    }
  });

  it('tells Overclock that bids land in a shown order', () => {
    expect(GAME_META.overclock.steps[2]).toMatch(/shown order/i);
  });
});
