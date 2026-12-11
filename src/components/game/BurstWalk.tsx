import { describeBurst } from '@/games/resolvers/overclock';
import { nameOf } from '@/lib/format';
import type { RoomSnapshot } from '@/stores/roomStore';

/** The shove order, then each add in that order once the bids are public. */
export function BurstWalk({ room }: { room: RoomSnapshot }) {
  const live = room.match.live?.kind === 'reactor' ? room.match.live : null;
  if (live === null) {
    return null;
  }
  const settled = room.match.phase === 'DRUM' || room.match.phase === 'RESULTS';
  const last = live.dumps[live.dumps.length - 1];
  const order = settled && last !== undefined ? last.order : live.order;
  const adds = settled && last !== undefined ? last.adds : null;
  if (order.length === 0) {
    return null;
  }

  if (adds === null) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">This burst lands in this order</p>
        <ol className="flex flex-col gap-1">
          {order.map((id, index) => {
            const move = room.reveals[id]?.move;
            const shown = move === 1 || move === 5 || move === 10 ? `+${move}` : null;
            return (
              <li key={id} className="flex items-center justify-between text-sm">
                <span className="truncate">
                  {index + 1}. {nameOf(room.players, id)}
                </span>
                {shown !== null && <span className="font-mono tabular-nums">{shown}</span>}
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  const previous = live.dumps.slice(0, -1).reduce((sum, dump) => {
    return sum + dump.order.reduce((inner, id) => inner + (dump.adds[id] ?? 0), 0);
  }, 0);
  const steps = describeBurst(order, adds, previous, live.cap);

  return (
    <div className="flex flex-col gap-2 text-left">
      <p className="text-sm font-medium">Landed in this order</p>
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => (
          <li key={step.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate">
              {index + 1}. {nameOf(room.players, step.id)}
              {step.crossed ? ' pushed it over' : ''}
              {!step.landed && !step.crossed ? ' never landed' : ''}
            </span>
            <span className="font-mono tabular-nums">
              +{step.add}
              {step.landed ? ` → ${step.total}` : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
