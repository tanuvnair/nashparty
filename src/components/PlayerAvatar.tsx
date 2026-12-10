import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { Player } from '@/types/game';

interface PlayerAvatarProps {
  player: Pick<Player, 'name' | 'hue'>;
  size?: 'default' | 'sm' | 'lg';
}

export function PlayerAvatar({ player, size = 'default' }: PlayerAvatarProps) {
  const initial = player.name.trim().charAt(0).toUpperCase() || '?';
  return (
    <Avatar size={size}>
      <AvatarFallback hue={player.hue}>{initial}</AvatarFallback>
    </Avatar>
  );
}
