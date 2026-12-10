import type { Outcome, ResolveInput } from '@/types/game';

export const VOLUNTEER_BOMB_MS = 15_000;
export const SAVED_POINTS = 20;
export const EXPLOSION_POINTS = -15;

/** The first defuser scores 0, everyone else +20. If nobody defuses, all lose 15. */
export function resolveVolunteersDilemma(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};
  const hero = input.defusedBy !== null && input.roster.includes(input.defusedBy)
    ? input.defusedBy
    : null;

  for (const id of input.roster) {
    if (hero === null) {
      deltas[id] = EXPLOSION_POINTS;
      notes[id] = 'Nobody moved. The bomb went off.';
      stats[id] = { casualties: 1 };
    } else if (id === hero) {
      deltas[id] = 0;
      notes[id] = 'You took one for the team.';
      stats[id] = { volunteers: 1 };
    } else {
      deltas[id] = SAVED_POINTS;
      notes[id] = 'Someone else defused it. You got lucky.';
    }
  }

  return {
    deltas,
    headline: hero === null ? 'Boom. Everyone waited.' : 'The bomb was defused.',
    notes,
    stats,
  };
}
