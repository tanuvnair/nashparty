import { ChoicePicker } from '@/components/game/ChoicePicker';
import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';
import { nameOf } from '@/lib/format';

export function SplitOrSteal({ room }: GameViewProps) {
  const pair = room.match.pairs.find(([a, b]) => a === room.selfId || b === room.selfId);
  const partnerId = pair === undefined ? null : pair[0] === room.selfId ? pair[1] : pair[0];

  const prompt =
    pair === undefined ? null : partnerId === null ? (
      'No partner this round. Sit this one out.'
    ) : (
      <>
        You and <strong>{nameOf(room.players, partnerId)}</strong>, one pile of 40.
      </>
    );

  return (
    <GameFrame room={room}>
      <CommitGameBody
        room={room}
        picker={
          partnerId === null && pair !== undefined ? (
            <p className="text-sm text-muted-foreground">{prompt}</p>
          ) : (
            <ChoicePicker
              room={room}
              prompt={prompt}
              options={[
                { value: 'SPLIT', label: 'Split', caption: 'Share the 40', variant: 'gold' },
                { value: 'STEAL', label: 'Steal', caption: 'Try for all of it', variant: 'crimson' },
              ]}
            />
          )
        }
      />
    </GameFrame>
  );
}
