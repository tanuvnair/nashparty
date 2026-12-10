import { LockIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Pressable } from '@/components/Spring';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Slider } from '@/components/ui/slider';
import { GUESS_MAX, GUESS_MIN } from '@/games/resolvers/guessTwoThirds';
import { activeParticipants } from '@/games/resolvers';
import { shortcutBlocked, useKey } from '@/hooks/useKey';
import { cue } from '@/stage/feedback';
import { setSelection } from '@/stage/hints';
import { lockIn } from '@/stores/roomStore';

function Picker({ room }: GameViewProps) {
  const [guess, setGuess] = useState<number>(typeof room.myMove === 'number' ? room.myMove : 50);
  useEffect(() => {
    setSelection(guess);
  }, [guess]);
  const seated = activeParticipants(room.match).includes(room.selfId);
  const choosing = seated && !room.locked;

  useEffect(() => {
    if (!choosing) {
      return undefined;
    }
    function onKey(event: KeyboardEvent): void {
      if (shortcutBlocked(event)) {
        return;
      }
      if (event.target instanceof HTMLElement && event.target.getAttribute('role') === 'slider') {
        return;
      }
      let next = 0;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        next = -1;
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        next = 1;
      }
      if (next === 0) {
        return;
      }
      event.preventDefault();
      setGuess((current) => Math.min(GUESS_MAX, Math.max(GUESS_MIN, current + next)));
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [choosing]);

  useKey(
    'Enter',
    () => {
      cue('lock');
      void lockIn(guess);
    },
    choosing,
  );

  if (!seated) {
    return <p className="text-sm text-muted-foreground">You're just watching this one.</p>;
  }
  if (room.locked) {
    return (
      <p className="animate-pop text-sm text-muted-foreground">
        Locked. Only this phone knows your number.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-center gap-3">
        <Kbd>←</Kbd>
        <div className="text-center font-mono text-7xl font-semibold tabular-nums text-glow-gold">
          {guess}
        </div>
        <Kbd>→</Kbd>
      </div>
      <Slider
        min={GUESS_MIN}
        max={GUESS_MAX}
        step={1}
        value={[guess]}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        aria-label="Your guess"
        onValueChange={([value]) => {
          setGuess(value ?? guess);
        }}
      />
      <Pressable>
        <Button
          aria-keyshortcuts="Enter"
          size="lg"
          onClick={() => {
            cue('lock');
            void lockIn(guess);
          }}
        >
          <LockIcon data-icon="inline-start" />
          Lock {guess}
          <Kbd>Enter</Kbd>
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
