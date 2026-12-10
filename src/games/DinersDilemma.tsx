import { ChoicePicker } from '@/components/game/ChoicePicker';
import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';

export function DinersDilemma({ room }: GameViewProps) {
  return (
    <GameFrame room={room}>
      <CommitGameBody
        room={room}
        picker={
          <ChoicePicker
            room={room}
            prompt="The whole bill is split equally. Your score is enjoyment minus your share."
            options={[
              { value: 'SALAD', label: 'SALAD', caption: '+15 for $4', variant: 'cobalt' },
              { value: 'STEAK', label: 'STEAK', caption: '+35 for $28', variant: 'crimson' },
            ]}
          />
        }
      />
    </GameFrame>
  );
}
