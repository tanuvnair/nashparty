import { cn } from 'cn';
import { CopyIcon, LogOutIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import type { GameViewProps } from '@/components/game/GameFrame';
import { Drumroll } from '@/components/Drumroll';
import { copyInvite, Lobby } from '@/components/Lobby';
import { RoomChat } from '@/components/RoomChat';
import { NameGate } from '@/components/NameGate';
import { ReadyScreen } from '@/components/ReadyScreen';
import { Scoreboard } from '@/components/Scoreboard';
import { SettingsDialog } from '@/components/SettingsDialog';
import { SoundToggle } from '@/components/SoundToggle';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { GAME_META } from '@/games/resolvers';
import { formatRoomCode, parseRoomId } from '@/network/p2p';
import { cue } from '@/stage/feedback';
import { setSelection } from '@/stage/hints';
import { useKey } from '@/hooks/useKey';
import { useSettledFlag } from '@/hooks/useSettledFlag';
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

    if (match.phase === 'DRUM') {
      cue('riser');
    } else if (match.phase === 'REVEAL') {
      cue('reveal');
    } else if (match.phase === 'RESULTS' && results !== null) {
      if (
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
      cue(mine > 0 ? 'win' : 'lose');
    }
  }, [match.round, match.phase, match.game, match.live, results, selfId]);
}

function RoomBody({ room }: { room: RoomSnapshot }) {
  const { match } = room;
  useRoomCues(room);

  if (match.phase === 'LOBBY' || match.game === null) {
    return <Lobby room={room} />;
  }

  if (match.phase === 'READY') {
    return <ReadyScreen room={room} />;
  }

  if (match.phase === 'DRUM') {
    return <Drumroll room={room} />;
  }

  const GameView = GAME_VIEWS[match.game];
  const announcement =
    match.phase === 'RESULTS' && room.results !== null
      ? `Results. ${room.results.outcome.headline}`
      : `${GAME_META[match.game].title}.`;

  return (
    <div
      className={cn(
        'flex flex-col gap-4',
        match.phase === 'RESULTS' && 'min-h-0 flex-1',
      )}
    >
      <p role="status" className="sr-only">
        {announcement}
      </p>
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

const HOST_GONE_DELAY_MS = 3_000;
const HOST_MISSING_DELAY_MS = 8_000;

function RoomShell() {
  const room = useRoom();
  const navigate = useNavigate();
  const ready = room.status === 'ready';
  useKey(
    'c',
    () => {
      void copyInvite(room.roomId);
    },
    ready,
  );

  function leave(): void {
    void leaveRoom().then(() => navigate('/'));
  }
  useKey('l', leave, ready);

  useEffect(() => {
    document.title = room.code === '' ? 'nashparty' : `Room ${room.code} - nashparty`;
    return () => {
      document.title = 'nashparty';
    };
  }, [room.code]);

  // A host who is merely slow to connect must not look like a host who left.
  const hostGone = useSettledFlag(room.status === 'ready' && !room.hostPresent, HOST_GONE_DELAY_MS);
  const hostMissing = useSettledFlag(
    room.status === 'ready' && !room.isHost && room.hostId === '',
    HOST_MISSING_DELAY_MS,
  );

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

  const inLobby = room.match.phase === 'LOBBY' || room.match.game === null;

  return (
    <main className="mx-auto flex h-dvh w-full max-w-md flex-col overflow-hidden md:max-w-xl">
      <header className="flex shrink-0 items-center gap-2 px-4 pt-4">
        <h1 className="sr-only">Room {room.code}</h1>
        {!inLobby && (
          <Badge variant="gold">
            <span className="font-mono tabular-nums tracking-wide">{formatRoomCode(room.code)}</span>
          </Badge>
        )}
        {room.match.gauntlet !== null && (
          <Badge variant="secondary">
            Round {room.match.gauntlet.index + 1} of 5
          </Badge>
        )}
        {!inLobby && (
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {room.players.length} {room.players.length === 1 ? 'player' : 'players'}
          </span>
        )}
        <div className={`flex items-center gap-2 ${inLobby ? 'ml-auto' : ''}`}>
          <SettingsDialog room={room} />
          <SoundToggle />
          {!inLobby && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-keyshortcuts="C"
                  aria-label="Copy invite link"
                  onClick={() => {
                    void copyInvite(room.roomId);
                  }}
                >
                  <CopyIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Copy invite link
                <Kbd>C</Kbd>
              </TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-keyshortcuts="L"
                aria-label="Leave room"
                onClick={leave}
              >
                <LogOutIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Leave room
              <Kbd>L</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4 py-4">
        {room.error !== null && (
            <Alert variant="destructive">
              <AlertDescription>{room.error}</AlertDescription>
            </Alert>
          )}
          {hostGone && (
            <Alert variant="destructive">
              <AlertTitle>The host left</AlertTitle>
              <AlertDescription>
                Only the room&apos;s creator can run games. Start a new room to keep playing.
              </AlertDescription>
            </Alert>
          )}
          {hostMissing && (
            <Alert>
              <AlertTitle>Still looking for the host</AlertTitle>
              <AlertDescription>
                Check that the room code is right. Only the person who made the room can start games.
              </AlertDescription>
            </Alert>
          )}

        <div
          className={cn(
            'min-h-0 flex-1',
            room.match.phase === 'READY' || room.match.phase === 'RESULTS'
              ? 'flex flex-col overflow-hidden'
              : 'overflow-y-auto overscroll-contain',
          )}
        >
          <RoomBody room={room} />
        </div>
      </div>
      <RoomChat room={room} />
    </main>
  );
}

/** `#/:roomId`. Joins the room once the visitor has a name. */
export function RoomPage() {
  const { roomId = '' } = useParams();
  const parsed = parseRoomId(roomId);
  const [named, setNamed] = useState(() => getSavedName() !== '');

  useEffect(() => {
    if (parsed !== null && named) {
      void ensureRoom(roomId);
    }
  }, [roomId, parsed, named]);

  if (parsed === null) {
    return <Navigate to="/" replace />;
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
