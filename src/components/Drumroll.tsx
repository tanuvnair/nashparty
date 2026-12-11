import { BurstWalk } from '@/components/game/BurstWalk';
import { GAME_META } from '@/games/resolvers';
import type { RoomSnapshot } from '@/stores/roomStore';

/** The hold between "locked" and the scoreboard. The stage and the riser do the rest. */
export function Drumroll({ room }: { room: RoomSnapshot }) {
  const game = room.match.game;
  const title = game === null ? 'Results' : GAME_META[game].title;
  return (
    <div className="flex flex-col gap-4 text-center">
      <p className="text-sm font-medium tracking-wide text-gold-soft uppercase">Hold on</p>
      <h2 className="text-3xl font-semibold text-balance">{title}</h2>
      <p className="text-sm text-muted-foreground">Every lock is in.</p>
      <BurstWalk room={room} />
    </div>
  );
}
