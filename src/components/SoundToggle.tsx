import { Volume2Icon, VolumeXIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useKey } from '@/hooks/useKey';
import { setMuted, useMuted } from '@/stage/audio';

export function SoundToggle() {
  const muted = useMuted();
  const label = muted ? 'Unmute sound' : 'Mute sound';
  useKey('m', () => {
    setMuted(!muted);
  });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-keyshortcuts="M"
          aria-label={label}
          aria-pressed={muted}
          onClick={() => {
            setMuted(!muted);
          }}
        >
          {muted ? <VolumeXIcon /> : <Volume2Icon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        <Kbd>M</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}
