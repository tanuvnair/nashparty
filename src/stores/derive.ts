/**
 * Pure derivations from raw room data. The client never trusts the host's
 * published scores: it recomputes them from verified reveals and flags any
 * disagreement.
 */

import { resolveGame } from '@/games/resolvers';
import type {
  Ledger,
  MatchState,
  Move,
  Outcome,
  RevealPayload,
} from '@/types/game';

export interface ResultsView {
  /** Locally recomputed outcome. This is what the UI shows. */
  outcome: Outcome;
  /** Moves the client used, after local verification. */
  moves: Record<string, Move | null>;
  /** Players whose reveal did not match their commitment. */
  tampered: string[];
  /** Players whose move the host published differently from a verified reveal. */
  hostAltered: string[];
  /** `true` when the host's published deltas differ from the local result. */
  disputed: boolean;
}

function sameDeltas(
  roster: string[],
  a: Record<string, number>,
  b: Record<string, number>,
): boolean {
  return roster.every((id) => Math.abs((a[id] ?? 0) - (b[id] ?? 0)) < 1e-9);
}

/** Builds the verified results for a match in the RESULTS phase. */
export function deriveResults(
  match: MatchState,
  reveals: Record<string, RevealPayload>,
  verified: Record<string, boolean>,
): ResultsView | null {
  if (match.phase !== 'RESULTS' || match.game === null) {
    return null;
  }

  const moves: Record<string, Move | null> = {};
  const tampered: string[] = [];
  const hostAltered: string[] = [];

  for (const id of match.roster) {
    const hostMove = match.moves?.[id] ?? null;
    const reveal = reveals[id];
    const hasFreshReveal = reveal !== undefined && reveal.round === match.round;

    if (match.forfeited.includes(id)) {
      moves[id] = null;
    } else if (hasFreshReveal && verified[id] === true) {
      moves[id] = reveal.move;
      if (hostMove !== reveal.move) {
        hostAltered.push(id);
      }
    } else if (hasFreshReveal && verified[id] === false) {
      moves[id] = null;
      tampered.push(id);
    } else {
      // The player left after revealing. Fall back to the host snapshot.
      moves[id] = hostMove;
    }
  }

  const outcome = resolveGame(match.game, {
    roster: match.roster,
    moves,
    pairs: match.pairs,
    pirates: match.pirates,
    defusedBy: match.defusedBy,
    live: match.live,
  });

  const disputed =
    match.deltas === null || !sameDeltas(match.roster, outcome.deltas, match.deltas);

  return { outcome, moves, tampered, hostAltered, disputed };
}

/** Cumulative scores: totals before the game plus this game's deltas. */
export function cumulativeScores(
  match: MatchState,
  results: ResultsView | null,
): Record<string, number> {
  const scores = { ...match.scoresBefore };
  if (results !== null) {
    for (const [id, delta] of Object.entries(results.outcome.deltas)) {
      scores[id] = (scores[id] ?? 0) + delta;
    }
  }
  return scores;
}

/** Cumulative ledger including the finished game. */
export function cumulativeLedger(
  match: MatchState,
  results: ResultsView | null,
): Ledger {
  const ledger: Ledger = {};
  for (const [id, entry] of Object.entries(match.ledgerBefore)) {
    ledger[id] = { ...entry };
  }
  if (results !== null) {
    for (const [id, inc] of Object.entries(results.outcome.stats)) {
      const entry = ledger[id] ?? { steals: 0, casualties: 0, volunteers: 0 };
      entry.steals += inc.steals ?? 0;
      entry.casualties += inc.casualties ?? 0;
      entry.volunteers += inc.volunteers ?? 0;
      ledger[id] = entry;
    }
  }
  return ledger;
}
