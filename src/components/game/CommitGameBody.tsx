import type { ReactNode } from 'react';

import { LockStatus } from '@/components/game/LockStatus';
import { RevealPanel } from '@/components/game/RevealPanel';
import type { RoomSnapshot } from '@/stores/roomStore';

interface CommitGameBodyProps {
  room: RoomSnapshot;
  /** The input UI shown during the commit phase. */
  picker: ReactNode;
}

/** Commit phase shows the picker and lock status. Reveal shows verification. */
export function CommitGameBody({ room, picker }: CommitGameBodyProps) {
  if (room.match.phase === 'REVEAL') {
    return <RevealPanel room={room} />;
  }
  return (
    <>
      {picker}
      <LockStatus room={room} />
    </>
  );
}
