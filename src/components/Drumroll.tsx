import { BurstWalk } from '@/components/game/BurstWalk';
import { Badge } from '@/components/ui/badge';
import { GAME_META } from '@/games/resolvers';
import type { RoomSnapshot } from '@/stores/roomStore';

/** The hold between "locked" and the scoreboard. The stage and the riser do the rest. */
export function Drumroll({ room }: { room: RoomSnapshot }) {
  const game = room.match.game;
  const title = game === null ? 'Results' : GAME_META[game].title;
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <Badge variant="gold">Hold on</Badge>
      <h2 className="text-3xl font-semibold text-balance">{title}</h2>
      <p className="text-sm text-muted-foreground">Every lock is in.</p>
      <BurstWalk room={room} />
    </div>
  );
}
