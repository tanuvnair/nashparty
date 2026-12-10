import { CopyIcon, PlayIcon, Share2Icon } from 'lucide-react';
import { toast } from 'sonner';

import { PlayerAvatar } from '@/components/PlayerAvatar';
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
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GAME_META } from '@/games/resolvers';
import { cue } from '@/stage/feedback';
import { startGame, type RoomSnapshot } from '@/stores/roomStore';
import { GAME_IDS } from '@/types/game';

export function inviteUrl(roomId: string): string {
  return `${window.location.origin}${window.location.pathname}#/${roomId}`;
}

async function copyInvite(roomId: string) {
  await navigator.clipboard.writeText(inviteUrl(roomId));
  toast.success('Invite link copied');
}

async function shareInvite(roomId: string, code: string) {
  await navigator.share({
    title: 'nash.party',
    text: `Join my room ${code} on nash.party`,
    url: inviteUrl(roomId),
  });
}

export function Lobby({ room }: { room: RoomSnapshot }) {
  const canShare = 'share' in navigator;
  const leaderboard = room.players
    .map((player) => ({ player, score: room.scores[player.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  const hasScores = Object.keys(room.match.scoresBefore).length > 0;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Room code</CardTitle>
          <CardDescription>
            Send friends the invite link. It carries the host&apos;s key, so nobody can fake the
            host.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center font-mono text-6xl font-semibold tracking-widest text-glow-gold">
            {room.code}
          </div>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              variant="secondary"
              onClick={() => {
                void copyInvite(room.roomId);
              }}
            >
              <CopyIcon data-icon="inline-start" />
              Copy invite link
            </Button>
            {canShare && (
              <Button
                variant="secondary"
                aria-label="Share invite"
                onClick={() => {
                  void shareInvite(room.roomId, room.code);
                }}
              >
                <Share2Icon data-icon="inline-start" />
                Share
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Players</CardTitle>
          <CardAction>
            <Badge variant="secondary">{room.players.length}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-3">
            {room.players.map((player) => (
              <li key={player.id} className="flex animate-pop items-center gap-3">
                <PlayerAvatar player={player} />
                <span className="flex-1 truncate">
                  {player.name}
                  {player.isSelf && <span className="text-muted-foreground"> (you)</span>}
                </span>
                {player.isHost && <Badge variant="gold">Host</Badge>}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pick a game</CardTitle>
          <CardDescription>
            {room.isHost
              ? 'You are the host. Choose what the room plays.'
              : 'The host chooses the next game.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {GAME_IDS.map((id, index) => {
            const meta = GAME_META[id];
            const enough = room.players.length >= meta.minPlayers;
            return (
              <div key={id} className="flex flex-col gap-3">
                {index > 0 && <Separator />}
                <div className="flex items-start gap-3">
                  <div className="flex flex-1 flex-col gap-1">
                    <span className="font-medium">{meta.title}</span>
                    <Badge variant="outline">{meta.principle}</Badge>
                    <p className="text-sm text-muted-foreground">{meta.blurb}</p>
                  </div>
                  {room.isHost && (
                    <Button
                      disabled={!enough || !room.hostPresent}
                      aria-label={`Play ${meta.title}`}
                      onClick={() => {
                        cue('select');
                        startGame(id);
                      }}
                    >
                      <PlayIcon data-icon="inline-start" />
                      Play
                    </Button>
                  )}
                </div>
                {room.isHost && !enough && (
                  <p className="text-sm text-muted-foreground">
                    Needs at least {meta.minPlayers} players.
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {hasScores && (
        <Card>
          <CardHeader>
            <CardTitle>Leaderboard</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Player</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaderboard.map(({ player, score }) => (
                  <TableRow key={player.id}>
                    <TableCell>{player.name}</TableCell>
                    <TableCell className="text-right">
                      <span className="font-mono tabular-nums">{score}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
