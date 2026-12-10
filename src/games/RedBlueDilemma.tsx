import { ChoicePicker } from '@/components/game/ChoicePicker';
import { CommitGameBody } from '@/components/game/CommitGameBody';
import { GameFrame, type GameViewProps } from '@/components/game/GameFrame';

export function RedBlueDilemma({ room }: GameViewProps) {
  return (
    <GameFrame room={room}>
      <CommitGameBody
        room={room}
        picker={
          <ChoicePicker
            room={room}
            prompt="Red walks. Blue only pays if half the room jumps with you."
            options={[
              { value: 'RED', label: 'Red', caption: 'Safe 10', variant: 'crimson' },
              { value: 'BLUE', label: 'Blue', caption: '25 if half join', variant: 'cobalt' },
            ]}
          />
        }
      />
    </GameFrame>
  );
}
