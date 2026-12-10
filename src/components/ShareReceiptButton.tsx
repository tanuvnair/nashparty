import { ReceiptTextIcon } from 'lucide-react';
import { toast } from 'sonner';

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
              toast.success('Receipt saved');
            }
          })
          .catch((error: unknown) => {
            // Dismissing the native share sheet rejects with AbortError.
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
              toast.error('Could not share the receipt');
            }
          });
      }}
    >
      <ReceiptTextIcon data-icon="inline-start" />
      Betrayal receipt
    </Button>
  );
}
