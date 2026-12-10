import { ReceiptTextIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Button } from '@/components/ui/button';
import { shareReceipt } from '@/stage/shareCard';
import type { RoomSnapshot } from '@/stores/roomStore';

export function ShareReceiptButton({ room }: { room: RoomSnapshot }) {
  return (
    <Button
      variant="outline"
      onClick={() => {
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
      }}
    >
      <ReceiptTextIcon data-icon="inline-start" />
      Betrayal receipt
    </Button>
  );
}
