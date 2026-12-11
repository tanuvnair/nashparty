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
    <div
      className="mx-auto flex w-full max-w-sm items-center justify-between in-data-[slot=card]:px-(--card-spacing) in-data-[slot=card]:pb-(--card-spacing)"
      role="group"
      aria-label="Reactions"
    >
      {EMOTE_IDS.map((id) => (
        <Button
          key={id}
          type="button"
          variant="secondary"
          size="icon"
          aria-label={`React with ${LABEL[id]}`}
          onClick={() => {
            sendEmote(id);
          }}
        >
          <span className="text-lg leading-none">{GLYPH[id]}</span>
        </Button>
      ))}
    </div>
  );
}
