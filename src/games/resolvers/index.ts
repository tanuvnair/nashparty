import type {
  GameId,
  GameMeta,
  MatchState,
  Outcome,
  ResolveInput,
} from '@/types/game';

import { resolveDinersDilemma } from './dinersDilemma';
import { resolveGuessTwoThirds } from './guessTwoThirds';
import { resolvePiratesGold } from './piratesGold';
import { resolveRedBlue } from './redBlue';
import { resolveSplitOrSteal } from './splitOrSteal';
import { resolveVolunteersDilemma } from './volunteersDilemma';

export const GAME_META: Record<GameId, GameMeta> = {
  'red-blue': {
    id: 'red-blue',
    title: 'Red or Blue',
    principle: 'Assurance game (Stag Hunt)',
    blurb:
      'Red always survives for 10. Blue pays 25, but only if at least half the room picks Blue. Otherwise Blue perishes.',
    mode: 'commit',
    minPlayers: 2,
  },
  'guess-two-thirds': {
    id: 'guess-two-thirds',
    title: 'Two Thirds of the Average',
    principle: 'Level-k reasoning',
    blurb:
      'Pick a whole number from 0 to 100. The closest guess to two thirds of the average wins 30.',
    mode: 'commit',
    minPlayers: 2,
  },
  'pirates-gold': {
    id: 'pirates-gold',
    title: "The Pirate's Gold",
    principle: 'Backward induction',
    blurb:
      'Ranked pirates split 100 coins. The captain proposes, everyone votes. Reject it and the proposer walks the plank.',
    mode: 'pirates',
    minPlayers: 2,
  },
  'split-or-steal': {
    id: 'split-or-steal',
    title: 'Split or Steal',
    principle: "Prisoner's dilemma",
    blurb:
      'Paired head to head over a 40 point pot. Both split for 20 each. One steals for 40. Both steal for nothing.',
    mode: 'commit',
    minPlayers: 2,
  },
  'diners-dilemma': {
    id: 'diners-dilemma',
    title: "The Diner's Dilemma",
    principle: 'Tragedy of the commons',
    blurb:
      'The bill is split equally. Salad is 15 enjoyment for $4. Steak is 35 for $28. Score is enjoyment minus your share.',
    mode: 'commit',
    minPlayers: 2,
  },
  'volunteers-dilemma': {
    id: 'volunteers-dilemma',
    title: "The Volunteer's Dilemma",
    principle: 'Bystander effect',
    blurb:
      'A bomb ticks for 15 seconds. The first to defuse scores 0 and everyone else gets 20. If nobody moves, all lose 15.',
    mode: 'timer',
    minPlayers: 2,
  },
};

/** The players who still act in the current cycle of the game. */
export function activeParticipants(match: MatchState): string[] {
  if (match.game === 'pirates-gold' && match.pirates !== null) {
    return match.pirates.alive;
  }
  return match.roster;
}

export function resolveGame(game: GameId, input: ResolveInput): Outcome {
  switch (game) {
    case 'red-blue':
      return resolveRedBlue(input);
    case 'guess-two-thirds':
      return resolveGuessTwoThirds(input);
    case 'pirates-gold':
      return resolvePiratesGold(input);
    case 'split-or-steal':
      return resolveSplitOrSteal(input);
    case 'diners-dilemma':
      return resolveDinersDilemma(input);
    case 'volunteers-dilemma':
      return resolveVolunteersDilemma(input);
  }
}
