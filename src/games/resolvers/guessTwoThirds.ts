import type { Outcome, ResolveInput } from '@/types/game';

export const GUESS_WIN_POINTS = 30;
export const GUESS_MIN = 0;
export const GUESS_MAX = 100;
const EPSILON = 1e-9;

export function isValidGuess(move: unknown): move is number {
  return (
    typeof move === 'number' &&
    Number.isInteger(move) &&
    move >= GUESS_MIN &&
    move <= GUESS_MAX
  );
}

/** Target is two thirds of the average. The closest guess wins. */
export function resolveGuessTwoThirds(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};

  const guesses: { id: string; guess: number }[] = [];
  for (const id of input.roster) {
    const move = input.moves[id];
    if (isValidGuess(move)) {
      guesses.push({ id, guess: move });
    } else {
      deltas[id] = 0;
      notes[id] = 'No valid guess this round.';
    }
  }

  if (guesses.length === 0) {
    return { deltas, headline: 'Nobody guessed.', notes, stats };
  }

  const average = guesses.reduce((sum, g) => sum + g.guess, 0) / guesses.length;
  const target = (average * 2) / 3;
  const best = Math.min(...guesses.map((g) => Math.abs(g.guess - target)));

  for (const { id, guess } of guesses) {
    const distance = Math.abs(guess - target);
    const won = distance - best <= EPSILON;
    deltas[id] = won ? GUESS_WIN_POINTS : 0;
    notes[id] = won
      ? `Guessed ${guess}, closest to the target by ${distance.toFixed(2)}.`
      : `Guessed ${guess}, missed the target by ${distance.toFixed(2)}.`;
  }

  return {
    deltas,
    headline: `Average ${average.toFixed(2)}, target ${target.toFixed(2)}.`,
    notes,
    stats,
  };
}

export function guessTarget(guesses: number[]): { average: number; target: number } {
  const average =
    guesses.length === 0 ? 0 : guesses.reduce((sum, g) => sum + g, 0) / guesses.length;
  return { average, target: (average * 2) / 3 };
}
