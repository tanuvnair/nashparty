import { RotateCcwIcon, DoorOpenIcon } from 'lucide-react';

import { BurstWalk } from '@/components/game/BurstWalk';
import { Flip } from '@/components/Spring';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShareReceiptButton } from '@/components/ShareReceiptButton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GAME_META } from '@/games/resolvers';
import { awardTitles } from '@/games/superlatives';
import { useKey } from '@/hooks/useKey';
import { nameOf, signed } from '@/lib/format';
import { rematch, returnToLobby, type RoomSnapshot } from '@/stores/roomStore';
import type { Move } from '@/types/game';

const MOVE_LABEL: Record<string, string> = {
  RED: 'Red',
  BLUE: 'Blue',
};

function describeMove(move: Move | null | undefined): string {
  if (move === null || move === undefined) {
    return '-';
  }
  return typeof move === 'number' ? String(move) : (MOVE_LABEL[move] ?? move);
}

/** Round breakdown plus the cumulative leaderboard. */
export function Scoreboard({ room }: { room: RoomSnapshot }) {
  const { match, results } = room;
  const showing = results !== null && match.game !== null && room.isHost && match.gauntlet === null;
  useKey('r', rematch, showing);
  useKey('Escape', returnToLobby, showing);
  if (results === null || match.game === null) {
    return null;
  }
  const { outcome, moves } = results;
  const meta = GAME_META[match.game];
  const showMoves = meta.mode === 'commit';
  const gauntlet = match.gauntlet;
  const finale = gauntlet !== null && gauntlet.index === 4;
  const titles = finale ? awardTitles(room.ledger) : [];

  const rows = match.roster
    .map((id) => ({
      id,
      player: room.players.find((p) => p.id === id),
      delta: outcome.deltas[id] ?? 0,
      total: room.scores[id] ?? 0,
    }))
    .sort((a, b) => b.delta - a.delta || b.total - a.total);
  const podium = [...rows].sort((a, b) => b.total - a.total).slice(0, 3);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Card className="min-h-0 flex-1">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <CardHeader>
            <CardTitle>{outcome.headline}</CardTitle>
            <CardDescription>
              {meta.title}
              {gauntlet !== null && finale && ' · Finale · 2× points'}
              {gauntlet !== null && !finale && ` · Round ${gauntlet.index + 1} of 5`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {results.tampered.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>Tampering detected</AlertTitle>
                <AlertDescription>
                  {results.tampered.map((id) => nameOf(room.players, id)).join(', ')} showed an answer
                  that did not match their lock. It does not count.
                </AlertDescription>
              </Alert>
            )}
            {(results.disputed || results.hostAltered.length > 0) && (
              <Alert variant="destructive">
                <AlertTitle>The host's numbers don't match</AlertTitle>
                <AlertDescription>
                  These scores were checked on your phone. They don't match what the host published.
                </AlertDescription>
              </Alert>
            )}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Player</TableHead>
                  {showMoves && <TableHead>Move</TableHead>}
                  <TableHead className="text-right">Round</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ id, player, delta, total }, index) => (
                  <TableRow key={id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {player !== undefined && <PlayerAvatar player={player} size="sm" />}
                        <span className="truncate">
                          {nameOf(room.players, id)}
                          {id === room.selfId && (
                            <span className="text-muted-foreground"> (you)</span>
                          )}
                        </span>
                      </div>
                    </TableCell>
                    {showMoves && (
                      <TableCell>
                        <Flip index={index}>{describeMove(moves[id])}</Flip>
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <Flip index={index + 1}>
                        <Badge variant={delta > 0 ? 'gold' : delta < 0 ? 'crimson' : 'secondary'}>
                          <span className="font-mono tabular-nums">{signed(delta)}</span>
                        </Badge>
                      </Flip>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono tabular-nums">{total}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {finale && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Podium</p>
                <ol className="flex flex-col gap-1">
                  {podium.map((row, index) => (
                    <li key={row.id} className="flex items-center justify-between text-sm">
                      <span>
                        {index + 1}. {nameOf(room.players, row.id)}
                      </span>
                      <span className="font-mono tabular-nums">{row.total}</span>
                    </li>
                  ))}
                </ol>
                {titles.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {titles.map((title) => (
                      <li key={title.id} className="text-sm">
                        <span className="font-semibold">{title.title}</span>
                        <span className="text-muted-foreground"> · {nameOf(room.players, title.playerId)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <BurstWalk room={room} />

            {outcome.notes[room.selfId] !== undefined && (
              <p className="text-sm text-muted-foreground">{outcome.notes[room.selfId]}</p>
            )}

            {gauntlet !== null && !finale && (
              <p role="status" className="text-center text-sm text-muted-foreground">
                Next round is starting.
              </p>
            )}
            {!room.isHost && gauntlet === null && (
              <p
                role="status"
                className="animate-pulse-soft text-center text-sm text-muted-foreground"
              >
                Waiting for the host to pick what&apos;s next.
              </p>
            )}
          </CardContent>
        </div>
        <CardFooter className="shrink-0">
          {room.isHost && gauntlet === null ? (
            <>
              <Button
                aria-keyshortcuts="R"
                onClick={() => {
                  rematch();
                }}
              >
                <RotateCcwIcon data-icon="inline-start" />
                Play again
                <Kbd>R</Kbd>
              </Button>
              <Button aria-keyshortcuts="Escape" variant="secondary" onClick={returnToLobby}>
                <DoorOpenIcon data-icon="inline-start" />
                Back to lobby
                <Kbd>Esc</Kbd>
              </Button>
            </>
          ) : room.isHost ? (
            <Button aria-keyshortcuts="Escape" variant="secondary" onClick={returnToLobby}>
              <DoorOpenIcon data-icon="inline-start" />
              Back to lobby
              <Kbd>Esc</Kbd>
            </Button>
          ) : null}
          <ShareReceiptButton room={room} />
        </CardFooter>
      </Card>
    </div>
  );
}
