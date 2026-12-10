import type { Outcome, ResolveInput } from '@/types/game';

export const PASS_POINTS = 6;
export const BOMB_PENALTY = -18;
export const FUSE_MIN_MS = 8_000;
export const FUSE_MAX_MS = 25_000;

export function rollFuseMs(random: () => number): number {
  const span = FUSE_MAX_MS - FUSE_MIN_MS;
  return FUSE_MIN_MS + Math.floor(random() * (span + 1));
}

/** 0 is calm, 1 is panic. Ramps toward the long end of the fuse without naming it. */
export function bombHeat(heldMs: number): number {
  if (heldMs <= 0) {
    return 0;
  }
  if (heldMs < FUSE_MIN_MS) {
    return (heldMs / FUSE_MIN_MS) * 0.35;
  }
  const span = FUSE_MAX_MS - FUSE_MIN_MS;
  return Math.min(1, 0.35 + ((heldMs - FUSE_MIN_MS) / span) * 0.65);
}

/** The holder eats the blast. Everyone else keeps what they earned passing it. */
export function resolvePassTheBomb(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};
  const live = input.live?.kind === 'bomb' ? input.live : null;
  const holder = live?.holder ?? null;

  for (const id of input.roster) {
    if (live === null) {
      deltas[id] = 0;
      notes[id] = 'The bomb never showed up.';
    } else if (id === holder) {
      deltas[id] = BOMB_PENALTY;
      notes[id] = 'It went off in your hands. Your passes this round are gone.';
      stats[id] = { casualties: 1 };
    } else {
      const banked = live.banked[id] ?? 0;
      deltas[id] = banked;
      notes[id] = banked > 0 ? 'You passed it clean.' : 'You never had to touch it.';
    }
  }

  return {
    deltas,
    headline: holder === null ? 'The bomb fizzled.' : 'Boom. Somebody blanked.',
    notes,
    stats,
  };
}
