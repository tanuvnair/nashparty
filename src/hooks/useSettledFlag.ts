import { useEffect, useState } from 'react';

/**
 * True only once `active` has stayed true for `delayMs` without a break. Short
 * blips, such as a peer that has not finished connecting yet, never show.
 */
export function useSettledFlag(active: boolean, delayMs: number): boolean {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setSettled(true);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      setSettled(false);
    };
  }, [active, delayMs]);

  return active && settled;
}
