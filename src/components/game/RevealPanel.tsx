import { LockStatus } from '@/components/game/LockStatus';
import type { RoomSnapshot } from '@/stores/roomStore';

/** Shown while moves are being revealed and re-hashed by every peer. */
export function RevealPanel({ room }: { room: RoomSnapshot }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="animate-pulse-soft text-sm text-muted-foreground">
        Hands open. Checking nobody swapped their answer.
      </p>
      <LockStatus room={room} />
    </div>
  );
}
