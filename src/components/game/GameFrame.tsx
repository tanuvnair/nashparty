import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { GAME_META } from '@/games/resolvers';
import { useCountdown } from '@/hooks/useCountdown';
import { formatSeconds } from '@/lib/format';
import { returnToLobby, type RoomSnapshot } from '@/stores/roomStore';
import type { Phase } from '@/types/game';

const PHASE_LABEL: Record<Phase, string> = {
  LOBBY: 'Lobby',
  PROPOSE: 'Drafting',
  COMMIT: 'Lock in',
  REVEAL: 'Revealing',
  TIMER: 'Live',
  RESULTS: 'Results',
};

interface GameFrameProps {
  room: RoomSnapshot;
  /** Short instruction under the title. Defaults to the game blurb. */
  hint?: string;
  children: ReactNode;
}

/** Shared card chrome: title, phase badge, countdown, and the game body. */
export function GameFrame({ room, hint, children }: GameFrameProps) {
  const { match } = room;
  const remaining = useCountdown(match.endsAt);
  const meta = match.game === null ? null : GAME_META[match.game];

  if (meta === null) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{meta.title}</CardTitle>
        <CardDescription>{hint ?? meta.blurb}</CardDescription>
        <CardAction>
          <Badge variant="gold">{PHASE_LABEL[match.phase]}</Badge>
          {remaining !== null && (
            <span className="font-mono text-lg tabular-nums">{formatSeconds(remaining)}s</span>
          )}
          {room.isHost && match.phase !== 'RESULTS' && (
            <Button variant="ghost" size="xs" onClick={returnToLobby}>
              End game
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export interface GameViewProps {
  room: RoomSnapshot;
}
