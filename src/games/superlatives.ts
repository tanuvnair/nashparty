/**
 * End-of-gauntlet titles. A title is awarded only for a strict lead above zero.
 */

import type { Ledger, LedgerEntry } from '@/types/game';

export interface AwardedTitle {
  id: 'cockroach' | 'liability' | 'cold-blooded';
  title: string;
  playerId: string;
}

function strictLeader(
  ledger: Ledger,
  read: (entry: LedgerEntry) => number,
  id: AwardedTitle['id'],
  title: string,
): AwardedTitle | null {
  let bestId: string | null = null;
  let best = 0;
  let tied = false;
  for (const [playerId, entry] of Object.entries(ledger)) {
    const value = read(entry);
    if (value > best) {
      best = value;
      bestId = playerId;
      tied = false;
    } else if (value === best && value > 0) {
      tied = true;
    }
  }
  if (bestId === null || best === 0 || tied) {
    return null;
  }
  return { id, title, playerId: bestId };
}

/** Titles for the finale podium. Ties and zeros award nothing. */
export function awardTitles(ledger: Ledger): AwardedTitle[] {
  const awards = [
    strictLeader(ledger, (entry) => entry.redPicks, 'cockroach', 'The Cockroach'),
    strictLeader(ledger, (entry) => entry.reactorBusts, 'liability', 'Walking Liability'),
    strictLeader(ledger, (entry) => entry.longestHoldMs, 'cold-blooded', 'Cold-Blooded'),
  ];
  const titles: AwardedTitle[] = [];
  for (const award of awards) {
    if (award !== null) {
      titles.push(award);
    }
  }
  return titles;
}
