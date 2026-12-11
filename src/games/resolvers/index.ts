import type {
  GameId,
  GameMeta,
  MatchState,
  Outcome,
  ResolveInput,
} from '@/types/game';

import { resolveDeadSwitch } from './deadSwitch';
import { resolveGuessTwoThirds } from './guessTwoThirds';
import { resolveOverclock } from './overclock';
import { resolvePassTheBomb } from './passTheBomb';
import { resolveRedBlue } from './redBlue';

export const GAME_META: Record<GameId, GameMeta> = {
  'pass-the-bomb': {
    id: 'pass-the-bomb',
    title: 'Pass the Bomb',
    blurb: 'A bomb with a hidden fuse gets passed around. Type a word that fits the topic to pass it on.',
    hook: 'Type a word or blow',
    tag: 'PANIC',
    steps: [
      'A topic appears, like "Things that are sticky". Whoever is holding the bomb must type a word that fits the topic.',
      'A good word passes the bomb to a random player and earns you 6 points. A word that does not fit, or was already used, stays with you.',
      'The fuse is hidden. When the bomb goes off, whoever is holding it loses 18 points. Everyone else keeps theirs.',
    ],
    mode: 'bomb',
    minPlayers: 2,
  },
  'dead-switch': {
    id: 'dead-switch',
    title: "Dead Man's Switch",
    blurb: 'Hold the button to earn points. Let go before a hidden timer ends, or you lose them all.',
    hook: 'Hold on, then let go',
    tag: 'GREED',
    steps: [
      'Press and hold the big button. The longer you keep holding, the faster your points grow.',
      'Let go to bank your points. You can grab it again as many times as you like.',
      'A hidden timer ends the round. If you are still holding when it ends, you get 0 for the round.',
    ],
    mode: 'switch',
    minPlayers: 2,
  },
  overclock: {
    id: 'overclock',
    title: 'Overclock',
    blurb: 'Everyone adds 1, 5, or 10 to a shared meter. Push it past a hidden limit and you get nothing.',
    hook: 'Feed the meter, risk it',
    tag: 'GREED',
    steps: [
      'There is a shared meter with a secret limit somewhere between 65 and 95. Nobody can see the limit.',
      'Every few seconds, everyone picks how much to add: 1, 5, or 10. Whatever you add counts as your points. If you pick nothing, you add 1.',
      'Bids land in the shown order. The first one that would pass the secret max scores 0.',
    ],
    mode: 'reactor',
    minPlayers: 2,
  },
  'red-blue': {
    id: 'red-blue',
    title: 'Red or Blue',
    blurb: 'Red is a safe 10 points. Blue is 25 points, but only if at least half of the players pick Blue.',
    hook: 'Safe points or a bluff',
    tag: 'BLUFF',
    steps: [
      'Everyone secretly picks Red or Blue and locks it in. Nobody sees the picks until all are locked.',
      'Red is safe. Everyone who picked Red gets 10 points.',
      'Blue gets 25 points, but only if at least half of all players picked Blue. If fewer did, Blue players get 0.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
  'guess-two-thirds': {
    id: 'guess-two-thirds',
    title: 'Two-Thirds',
    blurb: 'Pick a number from 0 to 100. Whoever is closest to two thirds of the average wins 30 points.',
    hook: 'Outguess the whole room',
    tag: 'BLUFF',
    steps: [
      'Everyone secretly picks a whole number from 0 to 100.',
      'We work out the average of all the numbers, then multiply it by 2/3. That is the target.',
      'Whoever is closest to the target wins 30 points. Example: 10, 20, and 60 average 30, so the target is 20, and the player who picked 20 wins.',
    ],
    mode: 'commit',
    minPlayers: 2,
  },
};

/** The players who still act in the current cycle of the game. */
export function activeParticipants(match: MatchState): string[] {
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
  }
}
