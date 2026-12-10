import { LockIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Pressable } from '@/components/Spring';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { activeParticipants } from '@/games/resolvers';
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

  if (!seated) {
    return (
      <p className="text-sm text-muted-foreground">
        You are watching this round. Join the next one from the lobby.
      </p>
    );
  }

  if (room.locked) {
    return (
      <p className="animate-pop text-sm text-muted-foreground">
        Locked in. Only a hash of your choice has left this device.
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
        className="w-full"
        onValueChange={(value) => {
          setChoice(value);
          setSelection(value === '' ? null : value);
          if (value !== '') {
            cue('select');
          }
        }}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            variant={option.variant}
            size="xl"
            aria-label={option.label}
          >
            <span className="flex flex-col items-center gap-0.5">
              <span>{option.label}</span>
              {option.caption !== undefined && (
                <span className="text-xs font-normal opacity-80">{option.caption}</span>
              )}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Pressable>
        <Button
          size="lg"
          disabled={choice === ''}
          onClick={() => {
            cue('lock');
            void lockIn(choice);
          }}
        >
          <LockIcon data-icon="inline-start" />
          Lock in
        </Button>
      </Pressable>
    </div>
  );
}
