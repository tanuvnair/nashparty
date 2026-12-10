import { LockIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Pressable } from '@/components/Spring';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { GUESS_MAX, GUESS_MIN } from '@/games/resolvers/guessTwoThirds';
import { activeParticipants } from '@/games/resolvers';
import { cue } from '@/stage/feedback';
import { setSelection } from '@/stage/hints';
import { lockIn } from '@/stores/roomStore';

function Picker({ room }: GameViewProps) {
  const [guess, setGuess] = useState<number>(typeof room.myMove === 'number' ? room.myMove : 50);
  useEffect(() => {
    setSelection(guess);
  }, [guess]);
  const seated = activeParticipants(room.match).includes(room.selfId);

  if (!seated) {
    return <p className="text-sm text-muted-foreground">You are watching this round.</p>;
  }
  if (room.locked) {
    return (
      <p className="animate-pop text-sm text-muted-foreground">
        Locked in. Only a hash of your guess has left this device.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        Closest to two thirds of the room&apos;s average wins 30.
      </p>
      <div className="text-center font-mono text-7xl font-semibold tabular-nums text-glow-gold">
        {guess}
      </div>
      <Slider
        min={GUESS_MIN}
        max={GUESS_MAX}
        step={1}
        value={[guess]}
        aria-label="Your guess"
        onValueChange={([value]) => {
          setGuess(value ?? guess);
        }}
      />
      <Pressable>
        <Button
          size="lg"
          onClick={() => {
            cue('lock');
            void lockIn(guess);
          }}
        >
          <LockIcon data-icon="inline-start" />
          Lock in {guess}
        </Button>
      </Pressable>
    </div>
  );
}

export function GuessTwoThirds({ room }: GameViewProps) {
  return (
    <GameFrame room={room}>
      <CommitGameBody room={room} picker={<Picker room={room} />} />
    </GameFrame>
  );
}
