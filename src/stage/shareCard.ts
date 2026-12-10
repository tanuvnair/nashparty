/** Renders the shareable "betrayal receipt" PNG on an offscreen canvas. */

import { formatRoomCode } from '@/network/p2p';
import type { RoomSnapshot } from '@/stores/roomStore';

import { COLORS } from './palette';

const WIDTH = 1080;
const HEIGHT = 1350;

function css(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export interface ReceiptStats {
  code: string;
  ruthless: { name: string; steals: number } | null;
  casualties: number;
  standings: { name: string; score: number }[];
}

/** Reduces the cumulative ledger and scores to what the receipt prints. */
export function receiptStats(room: RoomSnapshot): ReceiptStats {
  const nameFor = (id: string) => room.players.find((p) => p.id === id)?.name ?? 'Someone';
  let ruthless: ReceiptStats['ruthless'] = null;
  let casualties = 0;
  for (const [id, entry] of Object.entries(room.ledger)) {
    casualties += entry.casualties;
    if (entry.steals > 0 && (ruthless === null || entry.steals > ruthless.steals)) {
      ruthless = { name: nameFor(id), steals: entry.steals };
    }
  }
  const standings = room.players
    .map((p) => ({ name: p.name, score: room.scores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  return { code: room.code, ruthless, casualties, standings };
}

export async function renderReceipt(room: RoomSnapshot): Promise<Blob> {
  const stats = receiptStats(room);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('Canvas is not available.');
  }

  ctx.fillStyle = css(COLORS.obsidian);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = ctx.createRadialGradient(200, 100, 20, 200, 100, 800);
  glow.addColorStop(0, `${css(COLORS.cobalt)}55`);
  glow.addColorStop(1, `${css(COLORS.cobalt)}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow2 = ctx.createRadialGradient(950, 300, 20, 950, 300, 700);
  glow2.addColorStop(0, `${css(COLORS.crimson)}44`);
  glow2.addColorStop(1, `${css(COLORS.crimson)}00`);
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = `${css(COLORS.ivory)}33`;
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, WIDTH - 96, HEIGHT - 96);

  const font = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

  ctx.textAlign = 'left';
  ctx.fillStyle = css(COLORS.gold);
  ctx.font = `700 64px ${mono}`;
  ctx.fillText('NASH.PARTY', 110, 190);

  ctx.fillStyle = css(COLORS.ivory);
  ctx.font = `500 40px ${font}`;
  ctx.fillText('BETRAYAL RECEIPT', 110, 250);

  ctx.fillStyle = `${css(COLORS.ivory)}99`;
  ctx.font = `500 34px ${mono}`;
  ctx.fillText(`Room #${formatRoomCode(stats.code)}`, 110, 310);

  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(110, 360);
  ctx.lineTo(WIDTH - 110, 360);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = `${css(COLORS.ivory)}99`;
  ctx.font = `500 30px ${font}`;
  ctx.fillText('MOST RUTHLESS', 110, 440);
  ctx.fillStyle = css(COLORS.crimson);
  ctx.font = `700 76px ${font}`;
  ctx.fillText(stats.ruthless?.name ?? 'Nobody dared', 110, 530, WIDTH - 220);
  ctx.fillStyle = css(COLORS.ivory);
  ctx.font = `500 34px ${font}`;
  ctx.fillText(
    stats.ruthless === null
      ? 'Not a single steal. Suspicious.'
      : `Stole ${stats.ruthless.steals} time${stats.ruthless.steals === 1 ? '' : 's'}`,
    110,
    585,
  );

  ctx.fillStyle = `${css(COLORS.ivory)}99`;
  ctx.font = `500 30px ${font}`;
  ctx.fillText('CASUALTY COUNT', 110, 690);
  ctx.fillStyle = css(COLORS.gold);
  ctx.font = `700 120px ${mono}`;
  ctx.fillText(String(stats.casualties), 110, 810);

  ctx.fillStyle = `${css(COLORS.ivory)}99`;
  ctx.font = `500 30px ${font}`;
  ctx.fillText('STANDINGS', 110, 920);
  ctx.font = `500 38px ${font}`;
  stats.standings.forEach((row, index) => {
    const y = 985 + index * 56;
    ctx.fillStyle = index === 0 ? css(COLORS.gold) : css(COLORS.ivory);
    ctx.textAlign = 'left';
    ctx.fillText(`${index + 1}. ${row.name}`, 110, y, 600);
    ctx.textAlign = 'right';
    ctx.font = `600 38px ${mono}`;
    ctx.fillText(String(Math.round(row.score * 10) / 10), WIDTH - 110, y);
    ctx.font = `500 38px ${font}`;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = `${css(COLORS.ivory)}66`;
  ctx.font = `500 28px ${mono}`;
  ctx.fillText('peer to peer. zero servers. ruin friendships at nashparty', WIDTH / 2, HEIGHT - 90);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('Could not render the receipt.'));
      } else {
        resolve(blob);
      }
    }, 'image/png');
  });
}

/** Shares the receipt with the native sheet, or downloads it. */
export async function shareReceipt(room: RoomSnapshot): Promise<'shared' | 'downloaded'> {
  const blob = await renderReceipt(room);
  const file = new File([blob], `nashparty-${room.code}.png`, { type: 'image/png' });
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: 'nashparty betrayal receipt',
      text: `Room #${formatRoomCode(room.code)} on nashparty`,
    });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  URL.revokeObjectURL(url);
  return 'downloaded';
}
