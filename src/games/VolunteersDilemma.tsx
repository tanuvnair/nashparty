import { BombIcon } from 'lucide-react';
import { useEffect } from 'react';

import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Button } from '@/components/ui/button';
import { useCountdown } from '@/hooks/useCountdown';
import { formatSeconds } from '@/lib/format';
import { VOLUNTEER_BOMB_MS } from '@/games/resolvers/volunteersDilemma';
import { cue, countdownTick } from '@/stage/feedback';
import { defuseBomb } from '@/stores/roomStore';

export function VolunteersDilemma({ room }: GameViewProps) {
  const { match } = room;
  const remaining = useCountdown(match.endsAt);
  const seated = match.roster.includes(room.selfId);
  const secondsLeft = remaining === null ? null : Math.ceil(remaining / 1000);

  useEffect(() => {
    if (match.phase === 'TIMER' && secondsLeft !== null && secondsLeft > 0) {
      countdownTick(secondsLeft, 1 - secondsLeft / (VOLUNTEER_BOMB_MS / 1000));
    }
  }, [match.phase, secondsLeft]);

  return (
    <GameFrame room={room}>
      <div className="flex flex-col items-center gap-5">
        <div className="font-mono text-8xl font-semibold tabular-nums text-glow-crimson">
          {formatSeconds(remaining ?? 0)}
        </div>
        <p className="text-center text-sm text-muted-foreground text-balance">
          First to tap scores 0. Everyone else gets 20. Nobody taps and everyone loses 15.
        </p>
        <Button
          size="lg"
          className="w-full"
          disabled={!seated || match.phase !== 'TIMER'}
          onClick={() => {
            cue('lock');
            defuseBomb();
          }}
        >
          <BombIcon data-icon="inline-start" />
          Defuse the bomb
        </Button>
        {!seated && (
          <p className="text-sm text-muted-foreground">You are watching this round.</p>
        )}
      </div>
    </GameFrame>
  );
}
