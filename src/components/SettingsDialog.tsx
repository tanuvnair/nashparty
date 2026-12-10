import { SettingsIcon } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useKey } from '@/hooks/useKey';
import { MIN_READY_PERCENT, readyNeeded } from '@/network/host';
import { setReadyPercent, type RoomSnapshot } from '@/stores/roomStore';

const READY_STEP = 10;

/** The gear in the header. Room settings live here, away from the 3D scene. */
export function SettingsDialog({ room }: { room: RoomSnapshot }) {
  const [open, setOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  // Closing a dialog hands focus back to its trigger, which would pop the
  // tooltip open. Hold it back until the pointer or focus moves on.
  const holdTip = useRef(false);
  useKey(',', () => {
    setOpen(true);
  });

  function onOpenChange(next: boolean): void {
    setOpen(next);
    setTipOpen(false);
    holdTip.current = !next;
  }

  const { readyPercent } = room.match;
  const inLobby = room.match.phase === 'LOBBY' || room.match.game === null;
  const editable = room.isHost && inLobby;
  const present = room.players.length;
  const needed = readyNeeded(readyPercent, present);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Tooltip
        open={tipOpen}
        onOpenChange={(next) => {
          if (!next || !holdTip.current) {
            setTipOpen(next);
          }
        }}
      >
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-keyshortcuts=","
              aria-label="Settings"
              onPointerEnter={() => {
                holdTip.current = false;
              }}
              onBlur={() => {
                holdTip.current = false;
              }}
            >
              <SettingsIcon />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>
          Settings
          <Kbd>,</Kbd>
        </TooltipContent>
      </Tooltip>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            {room.isHost
              ? 'These apply to everyone in the room.'
              : 'Only the host can change these.'}
          </DialogDescription>
        </DialogHeader>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-medium">Ready check</h3>
            <span className="font-mono text-lg tabular-nums">{readyPercent}%</span>
          </div>
          <p className="text-sm text-muted-foreground">
            Before each game, players read the rules and tap ready. The game starts once this
            many of the room are ready.
          </p>
          <Slider
            min={MIN_READY_PERCENT}
            max={100}
            step={READY_STEP}
            value={[readyPercent]}
            disabled={!editable}
            aria-label="Percent of players that must be ready"
            onValueChange={([value]) => {
              if (value !== undefined) {
                setReadyPercent(value);
              }
            }}
          />
          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>
              {readyPercent === 100
                ? `Everyone (${present} of ${present}) must be ready.`
                : `${needed} of ${present} must be ready.`}
            </span>
            {editable && (
              <span className="flex items-center gap-1">
                <Kbd>←</Kbd>
                <Kbd>→</Kbd>
              </span>
            )}
          </div>
          {room.isHost && !inLobby && (
            <p className="text-sm text-muted-foreground">
              This can only change in the lobby, between games.
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
