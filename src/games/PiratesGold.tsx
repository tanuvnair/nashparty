import { ScrollTextIcon } from 'lucide-react';
import { useState } from 'react';

import { ChoicePicker } from '@/components/game/ChoicePicker';
import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { PirateHistory } from '@/components/game/PirateHistory';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Slider } from '@/components/ui/slider';
import { useKey } from '@/hooks/useKey';
import { defaultProposal, PIRATE_COINS } from '@/games/resolvers/piratesGold';
import { nameOf } from '@/lib/format';
import { cue } from '@/stage/feedback';
import { setDraft } from '@/stage/hints';
import { submitProposal, type RoomSnapshot } from '@/stores/roomStore';
import type { PirateState } from '@/types/game';

function CrewList({ room, pirates }: { room: RoomSnapshot; pirates: PirateState }) {
  return (
    <ol className="flex flex-col gap-2">
      {pirates.alive.map((id, index) => {
        const player = room.players.find((p) => p.id === id);
        return (
          <li key={id} className="flex items-center gap-3 text-sm">
            <span className="w-5 font-mono tabular-nums text-muted-foreground">{index + 1}</span>
            {player !== undefined && <PlayerAvatar player={player} size="sm" />}
            <span className="flex-1 truncate">{nameOf(room.players, id)}</span>
            {index === 0 && <Badge variant="gold">Captain</Badge>}
          </li>
        );
      })}
    </ol>
  );
}

function Draft({ room, pirates }: { room: RoomSnapshot; pirates: PirateState }) {
  const captain = pirates.alive[0] ?? '';
  const others = pirates.alive.slice(1);
  const [offers, setOffers] = useState<Record<string, number>>(() => {
    const base = defaultProposal(pirates.alive);
    return Object.fromEntries(others.map((id) => [id, base[id] ?? 0]));
  });

  const given = Object.values(offers).reduce((sum, n) => sum + n, 0);
  const mine = PIRATE_COINS - given;

  function update(id: string, value: number) {
    const rest = given - (offers[id] ?? 0);
    const clamped = Math.min(value, PIRATE_COINS - rest);
    const next = { ...offers, [id]: clamped };
    setOffers(next);
    setDraft({ ...next, [captain]: PIRATE_COINS - rest - clamped });
  }

  function send() {
    cue('lock');
    submitProposal({ ...offers, [captain]: mine });
  }

  useKey('Enter', send);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        You're captain. Offer a cut. If half the crew says yes, you keep the rest. If they say no, you walk.
      </p>
      <ul className="flex flex-col gap-4">
        {others.map((id) => (
          <li key={id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-sm">
              <span>{nameOf(room.players, id)}</span>
              <span className="font-mono tabular-nums">{offers[id] ?? 0}</span>
            </div>
            <Slider
              min={0}
              max={PIRATE_COINS}
              step={1}
              value={[offers[id] ?? 0]}
              aria-label={`Coins for ${nameOf(room.players, id)}`}
              onValueChange={([value]) => {
                update(id, value ?? 0);
              }}
            />
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between text-sm">
        <span>You keep</span>
        <span className="font-mono text-xl font-semibold tabular-nums text-glow-gold">{mine}</span>
      </div>
      <Button aria-keyshortcuts="Enter" size="lg" onClick={send}>
        <ScrollTextIcon data-icon="inline-start" />
        Put it to a vote
        <Kbd>Enter</Kbd>
      </Button>
    </div>
  );
}

function Proposal({ room, pirates }: { room: RoomSnapshot; pirates: PirateState }) {
  const proposal = pirates.proposal;
  if (proposal === null) {
    return null;
  }
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {pirates.alive.map((id) => (
        <li key={id} className="flex items-center justify-between">
          <span>{nameOf(room.players, id)}</span>
          <span className="font-mono tabular-nums">{proposal[id] ?? 0} coins</span>
        </li>
      ))}
    </ul>
  );
}

export function PiratesGold({ room }: GameViewProps) {
  const pirates = room.match.pirates;
  if (pirates === null) {
    return null;
  }
  const { phase } = room.match;
  const captain = pirates.alive[0];
  const alive = pirates.alive.includes(room.selfId);

  let body;
  if (phase === 'PROPOSE') {
    body =
      captain === room.selfId ? (
        <Draft key={room.match.round} room={room} pirates={pirates} />
      ) : (
        <>
          <p className="animate-pulse-soft text-sm text-muted-foreground">
            Captain {captain === undefined ? '' : nameOf(room.players, captain)} is drafting a
            split of {PIRATE_COINS} coins.
          </p>
          <CrewList room={room} pirates={pirates} />
        </>
      );
  } else {
    body = (
      <CommitGameBody
        room={room}
        picker={
          <>
            <Proposal room={room} pirates={pirates} />
            {alive ? (
              <ChoicePicker
                room={room}
                options={[
                  { value: 'YES', label: 'Take it', variant: 'gold' },
                  { value: 'NO', label: 'Walk them', variant: 'crimson' },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                You walked. Watch the rest of them fight over the coins.
              </p>
            )}
          </>
        }
      />
    );
  }

  return (
    <GameFrame room={room} hint={null}>
      {body}
      <PirateHistory history={pirates.history} players={room.players} />
    </GameFrame>
  );
}
