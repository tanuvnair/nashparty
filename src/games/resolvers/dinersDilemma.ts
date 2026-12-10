import type { Outcome, ResolveInput } from '@/types/game';

export const SALAD = { enjoyment: 15, price: 4 } as const;
export const STEAK = { enjoyment: 35, price: 28 } as const;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Everyone splits the bill equally, so each steak is subsidised by the table. */
export function resolveDinersDilemma(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};

  const diners: { id: string; dish: typeof SALAD | typeof STEAK }[] = [];
  for (const id of input.roster) {
    const move = input.moves[id];
    if (move === 'SALAD') {
      diners.push({ id, dish: SALAD });
    } else if (move === 'STEAK') {
      diners.push({ id, dish: STEAK });
    } else {
      deltas[id] = 0;
      notes[id] = 'You never ordered.';
    }
  }

  if (diners.length === 0) {
    return { deltas, headline: 'Nobody ordered a thing.', notes, stats };
  }

  const bill = diners.reduce((sum, d) => sum + d.dish.price, 0);
  const share = bill / diners.length;
  let steaks = 0;

  for (const { id, dish } of diners) {
    deltas[id] = round1(dish.enjoyment - share);
    const isSteak = dish === STEAK;
    if (isSteak) {
      steaks += 1;
    }
    notes[id] = isSteak
      ? `Steak. ${dish.enjoyment} of joy, minus your $${share.toFixed(2)} of the bill.`
      : `Salad. ${dish.enjoyment} of joy, minus your $${share.toFixed(2)} of the bill.`;
  }

  return {
    deltas,
    headline: `The bill is $${bill}. That's $${share.toFixed(2)} each, and ${steaks} of you ordered steak.`,
    notes,
    stats,
  };
}
