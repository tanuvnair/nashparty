import { CopyIcon, Share2Icon } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from '@/components/ui/toast';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { shortcutBlocked, useKey } from '@/hooks/useKey';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { GAME_META } from '@/games/resolvers';
import { formatRoomCode } from '@/network/p2p';
import { cue } from '@/stage/feedback';
import { addBots, removeBots, startGame, startGauntlet, type RoomSnapshot } from '@/stores/roomStore';
import { GAME_IDS, type GameId } from '@/types/game';

export function inviteUrl(roomId: string): string {
  return `${window.location.origin}${window.location.pathname}#/${roomId}`;
}

export async function copyInvite(roomId: string) {
  await navigator.clipboard.writeText(inviteUrl(roomId));
  toast.add({ title: 'Invite link copied', type: 'success' });
}

async function shareInvite(roomId: string, code: string) {
  await navigator.share({
    title: 'nashparty',
    text: `Join my room ${formatRoomCode(code)} on nashparty`,
    url: inviteUrl(roomId),
  });
}

function canStart(room: RoomSnapshot, id: GameId): boolean {
  return room.players.length >= GAME_META[id].minPlayers && room.hostPresent;
}

function canPlay(room: RoomSnapshot): boolean {
  return room.players.length >= 2 && room.hostPresent;
}

function tagVariant(tag: string): 'crimson' | 'cobalt' | 'gold' {
  if (tag === 'PANIC') {
    return 'crimson';
  }
  if (tag === 'BLUFF') {
    return 'cobalt';
  }
  return 'gold';
}

export function Lobby({ room }: { room: RoomSnapshot }) {
  const canShare = 'share' in navigator;
  const leaderboard = room.players
    .map((player) => ({ player, score: room.scores[player.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  const hasScores = Object.keys(room.match.scoresBefore).length > 0;

  useKey('s', () => {
    void shareInvite(room.roomId, room.code);
  }, canShare);
  useKey('g', () => {
    cue('select');
    startGauntlet();
  }, room.isHost && canPlay(room));
  const botsSeated = room.match.bots.length > 0;
  useKey('b', () => {
    cue('select');
    if (botsSeated) {
      removeBots();
    } else {
      addBots();
    }
  }, room.isHost);

  useEffect(() => {
    if (!room.isHost) {
      return undefined;
    }
    function onKey(event: KeyboardEvent) {
      if (event.repeat || shortcutBlocked(event)) {
        return;
      }
      const index = Number(event.key) - 1;
      const id = GAME_IDS[index];
      if (id === undefined || !canStart(room, id)) {
        return;
      }
      event.preventDefault();
      cue('select');
      startGame(id);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [room]);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Room code</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center font-mono text-5xl font-semibold tracking-widest text-glow-gold sm:text-6xl">
            {formatRoomCode(room.code)}
          </div>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              variant="secondary"
              aria-keyshortcuts="C"
              aria-label="Copy invite link"
              onClick={() => {
                void copyInvite(room.roomId);
              }}
            >
              <CopyIcon data-icon="inline-start" />
              Copy invite link
              <Kbd>C</Kbd>
            </Button>
            {canShare && (
              <Button
                variant="secondary"
                aria-keyshortcuts="S"
                aria-label="Share invite"
                onClick={() => {
                  void shareInvite(room.roomId, room.code);
                }}
              >
                <Share2Icon data-icon="inline-start" />
                Share
                <Kbd>S</Kbd>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Who&apos;s here</h2>
        <ul className="flex flex-wrap gap-2">
          {room.players.map((player) => (
            <li
              key={player.id}
              className="flex items-center gap-2 rounded-full bg-muted py-1 pr-3 pl-1"
            >
              <PlayerAvatar player={player} size="sm" />
              <span className="max-w-32 truncate text-sm">
                {player.name}
                {player.isSelf && <span className="text-muted-foreground"> (you)</span>}
              </span>
              {player.isHost && <Badge variant="gold">Host</Badge>}
              {player.isBot && <Badge variant="secondary">Bot</Badge>}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">What are we playing?</h2>
          {!room.isHost && (
            <p className="text-sm text-muted-foreground">The host picks. Heckle them.</p>
          )}
        </div>
        {room.isHost && (
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              disabled={!canPlay(room)}
              aria-keyshortcuts="G"
              onClick={() => {
                cue('select');
                startGauntlet();
              }}
            >
              Start 5-round gauntlet
              <Kbd>G</Kbd>
            </Button>
            {botsSeated ? (
              <Button
                variant="secondary"
                aria-keyshortcuts="B"
                onClick={() => {
                  cue('select');
                  removeBots();
                }}
              >
                Remove bots
                <Kbd>B</Kbd>
              </Button>
            ) : (
              <Button
                variant="secondary"
                aria-keyshortcuts="B"
                onClick={() => {
                  cue('select');
                  addBots();
                }}
              >
                Add bots
                <Kbd>B</Kbd>
              </Button>
            )}
          </div>
        )}
        <div className="grid animate-rise grid-cols-1 gap-2 sm:grid-cols-2">
          {GAME_IDS.map((id, index) => {
            const meta = GAME_META[id];
            const enough = room.players.length >= meta.minPlayers;
            const body = (
              <>
                <span className="flex w-full items-baseline justify-between gap-2">
                  <span className="font-semibold">{meta.title}</span>
                  {room.isHost && <Kbd>{index + 1}</Kbd>}
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant={tagVariant(meta.tag)}>
                    {meta.tag}
                  </Badge>
                  <span className="text-sm text-muted-foreground">{meta.hook}</span>
                </span>
                {room.isHost && !enough && (
                  <span className="text-sm text-gold-soft">Needs {meta.minPlayers} people</span>
                )}
              </>
            );
            const className =
              'glass flex h-full min-h-24 flex-col items-start gap-1 rounded-xl px-4 py-3 text-left outline-none';
            if (!room.isHost) {
              return (
                <div key={id} className={className}>
                  {body}
                </div>
              );
            }
            return (
              <button
                key={id}
                type="button"
                className={`${className} transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50`}
                disabled={!enough || !room.hostPresent}
                aria-keyshortcuts={String(index + 1)}
                aria-label={`Play ${meta.title}`}
                onClick={() => {
                  cue('select');
                  startGame(id);
                }}
              >
                {body}
              </button>
            );
          })}
        </div>
      </section>

      {hasScores && (
        <Card>
          <CardHeader>
            <CardTitle>Scores</CardTitle>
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
