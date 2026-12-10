import { describe, expect, it } from 'vitest';

import { generateSalt, hashMove, verifyMove } from './crypto';

const binding = { round: 3, userId: 'alice' };

describe('crypto', () => {
  it('generates distinct 16-byte hex salts', () => {
    const a = generateSalt();
    const b = generateSalt();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });

  it('hashes deterministically to 64 hex characters', async () => {
    const one = await hashMove('BLUE', 'salt', binding);
    const two = await hashMove('BLUE', 'salt', binding);
    expect(one).toBe(two);
    expect(one).toMatch(/^[0-9a-f]{64}$/);
  });

  it('verifies the same move and salt', async () => {
    const hash = await hashMove(42, 'abc', binding);
    expect(await verifyMove(hash, 42, 'abc', binding)).toBe(true);
  });

  it('rejects a changed move, salt, round, or player', async () => {
    const hash = await hashMove('RED', 'abc', binding);
    expect(await verifyMove(hash, 'BLUE', 'abc', binding)).toBe(false);
    expect(await verifyMove(hash, 'RED', 'abd', binding)).toBe(false);
    expect(await verifyMove(hash, 'RED', 'abc', { ...binding, round: 4 })).toBe(false);
    expect(await verifyMove(hash, 'RED', 'abc', { ...binding, userId: 'bob' })).toBe(false);
  });

  it('distinguishes the number 5 from the string "5"', async () => {
    const hash = await hashMove(5, 'x', binding);
    expect(await verifyMove(hash, '5', 'x', binding)).toBe(false);
  });
});
