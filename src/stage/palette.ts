/**
 * Three.js colors as numbers. Tailwind never sees these, so the strict
 * `@shadcn/lint` color rules stay clean. They mirror the theme tokens in
 * `src/index.css`.
 */

export const COLORS = {
  obsidian: 0x09090b,
  graphite: 0x18181b,
  steel: 0x3f3f46,
  crimson: 0xef4444,
  cobalt: 0x3b82f6,
  gold: 0xf59e0b,
  orange: 0xf97316,
  amber: 0xfbbf24,
  cyan: 0x22d3ee,
  ember: 0xdc2626,
  ivory: 0xfafafa,
  emerald: 0x34d399,
} as const;

/** HSL parts for a player's token, from the 0-11 hue index. */
export function playerHsl(hue: number): [number, number, number] {
  return [(((hue * 30 + 15) % 360) / 360), 0.7, 0.6];
}
