import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { activeParticipants } from '@/games/resolvers';
import type { RoomSnapshot } from '@/stores/roomStore';

type LockState = 'waiting' | 'locked' | 'checking' | 'verified' | 'tampered' | 'forfeited';

const LABEL: Record<LockState, string> = {
  waiting: 'Deciding',
  locked: 'Locked',
  checking: 'Checking',
  verified: 'Good',
  tampered: 'No match',
  forfeited: 'Sat out',
};

const VARIANT: Record<LockState, 'secondary' | 'gold' | 'cobalt' | 'crimson'> = {
  waiting: 'secondary',
  locked: 'gold',
  checking: 'cobalt',
  verified: 'cobalt',
  tampered: 'crimson',
  forfeited: 'crimson',
};

function stateOf(room: RoomSnapshot, id: string): LockState {
  const { match } = room;
  if (match.forfeited.includes(id)) {
    return 'forfeited';
  }
  // Bots have no commit channel. The host plays their seat.
  if (match.bots.some((bot) => bot.id === id)) {
    return match.phase === 'COMMIT' ? 'locked' : 'verified';
  }
  if (match.phase === 'REVEAL') {
    if (room.reveals[id] === undefined) {
      return 'locked';
    }
    const ok = room.verified[id];
    return ok === undefined ? 'checking' : ok ? 'verified' : 'tampered';
  }
  return room.commits[id] === undefined ? 'waiting' : 'locked';
}

/** Who has locked in, and (after the reveal) whose hash checked out. */
export function LockStatus({ room }: { room: RoomSnapshot }) {
  const participants = activeParticipants(room.match);
  const rows = participants.flatMap((id) => {
    const player = room.players.find((p) => p.id === id);
    return player === undefined ? [] : [{ player, state: stateOf(room, id) }];
  });
  const done = rows.filter((r) => r.state !== 'waiting').length;
  const total = Math.max(rows.length, 1);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Progress aria-label="How many players have locked in" value={(done / total) * 100} />
        <span
          role="status"
          className="font-mono text-sm tabular-nums text-muted-foreground"
        >
          {done}/{rows.length}
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map(({ player, state }) => (
          <li key={player.id} className="flex items-center gap-3">
            <PlayerAvatar player={player} size="sm" />
            <span className="flex-1 truncate text-sm">
              {player.name}
              {player.isSelf && <span className="text-muted-foreground"> (you)</span>}
            </span>
            <Badge variant={VARIANT[state]}>{LABEL[state]}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
