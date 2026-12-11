import { ArrowLeftIcon, CheckIcon, PlayIcon } from 'lucide-react';

import { PlayerAvatar } from '@/components/PlayerAvatar';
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
import { Kbd } from '@/components/ui/kbd';
import { Progress } from '@/components/ui/progress';
import { GAME_META } from '@/games/resolvers';
import { useKey } from '@/hooks/useKey';
import { readyNeeded } from '@/network/host';
import { cue } from '@/stage/feedback';
import { beginNow, returnToLobby, setReady, type RoomSnapshot } from '@/stores/roomStore';

/**
 * The screen between picking a game and playing it. Players read how the game
 * works, then mark themselves ready. No clock runs until enough of them have.
 */
export function ReadyScreen({ room }: { room: RoomSnapshot }) {
  const { match } = room;
  const meta = match.game === null ? null : GAME_META[match.game];
  const present = room.players.length;
  const readyIds = new Set(match.ready);
  const readyCount = room.players.filter((player) => readyIds.has(player.id)).length;
  const needed = readyNeeded(match.readyPercent, present);
  const humans = room.players.filter((player) => !player.isBot);
  const humanReady = humans.filter((player) => readyIds.has(player.id)).length;
  const humanNeeded = readyNeeded(match.readyPercent, humans.length);
  const iAmReady = readyIds.has(room.selfId);
  const enoughPlayers = meta !== null && present >= meta.minPlayers;

  function toggle(): void {
    cue(iAmReady ? 'select' : 'lock');
    setReady(!iAmReady);
  }

  useKey('Enter', toggle);
  useKey('s', beginNow, room.isHost && enoughPlayers);
  useKey('Escape', returnToLobby, room.isHost);

  if (meta === null) {
    return null;
  }

  const waitingFor = Math.max(humanNeeded - humanReady, needed - readyCount);
  const status = !enoughPlayers
    ? `Waiting for more players. ${meta.title} needs ${meta.minPlayers}.`
    : waitingFor > 0
      ? `Waiting for ${waitingFor} more to be ready.`
      : 'Everyone we need is ready. Starting.';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Card className="min-h-0 flex-1">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <CardHeader>
            <CardTitle>{meta.title}</CardTitle>
            <CardDescription>Read how it works, then tap ready. The clock starts after.</CardDescription>
            <CardAction>
              <Badge variant="gold">Get ready</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col gap-3">
              {meta.steps.map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs tabular-nums">
                    {index + 1}
                  </span>
                  <p className="text-base text-pretty">{step}</p>
                </li>
              ))}
            </ol>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Progress
                  aria-label="How many players are ready"
                  value={present === 0 ? 0 : (readyCount / present) * 100}
                />
                <span className="font-mono text-sm tabular-nums text-muted-foreground">
                  {readyCount}/{present}
                </span>
              </div>
              <p role="status" className="text-sm text-muted-foreground">
                {status} Starts at {match.readyPercent}% ready ({needed} of {present}).
              </p>
              <ul className="flex flex-col gap-2">
                {room.players.map((player) => (
                  <li key={player.id} className="flex items-center gap-3">
                    <PlayerAvatar player={player} size="sm" />
                    <span className="flex-1 truncate text-sm">
                      {player.name}
                      {player.isSelf && <span className="text-muted-foreground"> (you)</span>}
                    </span>
                    <Badge variant={readyIds.has(player.id) ? 'gold' : 'secondary'}>
                      {readyIds.has(player.id) ? 'Ready' : 'Not ready'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </div>
        <CardFooter className="shrink-0">
          <Button
            size="lg"
            className="flex-1"
            variant={iAmReady ? 'outline' : 'default'}
            aria-pressed={iAmReady}
            aria-keyshortcuts="Enter"
            onClick={toggle}
          >
            {iAmReady ? (
              'I am not ready'
            ) : (
              <>
                <CheckIcon data-icon="inline-start" />
                I am ready
              </>
            )}
            <Kbd>Enter</Kbd>
          </Button>
          {room.isHost && (
            <>
              <Button
                variant="secondary"
                aria-keyshortcuts="S"
                disabled={!enoughPlayers}
                onClick={() => {
                  beginNow();
                }}
              >
                <PlayIcon data-icon="inline-start" />
                Start now
                <Kbd>S</Kbd>
              </Button>
              <Button variant="ghost" aria-keyshortcuts="Escape" onClick={returnToLobby}>
                <ArrowLeftIcon data-icon="inline-start" />
                Back
                <Kbd>Esc</Kbd>
              </Button>
            </>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
