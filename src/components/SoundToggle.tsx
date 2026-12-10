import { Volume2Icon, VolumeXIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { setMuted, useMuted } from '@/stage/audio';

export function SoundToggle() {
  const muted = useMuted();
  const label = muted ? 'Unmute sound' : 'Mute sound';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={muted}
          onClick={() => {
            setMuted(!muted);
          }}
        >
          {muted ? <VolumeXIcon /> : <Volume2Icon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
