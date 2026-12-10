/** Commit-reveal primitives built on the browser's Web Crypto API. */

import type { Move } from '@/types/game';

/** Context that binds a commitment to one player in one round. */
export interface CommitBinding {
  round: number;
  userId: string;
}

const SALT_BYTES = 16;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Returns a random 16-byte salt as lowercase hex. */
export function generateSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Hashes `${JSON.stringify(move)}:${salt}` plus the round and player id.
 * Binding the id and round stops a peer from replaying someone else's hash.
 */
export async function hashMove(
  move: Move,
  salt: string,
  binding: CommitBinding,
): Promise<string> {
  const preimage = `${JSON.stringify(move)}:${salt}:${binding.round}:${binding.userId}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(preimage),
  );
  return toHex(new Uint8Array(digest));
}

/** Re-hashes a revealed move and compares it with the committed hash. */
export async function verifyMove(
  expectedHash: string,
  move: Move,
  salt: string,
  binding: CommitBinding,
): Promise<boolean> {
  const actual = await hashMove(move, salt, binding);
  return actual === expectedHash;
}
