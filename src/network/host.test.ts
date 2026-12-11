import { describe, expect, it } from 'vitest';

import type { MatchState, RevealPayload } from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

import { exampleWord } from '@/games/resolvers/categories';

import { BOTS } from '@/games/bots';
import { GAME_IDS, type GameId } from '@/types/game';

import {
  COMMIT_MS,
  DRUM_MS,
  DRUM_REDUCED_MS,
  FINALE_INDEX,
  RESULTS_BEAT_MS,
  REVEAL_MS,
  planAddBots,
  planRemoveBots,
  planBegin,
  planGrip,
  planJab,
  planPass,
  planReady,
  planReturnToLobby,
  planSetReadyPercent,
  planStartGame,
  planStartGauntlet,
  planSyncBots,
  planTick,
  humansHaveLocked,
  readyNeeded,
  shuffle,
  type HostView,
  type StartedGame,
} from './host';

const PLAYERS = ['a', 'b', 'c'];
const fixed = () => 0.42;

const LOBBY: MatchState = { ...EMPTY_MATCH, hostUserId: 'a' };

function view(match: MatchState, extra: Partial<HostView> = {}): HostView {
  return {
    match,
    presentIds: PLAYERS,
    commits: {},
    reveals: {},
    verified: {},
    now: 1_000,
    secret: null,
    ...extra,
  };
}

/** Opens a game on the ready screen and begins it straight away. */
function begun(game: Parameters<typeof planStartGame>[1], random = fixed): StartedGame {
  const open = planStartGame(LOBBY, game, PLAYERS, 1_000);
  if (open === null) {
    throw new Error('expected the game to open');
  }
  const next = planBegin(open, PLAYERS, 1_000, random);
  if (next === null) {
    throw new Error('expected the game to begin');
  }
  return next;
}

function started(game: Parameters<typeof planStartGame>[1]): MatchState {
  return begun(game).match;
}

describe('ready check', () => {
  it('needs at least two players to open a game', () => {
    expect(planStartGame(LOBBY, 'red-blue', ['a'], 0)).toBeNull();
  });

  it('opens on the ready screen with the host already ready and no clock running', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000);
    expect(open?.phase).toBe('READY');
    expect(open?.game).toBe('red-blue');
    expect(open?.ready).toEqual(['a']);
    expect(open?.endsAt).toBeNull();
    expect(open?.round).toBe(0);
  });

  it('rounds the number of ready players up, never below two, never above the room', () => {
    expect(readyNeeded(100, 4)).toBe(4);
    expect(readyNeeded(50, 4)).toBe(2);
    expect(readyNeeded(70, 10)).toBe(7);
    expect(readyNeeded(75, 3)).toBe(3);
    expect(readyNeeded(10, 6)).toBe(2);
    expect(readyNeeded(100, 1)).toBe(1);
  });

  it('keeps waiting until everyone is ready at the default 100 percent', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    expect(planTick(view(open))).toBeNull();
    const partial = planReady(view(open), 'b', true) as MatchState;
    expect(planTick(view(partial))).toBeNull();
  });

  it('begins once everyone is ready, and starts the clock only then', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    const one = planReady(view(open), 'b', true) as MatchState;
    const all = planReady(view(one), 'c', true) as MatchState;
    const next = planTick(view(all, { now: 9_000 }))?.match;
    expect(next?.phase).toBe('COMMIT');
    expect(next?.round).toBe(1);
    expect(next?.endsAt).toBe(9_000 + COMMIT_MS);
    expect(next?.ready).toEqual([]);
  });

  it('lets a player take their ready back', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    const ready = planReady(view(open), 'b', true) as MatchState;
    const undone = planReady(view(ready), 'b', false);
    expect(undone?.ready).toEqual(['a']);
    expect(planReady(view(open), 'b', false)).toBeNull();
  });

  it('ignores ready messages from strangers or outside the ready screen', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    expect(planReady(view(open), 'zed', true)).toBeNull();
    expect(planReady(view(started('red-blue')), 'b', true)).toBeNull();
  });

  it('begins at a lower percentage the host chose', () => {
    const half = planSetReadyPercent(LOBBY, 60, 1_000) as MatchState;
    expect(half.readyPercent).toBe(60);
    const open = planStartGame(half, 'red-blue', ['a', 'b', 'c', 'd', 'e'], 1_000) as MatchState;
    const two = planReady(view(open, { presentIds: ['a', 'b', 'c', 'd', 'e'] }), 'b', true) as MatchState;
    expect(planTick(view(two, { presentIds: ['a', 'b', 'c', 'd', 'e'] }))).toBeNull();
    const three = planReady(view(two, { presentIds: ['a', 'b', 'c', 'd', 'e'] }), 'c', true) as MatchState;
    expect(planTick(view(three, { presentIds: ['a', 'b', 'c', 'd', 'e'] }))?.match.phase).toBe('COMMIT');
  });

  it('does not wait for players who left', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    const ready = planReady(view(open), 'b', true) as MatchState;
    const next = planTick(view(ready, { presentIds: ['a', 'b'] }));
    expect(next?.match.phase).toBe('COMMIT');
    expect([...(next?.match.roster ?? [])].sort()).toEqual(['a', 'b']);
  });

  it('lets the host start now', () => {
    const open = planStartGame(LOBBY, 'red-blue', PLAYERS, 1_000) as MatchState;
    expect(planBegin(open, PLAYERS, 2_000)?.match.phase).toBe('COMMIT');
    expect(planBegin(LOBBY, PLAYERS, 2_000)).toBeNull();
  });

  it('only changes the percentage in the lobby and keeps it between games', () => {
    expect(planSetReadyPercent(LOBBY, 100, 0)).toBeNull();
    const half = planSetReadyPercent(LOBBY, 50, 0) as MatchState;
    expect(planSetReadyPercent(half, 90, 0)?.readyPercent).toBe(90);
    expect(planSetReadyPercent({ ...half, phase: 'READY' }, 90, 0)).toBeNull();
    expect(planSetReadyPercent(LOBBY, 3, 0)?.readyPercent).toBe(10);
    const open = planStartGame(half, 'red-blue', PLAYERS, 1_000) as MatchState;
    expect(planReturnToLobby(open, 2_000).readyPercent).toBe(50);
  });
});

describe('host planner', () => {
  it('shuffles without losing players', () => {
    expect([...shuffle(PLAYERS)].sort()).toEqual(PLAYERS);
  });

  it('opens COMMIT with a deadline and a new round', () => {
    const match = started('red-blue');
    expect(match.phase).toBe('COMMIT');
    expect(match.round).toBe(1);
    expect(match.endsAt).toBe(1_000 + COMMIT_MS);
    expect([...match.roster].sort()).toEqual(PLAYERS);
  });

  it('waits in COMMIT until everyone present has locked in', () => {
    const match = started('red-blue');
    const partial = view(match, { commits: { a: { round: 1, hash: 'x' } } });
    expect(planTick(partial)).toBeNull();
  });

  it('moves COMMIT to REVEAL once every hash is in', () => {
    const match = started('red-blue');
    const commits = Object.fromEntries(PLAYERS.map((id) => [id, { round: 1, hash: id }]));
    const next = planTick(view(match, { commits }))?.match;
    expect(next?.phase).toBe('REVEAL');
    expect(next?.forfeited).toEqual([]);
    expect(next?.endsAt).toBe(1_000 + REVEAL_MS);
  });

  it('forfeits players who never locked in once the deadline passes', () => {
    const match = started('red-blue');
    const commits = { a: { round: 1, hash: 'a' }, b: { round: 1, hash: 'b' } };
    const next = planTick(view(match, { commits, now: match.endsAt ?? 0 }))?.match;
    expect(next?.phase).toBe('REVEAL');
    expect(next?.forfeited).toEqual(['c']);
  });

  it('finishes with RESULTS once reveals verify and resolves them', () => {
    const base = started('red-blue');
    const match: MatchState = { ...base, phase: 'REVEAL', endsAt: 20_000 };
    const reveals: Record<string, RevealPayload> = {
      a: { round: 1, move: 'RED', salt: 's' },
      b: { round: 1, move: 'RED', salt: 's' },
      c: { round: 1, move: 'BLUE', salt: 's' },
    };
    const verified = { a: true, b: true, c: true };
    const next = planTick(view(match, { reveals, verified }))?.match;
    expect(next?.phase).toBe('DRUM');
    expect(next?.deltas).toEqual({ a: 10, b: 10, c: 0 });
    const shown = planTick(view(next ?? match, { now: next?.endsAt ?? 0 }))?.match;
    expect(shown?.phase).toBe('RESULTS');
    expect(shown?.deltas).toEqual({ a: 10, b: 10, c: 0 });
  });

  it('treats a failed hash check as a forfeit', () => {
    const base = started('red-blue');
    const match: MatchState = { ...base, phase: 'REVEAL', endsAt: 20_000 };
    const reveals: Record<string, RevealPayload> = {
      a: { round: 1, move: 'RED', salt: 's' },
      b: { round: 1, move: 'RED', salt: 's' },
      c: { round: 1, move: 'BLUE', salt: 's' },
    };
    const next = planTick(view(match, { reveals, verified: { a: true, b: true, c: false } }))?.match;
    expect(next?.moves?.['c']).toBeNull();
    expect(next?.deltas?.['c']).toBe(0);
  });

  it('folds results into cumulative scores when returning to the lobby', () => {
    const base = started('red-blue');
    const match: MatchState = { ...base, phase: 'REVEAL', endsAt: 20_000 };
    const reveals: Record<string, RevealPayload> = {
      a: { round: 1, move: 'RED', salt: 's' },
      b: { round: 1, move: 'RED', salt: 's' },
      c: { round: 1, move: 'BLUE', salt: 's' },
    };
    const done = planTick(
      view(match, { reveals, verified: { a: true, b: true, c: true } }),
    )?.match as MatchState;
    const lobby = planReturnToLobby({ ...done, hostUserId: 'host-1' }, 2_000);
    expect(lobby.phase).toBe('LOBBY');
    expect(lobby.hostUserId).toBe('host-1');
    expect(lobby.scoresBefore).toEqual({ a: 10, b: 10, c: 0 });
    expect(lobby.ledgerBefore['c']?.casualties).toBe(1);
  });

  it('hides the bomb fuse and pays a clean pass', () => {
    const started = begun('pass-the-bomb');
    if (started.match.live?.kind !== 'bomb' || started.secret === null) {
      throw new Error('expected a bomb');
    }
    expect(started.match.phase).toBe('TIMER');
    expect(started.match.endsAt).toBeNull();
    expect(started.secret.fuseEndsAt).toBeGreaterThan(1_000 + 8_000);
    const holder = started.match.live.holder;
    const word = exampleWord(started.match.live.category);
    const passed = planPass(
      view(started.match, { secret: started.secret, random: fixed, now: 2_000 }),
      holder,
      started.match.round,
      word ?? '',
    );
    if (passed?.match.live?.kind !== 'bomb') {
      throw new Error('expected the bomb to move');
    }
    expect(passed.match.live.holder).not.toBe(holder);
    expect(passed.match.live.banked[holder]).toBe(6);
    expect(passed.secret?.fuseEndsAt).toBeGreaterThan(2_000);
  });

  it('explodes the bomb when the hidden fuse is spent', () => {
    const started = begun('pass-the-bomb');
    if (started.secret === null) {
      throw new Error('expected a bomb');
    }
    const boom = planTick(
      view(started.match, { secret: started.secret, now: started.secret.fuseEndsAt ?? 0 }),
    );
    expect(boom?.match.phase).toBe('DRUM');
    const holder = started.match.live?.kind === 'bomb' ? started.match.live.holder : '';
    expect(boom?.match.deltas?.[holder]).toBe(-18);
    const shown = planTick(view(boom?.match ?? started.match, { now: boom?.match.endsAt ?? 0 }));
    expect(shown?.match.phase).toBe('RESULTS');
  });

  it('banks a release and wipes whoever is still holding', () => {
    const started = begun('dead-switch');
    if (started.secret === null || started.match.live?.kind !== 'switch') {
      throw new Error('expected a switch');
    }
    const held = planGrip(
      view(started.match, { secret: started.secret, now: 1_000 }),
      'a',
      started.match.round,
      true,
    );
    if (held === null) {
      throw new Error('expected a grip');
    }
    const released = planGrip(
      view(held, { secret: started.secret, now: 11_000 }),
      'a',
      started.match.round,
      false,
    );
    if (released?.live?.kind !== 'switch') {
      throw new Error('expected a release');
    }
    expect(released.live.grips['a']?.banked).toBe(15);
    const jab = planJab(
      view(released, { secret: started.secret, now: 11_100 }),
      'a',
      started.match.round,
      'b',
      'flash',
    );
    if (jab?.live?.kind !== 'switch') {
      throw new Error('expected a jab');
    }
    expect(jab.live.grips['a']?.banked).toBe(11);
    const boom = planTick(
      view(jab ?? held, { secret: started.secret, now: started.secret.blowAt ?? 0 }),
    );
    expect(boom?.match.phase).toBe('DRUM');
    expect(released.live.grips['a']?.peakMs).toBe(10_000);
    expect(boom?.match.deltas?.['a']).toBe(11);
    expect(boom?.match.deltas?.['b']).toBe(0);
  });

  it('waits out an overclock burst, then trips the player who crosses', () => {
    const started = begun('overclock', () => 0);
    if (started.secret === null) {
      throw new Error('expected a reactor');
    }
    expect(started.secret.capacity).toBe(65);
    expect(started.match.endsAt).toBe(5_000);
    const early = planTick(
      view(started.match, {
        secret: started.secret,
        now: 2_000,
        commits: { a: { round: 1, hash: 'a' }, b: { round: 1, hash: 'b' }, c: { round: 1, hash: 'c' } },
      }),
    );
    expect(early).toBeNull();
    const reveal = planTick(
      view(started.match, {
        secret: started.secret,
        now: 5_000,
        commits: {
          a: { round: 1, hash: 'a' },
          b: { round: 1, hash: 'b' },
          c: { round: 1, hash: 'c' },
        },
      }),
    );
    expect(reveal?.match.phase).toBe('REVEAL');
    const settled = planTick(
      view(reveal?.match ?? started.match, {
        secret: { ...started.secret, capacity: 25 },
        now: 5_100,
        reveals: {
          a: { round: 1, move: 10, salt: 's' },
          b: { round: 1, move: 10, salt: 's' },
          c: { round: 1, move: 10, salt: 's' },
        },
        verified: { a: true, b: true, c: true },
      }),
    );
    expect(settled?.match.phase).toBe('DRUM');
    expect(settled?.match.deltas).toEqual({ b: 10, c: 10, a: 0 });
    expect(settled?.match.live?.kind === 'reactor' ? settled.match.live.busted : null).toBe('a');
  });
});

describe('bots', () => {
  const withBots = () => planAddBots(LOBBY, 1_000) as MatchState;
  const seats = () => ['a', ...BOTS.map((bot) => bot.id)];

  it('lets a solo host open a game once the three bots are seated and ready', () => {
    expect(planStartGame(LOBBY, 'red-blue', ['a'], 0)).toBeNull();
    const open = planStartGame(withBots(), 'red-blue', seats(), 1_000);
    expect(open?.phase).toBe('READY');
    expect(open?.ready.slice().sort()).toEqual(BOTS.map((bot) => bot.id).sort());
    expect(planTick(view(open as MatchState, { presentIds: seats(), now: 1_100 }))).toBeNull();
    const armed = planReady(view(open as MatchState, { presentIds: seats(), now: 1_050 }), 'a', true);
    const begun = planTick(view(armed as MatchState, { presentIds: seats(), now: 1_100 }))?.match;
    expect(begun?.phase).toBe('COMMIT');
    expect(begun?.roster).toEqual(expect.arrayContaining(seats()));
  });

  it('keeps the rules up when bots already fill a lower ready percent', () => {
    const quiet = { ...withBots(), readyPercent: 50 };
    const open = planStartGame(quiet, 'red-blue', seats(), 1_000) as MatchState;
    expect(planTick(view(open, { presentIds: seats(), now: 1_100 }))).toBeNull();
  });

  it('lets the host send the bots home from the lobby', () => {
    const lobby = withBots();
    expect(planRemoveBots(LOBBY, 2_000)).toBeNull();
    expect(planRemoveBots(lobby, 2_000)?.bots).toEqual([]);
    const playing = planStartGame(lobby, 'red-blue', seats(), 1_000) as MatchState;
    expect(planRemoveBots({ ...playing, phase: 'COMMIT' }, 2_000)).toBeNull();
  });

  it('drops bots in the lobby when a second human arrives, and keeps them mid-round', () => {
    const lobby = withBots();
    expect(planSyncBots(lobby, ['a'], 2_000)).toBeNull();
    expect(planSyncBots(lobby, ['a', 'friend'], 2_000)?.bots).toEqual([]);
    const playing = planStartGame(lobby, 'red-blue', seats(), 1_000) as MatchState;
    expect(planSyncBots({ ...playing, phase: 'COMMIT' }, ['a', 'friend'], 2_000)).toBeNull();
  });

  it('types a draft that is not stored on the match, then passes', () => {
    const lobby = withBots();
    const ids = seats();
    const open = planStartGame(lobby, 'pass-the-bomb', ids, 1_000) as MatchState;
    const armed = planReady(view(open, { presentIds: ids, now: 1_050 }), 'a', true) as MatchState;
    const started = planTick(view(armed, { presentIds: ids, now: 1_100, random: fixed }));
    const match = started?.match;
    if (match?.live?.kind !== 'bomb' || started?.secret === null || started === null) {
      throw new Error('expected a bomb');
    }
    if (match.live.kind !== 'bomb') {
      throw new Error('expected a bomb');
    }
    match.live.holder = 'bot-coward';
    const early = planTick(view(match, { presentIds: ids, secret: started.secret, now: match.live.heldAt + 100 }));
    expect(early?.match).toBe(match);
    expect(early?.draft?.text.length).toBeGreaterThan(0);
    expect(Object.hasOwn(early?.match ?? {}, 'draft')).toBe(false);
    const later = planTick(
      view(match, { presentIds: ids, secret: started.secret, now: match.live.heldAt + 3_000, random: fixed }),
    );
    expect(later?.match).not.toBe(match);
    expect(later?.draft).toBeUndefined();
  });
});

describe('gauntlet', () => {
  it('shuffles each game in once and opens the first', () => {
    const open = planStartGauntlet(LOBBY, PLAYERS, 1_000, fixed);
    const queue = open?.gauntlet?.queue ?? [];
    expect(queue).toHaveLength(5);
    expect([...queue].sort()).toEqual([...GAME_IDS].sort());
    expect(open?.game).toBe(queue[0]);
    expect(open?.gauntlet?.index).toBe(0);
    expect(open?.phase).toBe('READY');
  });

  it('advances after the results beat and doubles the finale', () => {
    const queue = [...GAME_IDS] as GameId[];
    const base = started('red-blue');
    const drum: MatchState = {
      ...base,
      phase: 'DRUM',
      endsAt: 2_000,
      stamp: 1_000,
      moves: { a: 'RED', b: 'RED', c: 'BLUE' },
      deltas: { a: 10, b: 10, c: 0 },
      gauntlet: { index: 0, queue },
    };
    const results = planTick(view(drum, { now: 2_000 }))?.match as MatchState;
    expect(results.phase).toBe('RESULTS');
    expect(planTick(view(results, { now: results.stamp + RESULTS_BEAT_MS - 1 }))).toBeNull();
    const next = planTick(view(results, { now: results.stamp + RESULTS_BEAT_MS }))?.match;
    expect(next?.gauntlet?.index).toBe(1);
    expect(next?.game).toBe(queue[1]);
    expect(next?.phase).toBe('READY');
    expect(next?.scoresBefore).toEqual({ a: 10, b: 10, c: 0 });

    const finale: MatchState = {
      ...base,
      phase: 'REVEAL',
      endsAt: 20_000,
      gauntlet: { index: FINALE_INDEX, queue },
    };
    const reveals: Record<string, RevealPayload> = {
      a: { round: 1, move: 'RED', salt: 's' },
      b: { round: 1, move: 'RED', salt: 's' },
      c: { round: 1, move: 'BLUE', salt: 's' },
    };
    const scaled = planTick(view(finale, { reveals, verified: { a: true, b: true, c: true } }))?.match;
    expect(scaled?.deltas).toEqual({ a: 20, b: 20, c: 0 });
    const held = planTick(view({ ...finale, phase: 'RESULTS', stamp: 5_000, gauntlet: { index: FINALE_INDEX, queue } }, { now: 9_000 }));
    expect(held).toBeNull();
  });

  it('shortens the drumroll when motion is reduced', () => {
    const base = started('red-blue');
    const match: MatchState = { ...base, phase: 'REVEAL', endsAt: 20_000 };
    const reveals: Record<string, RevealPayload> = {
      a: { round: 1, move: 'RED', salt: 's' },
      b: { round: 1, move: 'RED', salt: 's' },
      c: { round: 1, move: 'BLUE', salt: 's' },
    };
    const next = planTick(view(match, { reveals, verified: { a: true, b: true, c: true }, reduced: true, now: 3_000 }));
    expect(next?.match.phase).toBe('DRUM');
    expect(next?.match.endsAt).toBe(3_000 + DRUM_REDUCED_MS);
    expect(DRUM_MS).toBe(1_500);
  });
});

describe('humansHaveLocked', () => {
  it('does not wait on bot seats', () => {
    expect(humansHaveLocked(
      ['ada', 'bot-chaos', 'bot-coward', 'bot-greedy'],
      [],
      ['bot-chaos', 'bot-coward', 'bot-greedy'],
      { ada: { round: 1 } },
      1,
    )).toBe(true);
  });

  it('still waits for another person', () => {
    expect(humansHaveLocked(
      ['ada', 'bea', 'bot-chaos'],
      [],
      ['bot-chaos'],
      { ada: { round: 1 } },
      1,
    )).toBe(false);
  });
});

describe('overclock shove order', () => {
  it('publishes an order before bids and shuffles a new one after a quiet burst', () => {
    const started = begun('overclock', () => 0);
    if (started.secret === null || started.match.live?.kind !== 'reactor') {
      throw new Error('expected a reactor');
    }
    const first = started.match.live.order;
    expect(first).toEqual(started.match.roster);
    expect(first).toEqual(['b', 'c', 'a']);
    const reveal = planTick(view(started.match, {
      secret: started.secret,
      now: started.match.endsAt ?? 0,
      random: () => 0,
    }));
    const settled = planTick(
      view(reveal?.match ?? started.match, {
        secret: started.secret,
        now: reveal?.match.endsAt ?? 0,
        random: () => 0,
      }),
    );
    if (settled?.match.live?.kind !== 'reactor') {
      throw new Error('expected another burst');
    }
    expect(settled.match.phase).toBe('COMMIT');
    // random () => 0 swaps toward the front, so the next line is not the opening one.
    expect(settled.match.live.order).toEqual(['c', 'a', 'b']);
  });
});
