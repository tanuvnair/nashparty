import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useKey } from '@/hooks/useKey';
import type { GameId } from '@/types/game';

const STORAGE_KEY = 'nashparty.briefing';

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

/** True once this player has skipped or finished the briefing for `id`. */
export function briefingSeen(id: GameId): boolean {
  return readSeen().includes(id);
}

/** Remembers a skip or a finish so the same game does not teach itself twice. */
export function rememberBriefing(id: GameId): void {
  try {
    const seen = readSeen();
    if (seen.includes(id)) {
      return;
    }
    seen.push(id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // Private mode. The briefing can show again next visit.
  }
}

interface BriefingProps {
  gameId: GameId;
  steps: readonly [string, string, string];
  onClose: () => void;
}

/** Three beats of the rules. Skip leaves them and remembers the choice. */
export function Briefing({ gameId, steps, onClose }: BriefingProps) {
  const [index, setIndex] = useState(0);
  const step = steps[index] ?? steps[0];
  const last = index >= steps.length - 1;

  function close(): void {
    rememberBriefing(gameId);
    onClose();
  }

  function advance(): void {
    if (last) {
      close();
      return;
    }
    setIndex((current) => current + 1);
  }

  useKey('Escape', close);
  useKey('Enter', advance);

  return (
    <div className="flex flex-col gap-4" role="region" aria-label="How to play">
      <div className="flex items-center gap-3">
        <Progress
          className="flex-1"
          value={((index + 1) / steps.length) * 100}
          aria-label={`Step ${index + 1} of ${steps.length}`}
        />
        <span className="font-mono text-sm tabular-nums text-muted-foreground">
          {index + 1} / {steps.length}
        </span>
      </div>
      <p key={index} role="status" className="text-lg font-medium text-balance">
        {step}
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={close}>
          Skip
        </Button>
        <Button type="button" className="flex-1" onClick={advance}>
          {last ? 'Play' : 'Next'}
        </Button>
      </div>
    </div>
  );
}
