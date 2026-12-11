/**
 * Scripted rooms. No DOM and no network: the host planner, the resolvers,
 * and the guest's recomputation have to agree.
 */

import { describe, expect, it } from 'vitest';

import { BOTS, botCommitMove, botRoll } from '@/games/bots';
import { replayReactor } from '@/games/resolvers/overclock';
import { awardTitles } from '@/games/superlatives';
import { deriveResults } from '@/stores/derive';
import type { CommitPayload, GameId, MatchState, Move, RevealPayload } from '@/types/game';
import { EMPTY_MATCH, GAME_IDS } from '@/types/game';

import {
  planAddBots,
  planBegin,
  planReady,
  planReturnToLobby,
  planStartGauntlet,
  planStartGame,
  planTick,
  type HostView,
  type LiveSecret,
} from './host';

const HUMAN = 'ada';
const LOBBY: MatchState = { ...EMPTY_MATCH, hostUserId: HUMAN };
const fixed = () => 0.2;

function view(match: MatchState, extra: Partial<HostView> = {}): HostView {
  return {
    match,
    presentIds: extra.presentIds ?? [HUMAN],
    commits: {},
    reveals: {},
    verified: {},
    now: match.stamp,
    secret: null,
    random: fixed,
    ...extra,
  };
}

interface Script {
  match: MatchState;
  secret: LiveSecret | null;
  presentIds: string[];
  now: number;
}

function apply(script: Script, extra: Partial<HostView> = {}): Script {
  const step = planTick(
    view(script.match, {
      presentIds: script.presentIds,
      secret: script.secret,
      now: script.now,
      random: fixed,
      ...extra,
    }),
  );
  if (step === null || step.match === script.match) {
    return { ...script, now: script.now + 250 };
  }
  return {
    match: step.match,
    secret: step.secret === undefined ? script.secret : step.secret,
    presentIds: script.presentIds,
    now: Math.max(script.now, step.match.stamp),
  };
}

function drive(script: Script, until: (match: MatchState) => boolean, extra: Partial<HostView> = {}): Script {
  let current = script;
  for (let i = 0; i < 80; i += 1) {
    if (until(current.match)) {
      return current;
    }
    const before = current.match;
    current = apply(current, extra);
    if (current.match === before && current.match.endsAt !== null && current.now < current.match.endsAt) {
      current = { ...current, now: current.match.endsAt };
    }
  }
  throw new Error(`stuck in ${script.match.phase} / ${current.match.phase}`);
}

function seatReady(script: Script): Script {
  if (script.match.phase !== 'READY') {
    return script;
  }
  let match = script.match;
  for (const id of script.presentIds) {
    const next = planReady(view(match, { presentIds: script.presentIds, now: script.now }), id, true);
    if (next !== null) {
      match = next;
    }
  }
  return { ...script, match };
}

function toResults(script: Script, extra: Partial<HostView> = {}): Script {
  const drum = drive(script, (match) => match.phase === 'DRUM' || match.phase === 'RESULTS', extra);
  if (drum.match.phase === 'RESULTS') {
    return drum;
  }
  return drive({ ...drum, now: drum.match.endsAt ?? drum.now }, (match) => match.phase === 'RESULTS', extra);
}

function locks(match: MatchState, moves: Record<string, Move>): Partial<HostView> {
  const commits: Record<string, CommitPayload> = {};
  const reveals: Record<string, RevealPayload> = {};
  const verified: Record<string, boolean> = {};
  for (const [id, move] of Object.entries(moves)) {
    commits[id] = { round: match.round, hash: id };
    reveals[id] = { round: match.round, move, salt: 's' };
    verified[id] = true;
  }
  return { commits, reveals, verified };
}

describe('scripted match', () => {
  it('plays Red or Blue with bots and still checks the human reveal', () => {
    const seated = planAddBots(LOBBY, 1_000) as MatchState;
    const presentIds = [HUMAN, ...seated.bots.map((bot) => bot.id)];
    const open = planStartGame(seated, 'red-blue', presentIds, 1_000) as MatchState;
    let script: Script = { match: open, secret: null, presentIds, now: 1_000 };
    script = seatReady(script);
    script = drive(script, (match) => match.phase === 'COMMIT');
    const humanMove: Move = 'RED';
    script = toResults(script, locks(script.match, { [HUMAN]: humanMove }));
    expect(script.match.phase).toBe('RESULTS');
    const botMove = script.match.moves?.[BOTS[1]?.id ?? ''];
    expect(botMove).toBe('RED');

    const trusted = deriveResults(
      script.match,
      { [HUMAN]: { round: script.match.round, move: 'RED', salt: 's' } },
      { [HUMAN]: true },
    );
    expect(trusted?.disputed).toBe(false);
    expect(trusted?.moves[BOTS[0]?.id ?? '']).toBe(script.match.moves?.[BOTS[0]?.id ?? '']);
    expect(trusted?.tampered).not.toContain(BOTS[0]?.id);

    const lied = deriveResults(
      script.match,
      { [HUMAN]: { round: script.match.round, move: 'BLUE', salt: 's' } },
      { [HUMAN]: false },
    );
    expect(lied?.moves[HUMAN]).toBeNull();
    expect(lied?.tampered).toContain(HUMAN);
    expect(lied?.moves[BOTS[0]?.id ?? '']).toBe(script.match.moves?.[BOTS[0]?.id ?? '']);
  });

  it('walks two Overclock bursts in the published order', () => {
    const open = planStartGame(LOBBY, 'overclock', ['ada', 'bea', 'cy'], 1_000) as MatchState;
    const begun = planBegin(open, ['ada', 'bea', 'cy'], 1_000, () => 0);
    if (begun === null || begun.secret === null || begun.match.live?.kind !== 'reactor') {
      throw new Error('expected a reactor');
    }
    let script: Script = {
      match: begun.match,
      secret: { ...begun.secret, capacity: 25 },
      presentIds: ['ada', 'bea', 'cy'],
      now: 1_000,
    };
    const bids = { ada: 10, bea: 10, cy: 10 };
    script = { ...script, now: script.match.endsAt ?? script.now };
    script = drive(script, (match) => match.phase === 'REVEAL', locks(script.match, bids));
    script = drive(
      { ...script, now: script.match.endsAt ?? script.now },
      (match) => match.phase === 'DRUM',
      locks(script.match, bids),
    );
    if (script.match.live?.kind !== 'reactor' || script.match.live.cap === null) {
      throw new Error('expected a tripped core');
    }
    const replay = replayReactor(script.match.live.dumps, script.match.live.cap);
    expect(script.match.live.busted).toBe(replay.busted);
    expect(script.match.live.charge).toBe(replay.charge);
    const results = toResults(script);
    const checked = deriveResults(
      results.match,
      {
        ada: { round: results.match.round, move: 10, salt: 's' },
        bea: { round: results.match.round, move: 10, salt: 's' },
        cy: { round: results.match.round, move: 10, salt: 's' },
      },
      { ada: true, bea: true, cy: true },
    );
    expect(checked?.disputed).toBe(false);
    expect(checked?.outcome.deltas[replay.busted ?? '']).toBe(0);
  });

  it('runs a five-game gauntlet, doubles the finale, and keeps the ledger', () => {
    const open = planStartGauntlet(LOBBY, ['ada', 'bea'], 1_000, () => 0);
    if (open?.gauntlet === null || open === null) {
      throw new Error('expected a gauntlet');
    }
    expect([...open.gauntlet.queue].sort()).toEqual([...GAME_IDS].sort());
    let script: Script = {
      match: open,
      secret: null,
      presentIds: ['ada', 'bea'],
      now: 1_000,
    };
    const movesFor = (game: GameId): Record<string, Move> => {
      if (game === 'red-blue') {
        return { ada: 'RED', bea: 'BLUE' };
      }
      if (game === 'guess-two-thirds') {
        return { ada: 0, bea: 50 };
      }
      return { ada: 10, bea: 10 };
    };

    for (let round = 0; round < 5; round += 1) {
      script = seatReady(script);
      script = drive(script, (match) => match.phase !== 'READY');
      const game = script.match.game;
      if (game === null) {
        throw new Error('missing game');
      }
      if (game === 'overclock') {
        script = playReactor(script, movesFor(game));
      } else if (game === 'pass-the-bomb' || game === 'dead-switch') {
        script = drive(script, (match) => match.phase === 'TIMER');
        if (script.match.live?.kind === 'bomb') {
          script.match.live.holder = 'ada';
        }
        const secret = script.secret;
        const deadline = game === 'pass-the-bomb' ? secret?.fuseEndsAt : secret?.blowAt;
        script = toResults({ ...script, now: deadline ?? script.now + 30_000 });
      } else {
        script = toResults(script, locks(script.match, movesFor(game)));
      }
      expect(script.match.phase).toBe('RESULTS');
      expect(script.match.gauntlet?.index).toBe(round);
      if (round < 4) {
        script = drive(
          { ...script, now: script.match.stamp + 4_000 },
          (match) => match.phase === 'READY',
        );
      }
    }

    expect(script.match.gauntlet?.index).toBe(4);
    const checked = deriveResults(script.match, {}, {});
    if (script.match.game !== 'pass-the-bomb' && script.match.game !== 'dead-switch') {
      expect(checked?.disputed).toBe(false);
    }
    const lobby = planReturnToLobby(script.match, script.now + 1);
    expect(lobby.phase).toBe('LOBBY');
    expect(lobby.gauntlet).toBeNull();
    expect(Object.values(lobby.scoresBefore).some((score) => score !== 0)).toBe(true);
    const titles = awardTitles(lobby.ledgerBefore);
    const cockroach = titles.find((title) => title.id === 'cockroach');
    expect(cockroach?.playerId).toBe('ada');
  });
});

function playReactor(script: Script, bids: Record<string, Move>): Script {
  let current = script;
  for (let burst = 0; burst < 12; burst += 1) {
    if (current.match.phase === 'DRUM' || current.match.phase === 'RESULTS') {
      break;
    }
    current = { ...current, now: current.match.endsAt ?? current.now };
    current = drive(current, (match) => match.phase === 'REVEAL' || match.phase === 'DRUM', locks(current.match, bids));
    if (current.match.phase === 'DRUM') {
      break;
    }
    current = drive(
      { ...current, now: current.match.endsAt ?? current.now },
      (match) => match.phase === 'COMMIT' || match.phase === 'DRUM',
      locks(current.match, bids),
    );
  }
  return toResults(current);
}

describe('live bot rounds', () => {
  it('passes the bomb and records a switch hold without putting the draft on the match', () => {
    const seated = planAddBots(LOBBY, 1_000) as MatchState;
    const presentIds = [HUMAN, ...BOTS.map((bot) => bot.id)];
    const bombOpen = planStartGame(seated, 'pass-the-bomb', presentIds, 1_000) as MatchState;
    let script: Script = { match: bombOpen, secret: null, presentIds, now: 1_000 };
    script = seatReady(script);
    script = drive(script, (match) => match.phase === 'TIMER');
    if (script.match.live?.kind === 'bomb') {
      script.match.live.holder = 'bot-coward';
    }
    const drafted = planTick(view(script.match, { presentIds, secret: script.secret, now: script.now + 50 }));
    expect(drafted?.draft).toBeDefined();
    expect(Object.hasOwn(script.match, 'draft')).toBe(false);
    if (script.match.live?.kind === 'bomb') {
      script.match.live.holder = HUMAN;
    }
    script = toResults({ ...script, now: script.secret?.fuseEndsAt ?? script.now + 30_000 });
    expect(script.match.phase).toBe('RESULTS');

    const switchOpen = planStartGame(script.match, 'dead-switch', presentIds, script.now) as MatchState;
    script = { match: switchOpen, secret: null, presentIds, now: script.now };
    script = seatReady(script);
    script = drive(script, (match) => match.phase === 'TIMER');
    script = drive(script, (match) => {
      const live = match.live?.kind === 'switch' ? match.live : null;
      const grip = live?.grips['bot-coward'];
      return grip !== undefined && grip.peakMs > 0;
    });
    const grip = script.match.live?.kind === 'switch' ? script.match.live.grips['bot-coward'] : undefined;
    expect(grip?.peakMs).toBeGreaterThan(0);
    expect(botCommitMove('coward', 'red-blue', () => botRoll('bot-coward', 1))).toBe('RED');
  });
});
