import { Button } from '@/components/ui/button';
import { sendEmote } from '@/stores/roomStore';
import { EMOTE_IDS, type EmoteId } from '@/types/game';

const GLYPH: Record<EmoteId, string> = {
  skull: '💀',
  clown: '🤡',
  fire: '🔥',
  eyes: '👀',
};

const LABEL: Record<EmoteId, string> = {
  skull: 'Skull',
  clown: 'Clown',
  fire: 'Fire',
  eyes: 'Eyes',
};

/** Four quick reactions. Each one bursts out of your pawn. */
export function EmoteBar() {
  return (
    <div className="flex justify-center gap-2" role="group" aria-label="Reactions">
      {EMOTE_IDS.map((id) => (
        <Button
          key={id}
          type="button"
          variant="secondary"
          size="icon"
          className="size-11"
          aria-label={`React with ${LABEL[id]}`}
          onClick={() => {
            sendEmote(id);
          }}
        >
          {GLYPH[id]}
        </Button>
      ))}
    </div>
  );
}
