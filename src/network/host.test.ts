import { describe, expect, it } from 'vitest';

import type { MatchState, RevealPayload } from '@/types/game';
import { EMPTY_MATCH } from '@/types/game';

import {
  COMMIT_MS,
  REVEAL_MS,
  planDefuse,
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
    ...extra,
  };
}

function started(game: Parameters<typeof planStartGame>[1]): MatchState {
  const next = planStartGame(EMPTY_MATCH, game, PLAYERS, 1_000, fixed);
  if (next === null) {
    throw new Error('expected the game to start');
  }
  return next;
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
    const next = planTick(view(match, { commits }));
    expect(next?.phase).toBe('REVEAL');
    expect(next?.forfeited).toEqual([]);
    expect(next?.endsAt).toBe(1_000 + REVEAL_MS);
  });

  it('forfeits players who never locked in once the deadline passes', () => {
    const match = started('red-blue');
    const commits = { a: { round: 1, hash: 'a' }, b: { round: 1, hash: 'b' } };
    const next = planTick(view(match, { commits, now: match.endsAt ?? 0 }));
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
    const next = planTick(view(match, { reveals, verified }));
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
    const next = planTick(view(match, { reveals, verified: { a: true, b: true, c: false } }));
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
    const next = planTick(view(match, { now: match.endsAt ?? 0 }));
    expect(next?.phase).toBe('RESULTS');
    expect(next?.deltas).toEqual({ a: -15, b: -15, c: -15 });
  });

  it('folds results into cumulative scores when returning to the lobby', () => {
    const match = started('volunteers-dilemma');
    const done = planDefuse(view(match), 'b', match.round) as MatchState;
    const lobby = planReturnToLobby(done, 2_000);
    expect(lobby.phase).toBe('LOBBY');
    expect(lobby.scoresBefore).toEqual({ a: 20, b: 0, c: 20 });
    expect(lobby.ledgerBefore['b']?.volunteers).toBe(1);
  });
});
