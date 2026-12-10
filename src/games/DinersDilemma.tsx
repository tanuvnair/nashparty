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
            prompt="You all split whatever gets ordered."
            options={[
              { value: 'SALAD', label: 'Salad', caption: 'Cheap and fine', variant: 'cobalt' },
              { value: 'STEAK', label: 'Steak', caption: 'Showy and pricey', variant: 'crimson' },
            ]}
          />
        }
      />
    </GameFrame>
  );
}
