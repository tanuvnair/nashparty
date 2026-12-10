import { describe, expect, it } from 'vitest';

import { extractRoomId, formatRoomCode, generateRoomCode, parseRoomId } from '@/network/p2p';

describe('room codes', () => {
  it('generates eight digits', () => {
    expect(generateRoomCode()).toMatch(/^\d{8}$/);
  });

  it('reads a code from a link, a spaced code, or the digits alone', () => {
    expect(extractRoomId('https://nashparty.vunat.in/#/48291736')).toBe('48291736');
    expect(extractRoomId('4829 1736')).toBe('48291736');
    expect(parseRoomId('48291736')).toBe('48291736');
  });

  it('rejects the old host-key links and short codes', () => {
    expect(extractRoomId('https://nashparty.vunat.in/#/HAPC~3GiBE5mxCEkjk493Jm8OLI')).toBeNull();
    expect(parseRoomId('4829')).toBeNull();
    expect(parseRoomId('abcdefgh')).toBeNull();
  });

  it('groups the code for reading', () => {
    expect(formatRoomCode('48291736')).toBe('4829 1736');
  });
});
