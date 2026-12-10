import { describe, expect, it } from 'vitest';

import type { MatchState, RevealPayload } from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

import { exampleWord } from '@/games/resolvers/categories';

import {
  COMMIT_MS,
  REVEAL_MS,
  planDefuse,
  planGrip,
  planJab,
  planPass,
  planReturnToLobby,
  planStartGame,
  planTick,
  shuffle,
  type HostView,
} from './host';

const PLAYERS = ['a', 'b', 'c'];
const fixed = () => 0.42;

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

function started(game: Parameters<typeof planStartGame>[1]): MatchState {
  const next = planStartGame(EMPTY_MATCH, game, PLAYERS, 1_000, fixed);
  if (next === null) {
    throw new Error('expected the game to start');
  }
  return next.match;
}

describe('host planner', () => {
  it('needs at least two players', () => {
    expect(planStartGame(EMPTY_MATCH, 'red-blue', ['a'], 0)).toBeNull();
  });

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
    expect(next?.phase).toBe('RESULTS');
    expect(next?.deltas).toEqual({ a: 10, b: 10, c: 0 });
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

  it('runs the bomb and lets the first defuse win', () => {
    const match = started('volunteers-dilemma');
    expect(match.phase).toBe('TIMER');
    const first = planDefuse(view(match), 'b', match.round);
    expect(first?.phase).toBe('RESULTS');
    expect(first?.defusedBy).toBe('b');
    expect(first?.deltas?.['b']).toBe(0);
    expect(first?.deltas?.['a']).toBe(20);
    expect(planDefuse(view(first as MatchState), 'c', match.round)).toBeNull();
  });

  it('explodes when time runs out', () => {
    const match = started('volunteers-dilemma');
    const next = planTick(view(match, { now: match.endsAt ?? 0 }))?.match;
    expect(next?.phase).toBe('RESULTS');
    expect(next?.deltas).toEqual({ a: -15, b: -15, c: -15 });
  });

  it('folds results into cumulative scores when returning to the lobby', () => {
    const match = started('volunteers-dilemma');
    const done = {
      ...(planDefuse(view(match), 'b', match.round) as MatchState),
      hostUserId: 'host-1',
    };
    const lobby = planReturnToLobby(done, 2_000);
    expect(lobby.phase).toBe('LOBBY');
    expect(lobby.hostUserId).toBe('host-1');
    expect(lobby.scoresBefore).toEqual({ a: 20, b: 0, c: 20 });
    expect(lobby.ledgerBefore['b']?.volunteers).toBe(1);
  });

  it('hides the bomb fuse and pays a clean pass', () => {
    const started = planStartGame(EMPTY_MATCH, 'pass-the-bomb', PLAYERS, 1_000, fixed);
    if (started === null || started.match.live?.kind !== 'bomb' || started.secret === null) {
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
    const started = planStartGame(EMPTY_MATCH, 'pass-the-bomb', PLAYERS, 1_000, fixed);
    if (started === null || started.secret === null) {
      throw new Error('expected a bomb');
    }
    const boom = planTick(
      view(started.match, { secret: started.secret, now: started.secret.fuseEndsAt ?? 0 }),
    );
    expect(boom?.match.phase).toBe('RESULTS');
    const holder = started.match.live?.kind === 'bomb' ? started.match.live.holder : '';
    expect(boom?.match.deltas?.[holder]).toBe(-18);
  });

  it('banks a release and wipes whoever is still holding', () => {
    const started = planStartGame(EMPTY_MATCH, 'dead-switch', PLAYERS, 1_000, fixed);
    if (started === null || started.secret === null || started.match.live?.kind !== 'switch') {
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
    expect(boom?.match.phase).toBe('RESULTS');
    expect(boom?.match.deltas?.['a']).toBe(11);
    expect(boom?.match.deltas?.['b']).toBe(0);
  });

  it('waits out an overclock burst, then trips the player who crosses', () => {
    const started = planStartGame(EMPTY_MATCH, 'overclock', PLAYERS, 1_000, () => 0);
    if (started === null || started.secret === null) {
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
    expect(settled?.match.phase).toBe('RESULTS');
    expect(settled?.match.deltas).toEqual({ b: 10, c: 10, a: 0 });
  });
});
