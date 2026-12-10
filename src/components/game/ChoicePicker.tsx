import { LockIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Pressable } from '@/components/Spring';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { activeParticipants } from '@/games/resolvers';
import { shortcutBlocked, useKey } from '@/hooks/useKey';
import { cue } from '@/stage/feedback';
import { setSelection } from '@/stage/hints';
import { lockIn, type RoomSnapshot } from '@/stores/roomStore';

export interface ChoiceOption {
  value: string;
  label: string;
  caption?: string;
  variant: 'crimson' | 'cobalt' | 'gold';
}

interface ChoicePickerProps {
  room: RoomSnapshot;
  options: ChoiceOption[];
  /** Extra line shown above the buttons. */
  prompt?: ReactNode;
}

/** Pick one option, then lock in. Only the hash is broadcast. */
export function ChoicePicker({ room, options, prompt }: ChoicePickerProps) {
  const [choice, setChoice] = useState<string>(
    typeof room.myMove === 'string' ? room.myMove : '',
  );
  const seated = activeParticipants(room.match).includes(room.selfId);
  const choosing = seated && !room.locked;

  useEffect(() => {
    if (!choosing) {
      return undefined;
    }
    function onKey(event: KeyboardEvent): void {
      if (event.repeat || shortcutBlocked(event)) {
        return;
      }
      const index = Number(event.key) - 1;
      const option = options[index];
      if (event.key.length !== 1 || option === undefined) {
        return;
      }
      event.preventDefault();
      if (choice !== option.value) {
        cue('select');
        setSelection(option.value);
      }
      setChoice(option.value);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [choice, choosing, options]);

  useKey(
    'Enter',
    () => {
      if (choice === '') {
        return;
      }
      cue('lock');
      void lockIn(choice);
    },
    choosing,
  );

  if (!seated) {
    return (
      <p className="text-sm text-muted-foreground">
        You're just watching this one.
      </p>
    );
  }

  if (room.locked) {
    return (
      <p className="animate-pop text-sm text-muted-foreground">
        Locked. Only this phone knows what you picked.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {prompt !== undefined && <div className="text-sm text-muted-foreground">{prompt}</div>}
      <ToggleGroup
        type="single"
        value={choice}
        spacing={3}
        className="w-full items-stretch"
        onValueChange={(value) => {
          setChoice(value);
          setSelection(value === '' ? null : value);
          if (value !== '') {
            cue('select');
          }
        }}
      >
        {options.map((option, index) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            variant={option.variant}
            size="xl"
            className="shrink"
            aria-keyshortcuts={String(index + 1)}
            aria-label={option.label}
          >
            <span className="flex flex-col items-center gap-1">
              <Kbd>{index + 1}</Kbd>
              <span>{option.label}</span>
              {option.caption !== undefined && (
                <span className="text-xs font-normal">{option.caption}</span>
              )}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Pressable>
        <Button
          size="lg"
          aria-keyshortcuts="Enter"
          disabled={choice === ''}
          onClick={() => {
            cue('lock');
            void lockIn(choice);
          }}
        >
          <LockIcon data-icon="inline-start" />
          Lock it
          <Kbd>Enter</Kbd>
        </Button>
      </Pressable>
    </div>
  );
}
