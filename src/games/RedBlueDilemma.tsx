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
            prompt="Red is a guaranteed 10. Blue is 25 only if at least half the room goes Blue."
            options={[
              { value: 'RED', label: 'RED', caption: '+10 safe', variant: 'crimson' },
              { value: 'BLUE', label: 'BLUE', caption: '+25 if half', variant: 'cobalt' },
            ]}
          />
        }
      />
    </GameFrame>
  );
}
