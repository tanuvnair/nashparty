import { ReceiptTextIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { useKey } from '@/hooks/useKey';
import { shareReceipt } from '@/stage/shareCard';
import type { RoomSnapshot } from '@/stores/roomStore';

export function ShareReceiptButton({ room }: { room: RoomSnapshot }) {
  function share(): void {
    shareReceipt(room)
      .then((result) => {
        if (result === 'downloaded') {
          toast.add({ title: 'Receipt saved', type: 'success' });
        }
      })
      .catch((error: unknown) => {
        // Dismissing the native share sheet rejects with AbortError.
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          toast.add({ title: 'Could not share the receipt', type: 'error' });
        }
      });
  }
  useKey('s', share);

  return (
    <Button variant="outline" aria-keyshortcuts="S" onClick={share}>
      <ReceiptTextIcon data-icon="inline-start" />
      Damage receipt
      <Kbd>S</Kbd>
    </Button>
  );
}
