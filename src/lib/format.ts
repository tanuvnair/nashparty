import type { Player } from '@/types/game';

/** `12.3` style seconds with one decimal. */
export function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1);
}

export function nameOf(players: Player[], id: string): string {
  return players.find((p) => p.id === id)?.name ?? `Player ${id.slice(0, 4)}`;
}

export function signed(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}
