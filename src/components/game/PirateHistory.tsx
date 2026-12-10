import { Badge } from '@/components/ui/badge';
import { nameOf } from '@/lib/format';
import type { Player, PirateVote } from '@/types/game';

interface PirateHistoryProps {
  history: PirateVote[];
  players: Player[];
}

/** Every proposal so far, who proposed it, and how the crew voted. */
export function PirateHistory({ history, players }: PirateHistoryProps) {
  if (history.length === 0) {
    return null;
  }
  return (
    <ol className="flex flex-col gap-2 text-sm">
      {history.map((vote, index) => (
        <li key={`${vote.proposer}-${index}`} className="flex items-center gap-2">
          <span className="flex-1 truncate">
            {nameOf(players, vote.proposer)} offered {vote.split[vote.proposer] ?? 0} to themselves
          </span>
          <span className="font-mono tabular-nums text-muted-foreground">
            {vote.yes}-{vote.no}
          </span>
          <Badge variant={vote.passed ? 'gold' : 'crimson'}>
            {vote.passed ? 'Passed' : 'Walked the plank'}
          </Badge>
        </li>
      ))}
    </ol>
  );
}
