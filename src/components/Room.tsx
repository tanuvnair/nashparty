import { CopyIcon, LogOutIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import type { GameViewProps } from '@/components/game/GameFrame';
import { Lobby, inviteUrl } from '@/components/Lobby';
import { NameGate } from '@/components/NameGate';
import { Scoreboard } from '@/components/Scoreboard';
import { SoundToggle } from '@/components/SoundToggle';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { GAME_META } from '@/games/resolvers';
import { parseRoomId } from '@/network/p2p';
import { cue } from '@/stage/feedback';
import { setDraft, setSelection } from '@/stage/hints';
import { ensureRoom, getSavedName, leaveRoom, useRoom, type RoomSnapshot } from '@/stores/roomStore';
import type { GameId } from '@/types/game';

const GAME_VIEWS: Record<GameId, ComponentType<GameViewProps>> = {
  'pass-the-bomb': lazy(() =>
    import('@/games/PassTheBomb').then((m) => ({ default: m.PassTheBomb })),
  ),
  'dead-switch': lazy(() =>
    import('@/games/DeadSwitch').then((m) => ({ default: m.DeadSwitch })),
  ),
  overclock: lazy(() => import('@/games/Overclock').then((m) => ({ default: m.Overclock }))),
  'red-blue': lazy(() =>
    import('@/games/RedBlueDilemma').then((m) => ({ default: m.RedBlueDilemma })),
  ),
  'guess-two-thirds': lazy(() =>
    import('@/games/GuessTwoThirds').then((m) => ({ default: m.GuessTwoThirds })),
  ),
  'pirates-gold': lazy(() =>
    import('@/games/PiratesGold').then((m) => ({ default: m.PiratesGold })),
  ),
  'split-or-steal': lazy(() =>
    import('@/games/SplitOrSteal').then((m) => ({ default: m.SplitOrSteal })),
  ),
  'diners-dilemma': lazy(() =>
    import('@/games/DinersDilemma').then((m) => ({ default: m.DinersDilemma })),
  ),
  'volunteers-dilemma': lazy(() =>
    import('@/games/VolunteersDilemma').then((m) => ({ default: m.VolunteersDilemma })),
  ),
};

/** Plays sounds and haptics as the shared match moves between phases. */
function useRoomCues(room: RoomSnapshot): void {
  const lastKey = useRef('');
  const { match, results, selfId } = room;

  useEffect(() => {
    const key = `${match.round}:${match.phase}`;
    if (key === lastKey.current) {
      return;
    }
    lastKey.current = key;
    setSelection(null);
    setDraft(null);

    if (match.phase === 'REVEAL') {
      cue('reveal');
    } else if (match.phase === 'RESULTS' && results !== null) {
      if (
        (match.game === 'volunteers-dilemma' && match.defusedBy === null) ||
        match.game === 'pass-the-bomb' ||
        match.game === 'dead-switch' ||
        (match.game === 'overclock' && match.live?.kind === 'reactor' && match.live.busted === selfId)
      ) {
        cue('boom');
        return;
      }
      const mine = results.outcome.deltas[selfId];
      if (mine === undefined) {
        return;
      }
      const stolenFrom =
        match.game === 'split-or-steal' && (results.outcome.stats[selfId]?.casualties ?? 0) > 0;
      cue(stolenFrom ? 'betrayal' : mine > 0 ? 'win' : 'lose');
    }
  }, [match.round, match.phase, match.game, match.defusedBy, match.live, results, selfId]);
}

function RoomBody({ room }: { room: RoomSnapshot }) {
  const { match } = room;
  useRoomCues(room);

  if (match.phase === 'LOBBY' || match.game === null) {
    return <Lobby room={room} />;
  }

  const GameView = GAME_VIEWS[match.game];
  const spectating = !match.roster.includes(room.selfId);

  const announcement =
    match.phase === 'RESULTS' && room.results !== null
      ? `Results. ${room.results.outcome.headline}`
      : `${GAME_META[match.game].title}.`;

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {spectating && (
        <Alert>
          <AlertTitle>Spectating</AlertTitle>
          <AlertDescription>You joined mid-game. You'll be dealt in next round.</AlertDescription>
        </Alert>
      )}
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        {match.phase === 'RESULTS' ? (
          <Scoreboard room={room} />
        ) : (
          <GameView key={match.round} room={room} />
        )}
      </Suspense>
    </div>
  );
}

function RoomShell() {
  const room = useRoom();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = room.code === '' ? 'nashparty' : `Room ${room.code} - nashparty`;
    return () => {
      document.title = 'nashparty';
    };
  }, [room.code]);

  if (room.status === 'error') {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4">
        <h1 className="sr-only">Room unavailable</h1>
        <Alert variant="destructive">
          <AlertTitle>Could not join the room</AlertTitle>
          <AlertDescription>{room.error}</AlertDescription>
        </Alert>
        <Button
          onClick={() => {
            void navigate('/');
          }}
        >
          Back home
        </Button>
      </main>
    );
  }

  if (room.status !== 'ready') {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4">
        <h1 className="sr-only">Joining room</h1>
        <p role="status" className="animate-pulse-soft text-center text-sm text-muted-foreground">
          Finding your friends...
        </p>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-4 pb-10 md:max-w-xl">
      <header className="flex items-center gap-2">
        <h1 className="sr-only">Room {room.code}</h1>
        <Badge variant="gold">
          <span className="font-mono tracking-widest">{room.code}</span>
        </Badge>
        <span className="flex-1 text-sm text-muted-foreground">
          {room.players.length} {room.players.length === 1 ? 'player' : 'players'}
        </span>
        <SoundToggle />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copy invite link"
          onClick={() => {
            void navigator.clipboard.writeText(inviteUrl(room.roomId)).then(() => {
              toast.success('Invite link copied');
            });
          }}
        >
          <CopyIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Leave room"
          onClick={() => {
            void leaveRoom().then(() => navigate('/'));
          }}
        >
          <LogOutIcon />
        </Button>
      </header>

      {room.error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{room.error}</AlertDescription>
        </Alert>
      )}
      {!room.hostPresent && (
        <Alert variant="destructive">
          <AlertTitle>The host left</AlertTitle>
          <AlertDescription>
            Only the room&apos;s creator can run games. Start a new room to keep playing.
          </AlertDescription>
        </Alert>
      )}

      <RoomBody room={room} />
    </main>
  );
}

/** `#/:roomId`. Joins the room once the visitor has a name. */
export function RoomPage() {
  const { roomId = '' } = useParams();
  const navigate = useNavigate();
  const parsed = parseRoomId(roomId);
  const [named, setNamed] = useState(() => getSavedName() !== '');

  useEffect(() => {
    if (parsed !== null && named) {
      void ensureRoom(roomId);
    }
  }, [roomId, parsed, named]);

  if (parsed === null) {
    const codeOnly = /^[A-Za-z]{4}$/.test(roomId);
    if (!codeOnly) {
      return <Navigate to="/" replace />;
    }
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>That link is missing the host key</EmptyTitle>
            <EmptyDescription>
              The 4 letters alone cannot prove who the host is. Ask for the full invite link.
            </EmptyDescription>
          </EmptyHeader>
          <Button
            onClick={() => {
              void navigate('/');
            }}
          >
            Back home
          </Button>
        </Empty>
      </main>
    );
  }

  if (!named) {
    return (
      <NameGate
        onDone={() => {
          setNamed(true);
        }}
      />
    );
  }

  return <RoomShell />;
}
