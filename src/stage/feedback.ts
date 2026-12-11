/** One place for sound and haptic cues so call sites stay declarative. */

import { sfx } from './audio';

export type Cue =
  | 'select'
  | 'lock'
  | 'reveal'
  | 'betrayal'
  | 'win'
  | 'lose'
  | 'boom'
  | 'coin'
  | 'riser';

function vibrate(pattern: number | number[]): void {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

export function cue(name: Cue): void {
  switch (name) {
    case 'select':
      sfx.select();
      vibrate(10);
      break;
    case 'lock':
      sfx.click();
      vibrate([30, 20, 60]);
      break;
    case 'reveal':
      sfx.reveal();
      vibrate(40);
      break;
    case 'betrayal':
      sfx.lose();
      vibrate([30, 20, 60]);
      break;
    case 'win':
      sfx.win();
      vibrate([20, 30, 20]);
      break;
    case 'lose':
      sfx.lose();
      vibrate(80);
      break;
    case 'boom':
      sfx.boom();
      vibrate([80, 40, 160]);
      break;
    case 'coin':
      sfx.coin();
      break;
    case 'riser':
      sfx.riser();
      break;
  }
}

/** Countdown tick. Haptic pulse for each of the final three seconds. */
export function countdownTick(secondsLeft: number, urgency: number): void {
  sfx.heartbeat(urgency);
  if (secondsLeft <= 3) {
    vibrate(50);
  }
}

/** Heartbeat for a hidden fuse. The holder gets the haptic. */
export function tensionBeat(urgency: number, mine: boolean): void {
  sfx.heartbeat(urgency);
  if (mine && urgency > 0.72) {
    vibrate(24);
  }
}
