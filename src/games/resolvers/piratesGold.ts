import type {
  Move,
  Outcome,
  PirateState,
  PirateVote,
  ResolveInput,
} from '@/types/game';

export const PIRATE_COINS = 100;

export interface VoteTally {
  yes: number;
  no: number;
  passed: boolean;
}

/** Absent players count as No. The vote passes with at least half Yes. */
export function tallyPirateVote(
  alive: string[],
  moves: Record<string, Move | null>,
): VoteTally {
  let yes = 0;
  let no = 0;
  for (const id of alive) {
    if (moves[id] === 'YES') {
      yes += 1;
    } else {
      no += 1;
    }
  }
  return { yes, no, passed: alive.length > 0 && yes * 2 >= alive.length };
}

/** A proposal is valid when it covers exactly the living pirates and sums to 100. */
export function validateProposal(
  alive: string[],
  split: Record<string, number>,
): boolean {
  const keys = Object.keys(split);
  if (keys.length !== alive.length || !alive.every((id) => id in split)) {
    return false;
  }
  let total = 0;
  for (const id of alive) {
    const coins = split[id];
    if (coins === undefined || !Number.isInteger(coins) || coins < 0) {
      return false;
    }
    total += coins;
  }
  return total === PIRATE_COINS;
}

/** Even split with the remainder going to the proposer. */
export function defaultProposal(alive: string[]): Record<string, number> {
  const share = Math.floor(PIRATE_COINS / alive.length);
  const remainder = PIRATE_COINS - share * alive.length;
  const split: Record<string, number> = {};
  alive.forEach((id, index) => {
    split[id] = share + (index === 0 ? remainder : 0);
  });
  return split;
}

export interface PirateAdvance {
  pirates: PirateState;
  /** `true` once a proposal passed or one pirate is left. */
  done: boolean;
}

/**
 * Applies the finished vote on the current proposal. A rejected proposer is
 * eliminated and the next rank proposes.
 */
export function advancePirates(
  pirates: PirateState,
  moves: Record<string, Move | null>,
): PirateAdvance {
  const proposer = pirates.alive[0];
  const proposal = pirates.proposal;
  if (proposer === undefined || proposal === null) {
    return { pirates, done: true };
  }

  const tally = tallyPirateVote(pirates.alive, moves);
  const vote: PirateVote = {
    proposer,
    split: proposal,
    yes: tally.yes,
    no: tally.no,
    passed: tally.passed,
  };
  const history = [...pirates.history, vote];

  if (tally.passed) {
    return { pirates: { ...pirates, history }, done: true };
  }

  const alive = pirates.alive.slice(1);
  const eliminated = [...pirates.eliminated, proposer];
  return {
    pirates: { alive, eliminated, proposal: null, history },
    done: alive.length <= 1,
  };
}

/** Final payoffs from a finished pirate game. */
export function resolvePiratesGold(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};
  const pirates = input.pirates;

  for (const id of input.roster) {
    deltas[id] = 0;
    notes[id] = 'Walked the plank and left empty handed.';
  }
  if (pirates === null) {
    return { deltas, headline: 'No pirates.', notes, stats };
  }

  const last = pirates.history.at(-1);
  let headline: string;
  if (last?.passed) {
    for (const [id, coins] of Object.entries(last.split)) {
      deltas[id] = coins;
      notes[id] = `The crew accepted the plan. You got ${coins} coins.`;
    }
    headline = `Deal struck ${last.yes} to ${last.no} after ${pirates.eliminated.length} walked the plank.`;
  } else {
    const winner = pirates.alive[0];
    if (winner !== undefined) {
      deltas[winner] = PIRATE_COINS;
      notes[winner] = 'Last pirate standing. All 100 coins.';
    }
    headline = 'Mutiny after mutiny. One pirate took everything.';
  }

  for (const id of pirates.eliminated) {
    stats[id] = { casualties: 1 };
    notes[id] = 'Voted off the ship.';
  }

  return { deltas, headline, notes, stats };
}
