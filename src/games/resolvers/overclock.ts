import type { Move, Outcome, ReactorDump, ResolveInput } from '@/types/game';

export const REACTOR_MIN = 65;
export const REACTOR_MAX = 95;
export const REACTOR_BURST_MS = 4_000;
export const REACTOR_REVEAL_MS = 6_000;
export const REACTOR_FORFEIT = 1;
export const REACTOR_VISUAL_MAX = 95;

export function rollCap(random: () => number): number {
  return REACTOR_MIN + Math.floor(random() * (REACTOR_MAX - REACTOR_MIN + 1));
}

export function reactorChunk(move: Move | null): number {
  return move === 1 || move === 5 || move === 10 ? move : REACTOR_FORFEIT;
}

export interface ReactorReplay {
  charge: number;
  banked: Record<string, number>;
  busted: string | null;
}

/** Applies dumps in order. The add that crosses `cap` busts that player and stops the burst. */
export function replayReactor(dumps: readonly ReactorDump[], cap: number): ReactorReplay {
  let charge = 0;
  const banked: Record<string, number> = {};
  let busted: string | null = null;

  for (const dump of dumps) {
    if (busted !== null) {
      break;
    }
    for (const id of dump.order) {
      const add = dump.adds[id] ?? 0;
      if (charge + add > cap) {
        busted = id;
        break;
      }
      charge += add;
      banked[id] = (banked[id] ?? 0) + add;
    }
  }

  return { charge, banked, busted };
}

export function resolveOverclock(input: ResolveInput): Outcome {
  const deltas: Outcome['deltas'] = {};
  const notes: Outcome['notes'] = {};
  const stats: Outcome['stats'] = {};
  const live = input.live?.kind === 'reactor' ? input.live : null;
  const replay =
    live?.cap === null || live === null
      ? { charge: live?.charge ?? 0, banked: live?.banked ?? {}, busted: null }
      : replayReactor(live.dumps, live.cap);

  for (const id of input.roster) {
    if (replay.busted === null) {
      const banked = replay.banked[id] ?? 0;
      deltas[id] = banked;
      notes[id] = banked > 0 ? 'The core held. You keep what you stuffed in.' : 'You never fed it.';
    } else if (id === replay.busted) {
      deltas[id] = 0;
      notes[id] = 'You pushed it over. Everything you farmed this round is gone.';
      stats[id] = { casualties: 1 };
    } else {
      const banked = replay.banked[id] ?? 0;
      deltas[id] = banked;
      notes[id] = banked > 0 ? 'You keep what you farmed.' : 'You never got a shove in.';
    }
  }

  const cap = live?.cap;
  const headline =
    replay.busted === null
      ? 'The core held.'
      : cap === null || cap === undefined
        ? 'Somebody tripped the core.'
        : `The core tripped at ${replay.charge}. The hidden max was ${cap}.`;

  return { deltas, headline, notes, stats };
}
