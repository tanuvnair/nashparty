import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';

import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { SWITCH_COST, switchMultiplier, switchPoints } from '@/games/resolvers/deadSwitch';
import { shortcutBlocked } from '@/hooks/useKey';
import { useHostNow } from '@/hooks/useCountdown';
import { nameOf } from '@/lib/format';
import { cue } from '@/stage/feedback';
import { jabPlayer, setGrip } from '@/stores/roomStore';
import type { JabTrick, SwitchJab } from '@/types/game';

const TRICKS: { trick: JabTrick; label: string; key: string }[] = [
  { trick: 'flash', label: 'Fake blast', key: '1' },
  { trick: 'flip', label: 'Flip them', key: '2' },
  { trick: 'fakeout', label: 'Fake cash-out', key: '3' },
];

export function DeadSwitch({ room }: GameViewProps) {
  const live = room.match.live?.kind === 'switch' ? room.match.live : null;
  const seated = room.match.roster.includes(room.selfId);
  const grip = live?.grips[room.selfId];
  const holding = grip?.holding === true;
  const now = useHostNow(holding);
  const held = holding && grip !== undefined ? Math.max(0, now - grip.since) : 0;
  const multiplier = switchMultiplier(held);
  const thisHold = holding ? switchPoints(held) : 0;
  const banked = grip?.banked ?? 0;
  const others = room.match.roster.filter((id) => id !== room.selfId);
  const [target, setTarget] = useState<string | null>(others.length === 1 ? (others[0] ?? null) : null);
  const [fx, setFx] = useState<SwitchJab | null>(null);
  const pointers = useRef(new Set<number>());
  const space = useRef(false);
  const sent = useRef(false);
  const played = useRef<number | null>(null);
  const jab = live?.jab ?? null;
  const selected = others.includes(target ?? '') ? target : others.length === 1 ? (others[0] ?? null) : null;

  function sync() {
    const next = pointers.current.size > 0 || space.current;
    if (next === sent.current) {
      return;
    }
    sent.current = next;
    setGrip(next);
  }

  const callouts = room.match.roster.flatMap((id) => {
    const held = live?.grips[id];
    if (held === undefined || held.holding || held.peakMs <= 0) {
      return [];
    }
    const mult = switchMultiplier(held.peakMs).toFixed(1);
    return [`${nameOf(room.players, id)} chickened out at ${mult}x`];
  });

  useEffect(() => {
    return () => {
      if (sent.current) {
        sent.current = false;
        setGrip(false);
      }
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (shortcutBlocked(event) || !seated) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        if (event.repeat) {
          return;
        }
        space.current = event.type === 'keydown';
        sync();
        return;
      }
      if (event.type !== 'keydown' || selected === null) {
        return;
      }
      const trick = TRICKS.find((item) => item.key === event.key);
      if (trick === undefined || banked < SWITCH_COST) {
        return;
      }
      event.preventDefault();
      cue('select');
      jabPlayer(selected, trick.trick);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [banked, seated, selected]);

  const jabId = jab?.id ?? -1;
  const jabTarget = jab?.target ?? '';
  const jabTrick = jab?.trick;
  const jabFrom = jab?.from ?? '';
  const jabAt = jab?.at ?? 0;
  useEffect(() => {
    if (jabTrick === undefined || jabTarget !== room.selfId || played.current === jabId) {
      return undefined;
    }
    const current: SwitchJab = {
      id: jabId,
      target: jabTarget,
      trick: jabTrick,
      from: jabFrom,
      at: jabAt,
    };
    played.current = current.id;
    setFx(current);
    if (current.trick === 'flash') {
      cue('boom');
    }
    const ms = current.trick === 'flash' ? 700 : current.trick === 'flip' ? 2500 : 2200;
    const timer = window.setTimeout(() => {
      setFx((shown) => (shown?.id === current.id ? null : shown));
    }, ms);
    return () => {
      window.clearTimeout(timer);
    };
  }, [jabAt, jabFrom, jabId, jabTarget, jabTrick, room.selfId]);

  const flipped = fx?.trick === 'flip';
  const flashed = fx?.trick === 'flash';
  const faker = fx?.trick === 'fakeout' ? nameOf(room.players, fx.from) : null;

  return (
    <div
      className={cn(
        'relative transition-transform duration-300 motion-reduce:transition-none',
        flipped && 'rotate-180',
      )}
    >
      {flashed && <div className="pointer-events-none absolute inset-0 z-10 rounded-xl bg-crimson/70" />}
      {faker !== null && (
        <p className="pointer-events-none absolute inset-x-4 top-4 z-10 rounded-lg border border-border bg-card px-3 py-2 text-center text-sm font-semibold shadow-lg">
          {faker} cashed out!
        </p>
      )}
      <GameFrame room={room} hint="Hold to earn points. Let go to keep them. Still holding when it pops means 0 for the round.">
        {live === null || grip === undefined ? (
          <p className="text-sm text-muted-foreground">The core is still spinning up.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="text-center">
              <p className="font-mono text-5xl font-semibold tabular-nums text-glow-crimson">
                {multiplier.toFixed(1)}x
              </p>
              <p className="text-sm text-muted-foreground">
                {holding
                  ? `Let go now and this hold is worth ${thisHold}. Banked ${banked}.`
                  : `Banked ${banked}. Hold to start climbing.`}
              </p>
            </div>
            {callouts.length > 0 && (
              <ul className="flex flex-col gap-1" aria-live="polite">
                {callouts.map((line) => (
                  <li key={line} className="text-center text-sm text-gold-soft">
                    {line}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              disabled={!seated}
              aria-pressed={holding}
              aria-keyshortcuts="Space"
              className={cn(
                'flex h-32 w-full items-center justify-center gap-2 rounded-xl border border-border text-lg font-semibold',
                holding ? 'bg-crimson text-crimson-foreground' : 'bg-card',
                'touch-none select-none outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
              )}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pointers.current.add(event.pointerId);
                sync();
              }}
              onPointerUp={(event) => {
                pointers.current.delete(event.pointerId);
                sync();
              }}
              onPointerCancel={(event) => {
                pointers.current.delete(event.pointerId);
                sync();
              }}
              onContextMenu={(event) => {
                event.preventDefault();
              }}
            >
              {holding ? 'Release to bank' : 'Hold to charge'}
              <Kbd>Space</Kbd>
            </button>
            <p className="text-sm text-muted-foreground">
              {selected === null
                ? 'Pick someone, then rattle them.'
                : `Aimed at ${nameOf(room.players, selected)}. Each trick costs ${SWITCH_COST} banked.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {others.map((id) => (
                <Button
                  key={id}
                  type="button"
                  variant={selected === id ? 'default' : 'secondary'}
                  aria-pressed={selected === id}
                  onClick={() => {
                    setTarget(id);
                  }}
                >
                  {nameOf(room.players, id)}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {TRICKS.map((item) => (
                <Button
                  key={item.trick}
                  type="button"
                  variant="outline"
                  size="lg"
                  aria-keyshortcuts={item.key}
                  disabled={!seated || selected === null || banked < SWITCH_COST}
                  onClick={() => {
                    if (selected === null) {
                      return;
                    }
                    cue('select');
                    jabPlayer(selected, item.trick);
                  }}
                >
                  <span className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <span>{item.label}</span>
                    <Kbd>{item.key}</Kbd>
                  </span>
                </Button>
              ))}
            </div>
            {!seated && <p className="text-sm text-muted-foreground">You're just watching this one.</p>}
          </div>
        )}
      </GameFrame>
    </div>
  );
}
