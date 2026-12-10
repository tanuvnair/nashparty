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
    blurb: 'A category lands on you with a live bomb. Say a word that fits and pass it on.',
    steps: [
      'A category is on the bomb, and the fuse is already lit. You cannot see how long is left.',
      'When it is on your screen, type one new word that fits and pass it. Each clean pass is worth 6.',
      'If it blows in your hands, you lose 18 and the passes you banked. Everyone else keeps theirs.',
    ],
    mode: 'bomb',
    minPlayers: 2,
  },
  'dead-switch': {
    id: 'dead-switch',
    title: "Dead Man's Switch",
    blurb: 'Hold a shared core to charge it. Let go to bank the points. Still holding when it blows and you get nothing.',
    steps: [
      'Hold the core. The longer you cling, the more that hold is worth, climbing up to 10 times.',
      'Let go to bank it. The pop is hidden. Still holding when it blows and this round pays you nothing.',
      'Spend 4 banked points to rattle one friend: a fake blast, a flipped screen, or a fake cash-out.',
    ],
    mode: 'switch',
    minPlayers: 2,
  },
  overclock: {
    id: 'overclock',
    title: 'Overclock',
    blurb: 'Stuff 1, 5, or 10 into a shared core. Trip the hidden ceiling and you lose what you farmed.',
    steps: [
      'The core has a secret ceiling, somewhere from 65 to 95. Nobody can see it.',
      'Every few seconds, shove in 1, 5, or 10. What you add is yours, until somebody trips it.',
      'The shove that crosses the ceiling wipes that player. Everyone else keeps what they farmed. Sitting out counts as shoving 1.',
    ],
    mode: 'reactor',
    minPlayers: 2,
  },
  'red-blue': {
    id: 'red-blue',
    title: 'Red or Blue',
    blurb: 'Red is a sure 10. Blue is 25, but only if at least half the room picks it with you.',
    steps: [
      'Pick in secret, then lock it. Nobody sees your color until the whole room has locked.',
      'Red always pays 10.',
      'Blue pays 25 only if at least half the room picks Blue too. Otherwise Blue pays nothing.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
  'guess-two-thirds': {
    id: 'guess-two-thirds',
    title: 'Two-Thirds',
    blurb: 'Everyone picks a number from 0 to 100. Closest to two thirds of the average takes 30.',
    steps: [
      'Pick a whole number from 0 to 100 and lock it before the clock runs out.',
      'We average every locked number, then take two thirds of that.',
      'Whoever lands closest takes 30. If several land equally close, each of them takes 30.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
  'pirates-gold': {
    id: 'pirates-gold',
    title: 'Pirate Gold',
    blurb: 'The captain splits 100 coins. The crew votes. Vote it down and the captain walks.',
    steps: [
      'There are 100 coins. The first player still in is captain and offers everyone a cut, including themselves.',
      'The crew votes yes or no. A missing vote counts as no. Half or more yes, and the coins are paid out.',
      'Vote it down and the captain is out. The next player offers a new split of the same 100.',
    ],
    mode: 'pirates',
    minPlayers: 2,
  },
  'split-or-steal': {
    id: 'split-or-steal',
    title: 'Split or Steal',
    blurb: 'You and one partner, one pile of 40. Share it, or try to take the lot.',
    steps: [
      'You are paired with one person and one pile of 40. If the room is odd, one player sits out.',
      'Both split and you each take 20. You steal while they split, and you take 40 while they get nothing.',
      'You both steal and the pile vanishes. Lock your choice before you can see theirs.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
  'diners-dilemma': {
    id: 'diners-dilemma',
    title: 'The Bill',
    blurb: 'Salad is cheap. Steak is glorious. Whatever gets ordered, the whole table splits the check.',
    steps: [
      'Salad pays 15 points of joy and costs 4. Steak pays 35 and costs 28.',
      'The table splits the whole check equally among everyone who ordered.',
      'Your score is the joy of your dish minus your share of the bill. Lock it before you see what they ordered.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
  'volunteers-dilemma': {
    id: 'volunteers-dilemma',
    title: 'Grab It',
    blurb: 'Somebody has to grab it. The first person gets nothing. Everyone else scores. Freeze and you all lose.',
    steps: [
      'The 15 seconds are already running.',
      'First finger on it gets nothing. Everyone else pockets 20.',
      'If nobody grabs it, you all lose 15.',
    ],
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
