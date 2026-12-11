import { useState, type KeyboardEvent, type ReactNode } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { GAME_META } from '@/games/resolvers';
import { Kbd } from '@/components/ui/kbd';
import { useCountdown } from '@/hooks/useCountdown';
import { useKey } from '@/hooks/useKey';
import { formatSeconds } from '@/lib/format';
import { returnToLobby, type RoomSnapshot } from '@/stores/roomStore';
import type { Phase } from '@/types/game';

const PHASE_LABEL: Record<Phase, string> = {
  LOBBY: 'Lobby',
  READY: 'Get ready',
  COMMIT: 'Your move',
  REVEAL: 'Show it',
  TIMER: 'Live',
  DRUM: 'Hold on',
  RESULTS: 'The damage',
};

interface GameFrameProps {
  room: RoomSnapshot;
  /**
   * Instruction under the title. Omit it to use the catalog blurb.
   * Pass null when the board already states the rule.
   */
  hint?: string | null;
  /** The small clock. Off when the board is already a timer. */
  clock?: boolean;
  children: ReactNode;
}

/** Shared card chrome: title, phase badge, countdown, and the game body. */
export function GameFrame({ room, hint, clock = true, children }: GameFrameProps) {
  const { match } = room;
  const remaining = useCountdown(match.endsAt);
  const meta = match.game === null ? null : GAME_META[match.game];
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  useKey(
    'e',
    () => {
      setConfirmingEnd(true);
    },
    room.isHost,
  );

  function endGame(): void {
    setConfirmingEnd(false);
    returnToLobby();
  }

  function onDialogKey(event: KeyboardEvent): void {
    if (event.key.toLowerCase() === 'y' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      endGame();
    }
  }

  if (meta === null || match.game === null) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{meta.title}</CardTitle>
        {hint !== null && <CardDescription>{hint ?? meta.blurb}</CardDescription>}
        <CardAction>
          <div className="flex flex-col items-end gap-1">
            <Badge variant="gold">{PHASE_LABEL[match.phase]}</Badge>
            {clock && remaining !== null && (
              <span role="timer" className="font-mono text-lg tabular-nums">
                {formatSeconds(remaining)}s
              </span>
            )}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
      {room.isHost && (
        <CardFooter className="justify-end">
          <AlertDialog open={confirmingEnd} onOpenChange={setConfirmingEnd}>
            <AlertDialogTrigger asChild>
              <Button variant="outline" aria-keyshortcuts="E">
                End game
                <Kbd>E</Kbd>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent size="sm" onKeyDown={onDialogKey}>
              <AlertDialogHeader>
                <AlertDialogTitle>End this game?</AlertDialogTitle>
                <AlertDialogDescription>
                  Everyone goes back to the lobby. This round does not count.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel aria-keyshortcuts="Escape">
                  Keep playing
                  <Kbd>Esc</Kbd>
                </AlertDialogCancel>
                <AlertDialogAction variant="destructive" aria-keyshortcuts="Y" onClick={endGame}>
                  End game
                  <Kbd>Y</Kbd>
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      )}
    </Card>
  );
}

export interface GameViewProps {
  room: RoomSnapshot;
}
