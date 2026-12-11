import { useEffect, useState } from 'react';

import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { judgeWord, mightBeValidLater } from '@/games/resolvers/categories';
import { bombHeat } from '@/games/resolvers/passTheBomb';
import { nameOf } from '@/lib/format';
import { tensionBeat } from '@/stage/feedback';
import { getHostNow, passBomb, sendDraft } from '@/stores/roomStore';

export function PassTheBomb({ room }: GameViewProps) {
  const live = room.match.live?.kind === 'bomb' ? room.match.live : null;
  const [word, setWord] = useState('');
  const [localReason, setLocalReason] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const seated = room.match.roster.includes(room.selfId);
  const holding = live !== null && live.holder === room.selfId;
  const holderName = live === null ? 'Someone' : nameOf(room.players, live.holder);
  const reason = dirty ? localReason : (holding ? live?.reject?.reason ?? localReason : localReason);

  useEffect(() => {
    if (!holding) {
      return undefined;
    }
    const handle = window.setTimeout(() => {
      sendDraft(word);
    }, 100);
    return () => {
      window.clearTimeout(handle);
    };
  }, [holding, word]);

  useEffect(() => {
    if (live === null) {
      return undefined;
    }
    let timer = 0;
    const beat = () => {
      const heat = bombHeat(getHostNow() - live.heldAt);
      tensionBeat(heat, holding);
      timer = window.setTimeout(beat, 920 - heat * 680);
    };
    beat();
    return () => {
      window.clearTimeout(timer);
    };
  }, [holding, live]);

  function send(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (live === null || !holding) {
      return;
    }
    const judged = judgeWord(live.category, word, live.used);
    if (!judged.ok) {
      if (mightBeValidLater(live.category, word, live.used)) {
        // The word list is still downloading. The host has the final say.
        setLocalReason(null);
        setDirty(false);
        setWord('');
        passBomb(word.trim().toLowerCase());
        return;
      }
      setLocalReason(judged.reason);
      return;
    }
    setLocalReason(null);
    setDirty(false);
    setWord('');
    passBomb(judged.normal);
  }

  return (
    <GameFrame room={room} hint="Holding the bomb? Type a word that fits the topic and pass it on.">
      {live === null ? (
        <p className="text-sm text-muted-foreground">The bomb is still being lit.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-center text-2xl font-semibold text-balance">{live.prompt}</p>
          {holding ? (
            <form className="flex flex-col gap-3" onSubmit={send}>
              <Input
                value={word}
                autoFocus
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                aria-label="Your word"
                aria-describedby={reason !== null ? 'bomb-reason' : undefined}
                placeholder="Type it and pass"
                aria-invalid={reason !== null}
                onChange={(event) => {
                  setWord(event.target.value);
                  setDirty(true);
                  setLocalReason(null);
                }}
              />
              {reason !== null && (
                <p id="bomb-reason" role="alert" className="text-sm text-crimson-soft">
                  {reason}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                className="h-12"
                aria-keyshortcuts="Enter"
                disabled={word.trim() === ''}
              >
                Pass
                <Kbd>Enter</Kbd>
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-center text-sm text-muted-foreground text-balance">
                {holderName} is holding it. Yell something useful.
              </p>
              {room.drafts[live.holder] !== undefined && room.drafts[live.holder] !== '' && (
                <p className="text-center font-mono text-2xl" aria-live="polite">
                  {room.drafts[live.holder]}
                </p>
              )}
            </div>
          )}
          {live.used.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Already said: {live.used.join(', ')}
            </p>
          )}
          {!seated && <p className="text-sm text-muted-foreground">You're just watching this one.</p>}
        </div>
      )}
    </GameFrame>
  );
}
