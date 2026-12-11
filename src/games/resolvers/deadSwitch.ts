import type { Outcome, ResolveInput } from '@/types/game';

export const SWITCH_COST = 4;
export const BLOW_MIN_MS = 6_000;
export const BLOW_MAX_MS = 30_000;
export const SWITCH_RAMP_MS = 20_000;

export function rollBlowMs(random: () => number): number {
  const span = BLOW_MAX_MS - BLOW_MIN_MS;
  return BLOW_MIN_MS + Math.floor(random() * (span + 1));
}

/** 1 at the first moment of a hold, 10 after twenty seconds of clinging. */
export function switchMultiplier(heldMs: number): number {
  const t = Math.min(Math.max(heldMs, 0), SWITCH_RAMP_MS) / SWITCH_RAMP_MS;
  return 1 + 9 * t;
}

/**
 * Points a release is worth. Integral of the climbing multiplier, scaled so
 * ten seconds of greed is worth about 15, in the same neighborhood as the
 * other games.
 */
export function switchPoints(heldMs: number): number {
  const seconds = Math.min(Math.max(heldMs, 0), SWITCH_RAMP_MS) / 1000;
  const rampSeconds = SWITCH_RAMP_MS / 1000;
  const raw = seconds + (9 * seconds * seconds) / (2 * rampSeconds);
  return Math.round(raw * 0.45);
}

/** Heat for the shared core. The pop itself stays on the host. */
export function switchHeat(elapsedMs: number): number {
  if (elapsedMs <= 0) {
    return 0;
  }
  if (elapsedMs < BLOW_MIN_MS) {
    return (elapsedMs / BLOW_MIN_MS) * 0.3;
  }
  const span = BLOW_MAX_MS - BLOW_MIN_MS;
  return Math.min(1, 0.3 + ((elapsedMs - BLOW_MIN_MS) / span) * 0.7);
}

/** Still holding when it blows: the round pays 0. A release keeps what it banked. */
export function resolveDeadSwitch(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};
  const live = input.live?.kind === 'switch' ? input.live : null;
  let clung = 0;

  for (const id of input.roster) {
    const grip = live?.grips[id];
    if (grip === undefined) {
      deltas[id] = 0;
      notes[id] = 'You never touched the core.';
    } else if (grip.holding) {
      deltas[id] = 0;
      notes[id] = 'You were still holding. The round pays you nothing.';
      stats[id] = { casualties: 1, longestHoldMs: grip.peakMs };
      clung += 1;
    } else {
      deltas[id] = grip.banked;
      notes[id] = grip.banked > 0 ? 'You let go in time.' : 'You let go before it was worth anything.';
      if (grip.peakMs > 0) {
        stats[id] = { longestHoldMs: grip.peakMs };
      }
    }
  }

  const headline =
    live === null
      ? 'The core never spun up.'
      : clung === 0
        ? 'Everyone let go. The blast hit an empty room.'
        : clung === 1
          ? 'One person was still clinging when it blew.'
          : `${clung} people were still clinging when it blew.`;

  return { deltas, headline, notes, stats };
}
