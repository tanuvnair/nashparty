import type {
  GameId,
  GameMeta,
  MatchState,
  Outcome,
  ResolveInput,
} from '@/types/game';

import { resolveDeadSwitch } from './deadSwitch';
import { resolveDinersDilemma } from './dinersDilemma';
import { resolveGuessTwoThirds } from './guessTwoThirds';
import { resolveOverclock } from './overclock';
import { resolvePassTheBomb } from './passTheBomb';
import { resolvePiratesGold } from './piratesGold';
import { resolveRedBlue } from './redBlue';
import { resolveSplitOrSteal } from './splitOrSteal';
import { resolveVolunteersDilemma } from './volunteersDilemma';

export const GAME_META: Record<GameId, GameMeta> = {
  'pass-the-bomb': {
    id: 'pass-the-bomb',
    title: 'Pass the Bomb',
    blurb:
      'A category lands with a live bomb. Type a word and pass it on before it blows up in your hands.',
    mode: 'bomb',
    minPlayers: 2,
  },
  'dead-switch': {
    id: 'dead-switch',
    title: "Dead Man's Switch",
    blurb:
      'Hold to charge the core. The longer you cling, the bigger the payout. Let go before it blows or you lose the round.',
    mode: 'switch',
    minPlayers: 2,
  },
  overclock: {
    id: 'overclock',
    title: 'Overclock',
    blurb:
      'Stuff the shared core for points. Nobody knows the max. Whoever trips it loses everything they just farmed.',
    mode: 'reactor',
    minPlayers: 2,
  },
  'red-blue': {
    id: 'red-blue',
    title: 'Red or Blue',
    blurb:
      'Red is a safe 10. Blue pays 25, but only if at least half the room is brave enough to pick it too.',
    mode: 'commit',
    minPlayers: 2,
  },
  'guess-two-thirds': {
    id: 'guess-two-thirds',
    title: 'Two-Thirds',
    blurb: 'Pick a number from 0 to 100. Closest to two thirds of the average takes 30.',
    mode: 'commit',
    minPlayers: 2,
  },
  'pirates-gold': {
    id: 'pirates-gold',
    title: 'Pirate Gold',
    blurb: '100 coins. The captain offers a cut. Vote it down and they walk the plank.',
    mode: 'pirates',
    minPlayers: 2,
  },
  'split-or-steal': {
    id: 'split-or-steal',
    title: 'Split or Steal',
    blurb: 'You and one other person, one pile of 40. Share it, or try to take the lot.',
    mode: 'commit',
    minPlayers: 2,
  },
  'diners-dilemma': {
    id: 'diners-dilemma',
    title: 'The Bill',
    blurb: 'The table splits the check. Salad is cheap and fine. Steak is glorious and expensive.',
    mode: 'commit',
    minPlayers: 2,
  },
  'volunteers-dilemma': {
    id: 'volunteers-dilemma',
    title: 'Grab It',
    blurb: 'Somebody has to. First to tap gets nothing. Everyone else gets 20. Freeze and you all lose 15.',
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
    case 'pass-the-bomb':
      return resolvePassTheBomb(input);
    case 'dead-switch':
      return resolveDeadSwitch(input);
    case 'overclock':
      return resolveOverclock(input);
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
