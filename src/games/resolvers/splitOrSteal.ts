import type { Outcome, ResolveInput } from '@/types/game';

export const SPLIT_POINTS = 20;
export const STEAL_POINTS = 40;

type Choice = 'SPLIT' | 'STEAL' | null;

function asChoice(move: unknown): Choice {
  return move === 'SPLIT' || move === 'STEAL' ? move : null;
}

/** Pairs share a 40-point pot. Odd players sit out. */
export function resolveSplitOrSteal(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};

  const bump = (id: string, key: 'steals' | 'casualties') => {
    const entry = stats[id] ?? {};
    entry[key] = (entry[key] ?? 0) + 1;
    stats[id] = entry;
  };

  let steals = 0;
  let splits = 0;

  for (const [a, b] of input.pairs) {
    if (b === null) {
      deltas[a] = 0;
      notes[a] = 'No partner this round. You sat out.';
      continue;
    }
    const ca = asChoice(input.moves[a]);
    const cb = asChoice(input.moves[b]);

    if (ca === null && cb === null) {
      deltas[a] = 0;
      deltas[b] = 0;
      notes[a] = notes[b] = 'Both of you forfeited.';
    } else if (ca === null || cb === null) {
      const [ghost, present] = ca === null ? [a, b] : [b, a];
      deltas[ghost] = 0;
      deltas[present] = SPLIT_POINTS;
      notes[ghost] = 'You forfeited this round.';
      notes[present] = 'Your partner vanished, so you take a safe share.';
    } else if (ca === 'SPLIT' && cb === 'SPLIT') {
      deltas[a] = deltas[b] = SPLIT_POINTS;
      notes[a] = notes[b] = 'Both split. Friendship intact, for now.';
      splits += 1;
    } else if (ca === 'STEAL' && cb === 'STEAL') {
      deltas[a] = deltas[b] = 0;
      notes[a] = notes[b] = 'Both stole. Nobody got anything.';
      bump(a, 'steals');
      bump(b, 'steals');
      steals += 2;
    } else {
      const [thief, victim] = ca === 'STEAL' ? [a, b] : [b, a];
      deltas[thief] = STEAL_POINTS;
      deltas[victim] = 0;
      notes[thief] = 'You stole the whole pot.';
      notes[victim] = 'You split and got robbed.';
      bump(thief, 'steals');
      bump(victim, 'casualties');
      steals += 1;
    }
  }

  for (const id of input.roster) {
    if (!(id in deltas)) {
      deltas[id] = 0;
      notes[id] = 'No pairing this round.';
    }
  }

  const headline =
    steals === 0 && splits === 0
      ? 'No deals were made.'
      : `${splits} peaceful split${splits === 1 ? '' : 's'}, ${steals} steal${steals === 1 ? '' : 's'}.`;

  return { deltas, headline, notes, stats };
}

/** Pairs shuffled roster ids head to head. The last odd player gets `null`. */
export function pairRoster(roster: string[]): [string, string | null][] {
  const pairs: [string, string | null][] = [];
  for (let i = 0; i < roster.length; i += 2) {
    const a = roster[i];
    const b = roster[i + 1] ?? null;
    if (a !== undefined) {
      pairs.push([a, b]);
    }
  }
  return pairs;
}
