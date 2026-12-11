import { useCallback, useEffect, useState } from 'react';

import { BurstWalk } from '@/components/game/BurstWalk';
import { LockStatus } from '@/components/game/LockStatus';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { shortcutBlocked } from '@/hooks/useKey';
import { nameOf } from '@/lib/format';
import { cue } from '@/stage/feedback';
import { lockIn } from '@/stores/roomStore';

const CHUNKS = [1, 5, 10] as const;
const CHUNK_KEY: Record<(typeof CHUNKS)[number], string> = { 1: '1', 5: '5', 10: '0' };

function nextChunk(current: number | null): 1 | 5 | 10 {
  if (current === null || current < 5) {
    return current === 1 ? 5 : 1;
  }
  if (current < 10) {
    return 10;
  }
  return 10;
}

export function Overclock({ room }: GameViewProps) {
  const live = room.match.live?.kind === 'reactor' ? room.match.live : null;
  const seated = room.match.roster.includes(room.selfId);
  const deciding = room.match.phase === 'COMMIT';
  const [pending, setPending] = useState<1 | 5 | 10 | null>(null);
  const bid = typeof room.myMove === 'number' && (room.myMove === 1 || room.myMove === 5 || room.myMove === 10)
    ? room.myMove
    : pending;

  const shove = useCallback(
    (amount: 1 | 5 | 10) => {
      if (!seated || !deciding) {
        return;
      }
      setPending(amount);
      if (room.myMove !== amount) {
        cue('select');
        void lockIn(amount);
      }
    },
    [deciding, room.myMove, seated],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.repeat || shortcutBlocked(event) || !deciding) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        shove(nextChunk(bid));
        return;
      }
      if (event.key === '1') {
        shove(1);
      } else if (event.key === '5') {
        shove(5);
      } else if (event.key === '0') {
        shove(10);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [bid, deciding, shove]);

  return (
    <GameFrame room={room} hint="Add 1, 5, or 10. Push the meter past the secret limit and you get 0. If you pick nothing, you add 1.">
      {live === null ? (
        <p className="text-sm text-muted-foreground">The core is still warming up.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="text-center">
            <p className="font-mono text-6xl font-semibold tabular-nums text-glow-gold">{live.charge}</p>
            <p className="text-sm text-muted-foreground">in the core</p>
          </div>
          <BurstWalk room={room} />
          {deciding ? (
            <>
              <p className="flex flex-wrap items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
                <Kbd>Space</Kbd>
                {bid === null ? 'steps the shove up.' : `steps it. You're stuffing +${bid}.`}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {CHUNKS.map((amount) => (
                  <Button
                    key={amount}
                    type="button"
                    size="lg"
                    variant={bid === amount ? 'default' : 'outline'}
                    className="h-14"
                    aria-keyshortcuts={CHUNK_KEY[amount]}
                    disabled={!seated}
                    aria-pressed={bid === amount}
                    onClick={() => shove(amount)}
                  >
                    +{amount}
                    <Kbd>{CHUNK_KEY[amount]}</Kbd>
                  </Button>
                ))}
              </div>
              <LockStatus room={room} />
            </>
          ) : (
            <ul className="flex flex-col gap-2">
              {room.match.roster.map((id) => {
                const move = room.reveals[id]?.move;
                const shown = move === 1 || move === 5 || move === 10 ? `+${move}` : 'still hidden';
                return (
                  <li key={id} className="flex items-center justify-between text-sm">
                    <span className="truncate">{nameOf(room.players, id)}</span>
                    <span className="font-mono tabular-nums">{shown}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {!seated && <p className="text-sm text-muted-foreground">You're just watching this one.</p>}
        </div>
      )}
    </GameFrame>
  );
}
