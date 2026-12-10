import { BombIcon } from 'lucide-react';
import { useEffect } from 'react';

import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { useCountdown } from '@/hooks/useCountdown';
import { useKey } from '@/hooks/useKey';
import { formatSeconds } from '@/lib/format';
import { VOLUNTEER_BOMB_MS } from '@/games/resolvers/volunteersDilemma';
import { cue, countdownTick } from '@/stage/feedback';
import { defuseBomb } from '@/stores/roomStore';

export function VolunteersDilemma({ room }: GameViewProps) {
  const { match } = room;
  const remaining = useCountdown(match.endsAt);
  const seated = match.roster.includes(room.selfId);
  const secondsLeft = remaining === null ? null : Math.ceil(remaining / 1000);
  const live = seated && match.phase === 'TIMER';

  useKey(
    'Space',
    () => {
      cue('lock');
      defuseBomb();
    },
    live,
  );

  useEffect(() => {
    if (match.phase === 'TIMER' && secondsLeft !== null && secondsLeft > 0) {
      countdownTick(secondsLeft, 1 - secondsLeft / (VOLUNTEER_BOMB_MS / 1000));
    }
  }, [match.phase, secondsLeft]);

  return (
    <GameFrame room={room} hint={null} clock={false}>
      <div className="flex flex-col items-center gap-5">
        <div className="font-mono text-8xl font-semibold tabular-nums text-glow-crimson">
          {formatSeconds(remaining ?? 0)}
        </div>
        <p className="text-center text-sm text-muted-foreground text-balance">
          First finger on it gets nothing. Everyone else pockets 20.
        </p>
        <Button
          size="lg"
          aria-keyshortcuts="Space"
          className="w-full"
          disabled={!live}
          onClick={() => {
            cue('lock');
            defuseBomb();
          }}
        >
          <BombIcon data-icon="inline-start" />
          Grab it
          <Kbd>Space</Kbd>
        </Button>
        {!seated && (
          <p className="text-sm text-muted-foreground">You're just watching this one.</p>
        )}
      </div>
    </GameFrame>
  );
}
