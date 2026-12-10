import type { Outcome, ResolveInput } from '@/types/game';

export const RED_POINTS = 10;
export const BLUE_POINTS = 25;

/** Red always survives. Blue survives only if at least half the room picks Blue. */
export function resolveRedBlue(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};

  const picks = input.roster.map((id) => ({ id, move: input.moves[id] }));
  const players = picks.filter((p) => p.move === 'RED' || p.move === 'BLUE');
  const blues = players.filter((p) => p.move === 'BLUE').length;
  const blueHolds = players.length > 0 && blues * 2 >= players.length;

  for (const { id, move } of picks) {
    if (move === 'RED') {
      deltas[id] = RED_POINTS;
      notes[id] = 'Picked Red and walked away safe.';
    } else if (move === 'BLUE' && blueHolds) {
      deltas[id] = BLUE_POINTS;
      notes[id] = 'Picked Blue and the room held the line.';
    } else if (move === 'BLUE') {
      deltas[id] = 0;
      notes[id] = 'Picked Blue and perished.';
      stats[id] = { casualties: 1 };
    } else {
      deltas[id] = 0;
      notes[id] = 'No valid pick this round.';
    }
  }

  const headline =
    players.length === 0
      ? 'Nobody picked.'
      : blueHolds
        ? `Blue held with ${blues} of ${players.length}.`
        : `Blue collapsed with only ${blues} of ${players.length}.`;

  return { deltas, headline, notes, stats };
}
