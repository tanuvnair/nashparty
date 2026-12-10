import { useState, type ReactNode } from 'react';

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
import { Briefing, briefingSeen } from '@/components/game/Briefing';
import { GAME_META } from '@/games/resolvers';
import { useCountdown } from '@/hooks/useCountdown';
import { formatSeconds } from '@/lib/format';
import { returnToLobby, type RoomSnapshot } from '@/stores/roomStore';
import type { Phase } from '@/types/game';

const PHASE_LABEL: Record<Phase, string> = {
  LOBBY: 'Lobby',
  PROPOSE: 'The offer',
  COMMIT: 'Your move',
  REVEAL: 'Show it',
  TIMER: 'Live',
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
  const [teaching, setTeaching] = useState(() => meta !== null && !briefingSeen(meta.id));

  if (meta === null || match.game === null) {
    return null;
  }

  function dismiss(): void {
    setTeaching(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{meta.title}</CardTitle>
        {!teaching && hint !== null && <CardDescription>{hint ?? meta.blurb}</CardDescription>}
        <CardAction>
          <div className="flex flex-col items-end gap-1">
            <Badge variant="gold">{PHASE_LABEL[match.phase]}</Badge>
            {(clock || teaching) && remaining !== null && (
              <span role="timer" className="font-mono text-lg tabular-nums">
                {formatSeconds(remaining)}s
              </span>
            )}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        {teaching ? (
          <Briefing gameId={match.game} steps={meta.steps} onClose={dismiss} />
        ) : (
          children
        )}
      </CardContent>
      {!teaching && (
        <CardFooter className={room.isHost ? 'justify-between' : undefined}>
          <Button
            variant="ghost"
            onClick={() => {
              setTeaching(true);
            }}
          >
            Rules
          </Button>
          {room.isHost && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline">End game</Button>
              </AlertDialogTrigger>
              <AlertDialogContent size="sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>End this game?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Everyone goes back to the lobby. This round does not count.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep playing</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={returnToLobby}>
                    End game
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </CardFooter>
      )}
    </Card>
  );
}

export interface GameViewProps {
  room: RoomSnapshot;
}
