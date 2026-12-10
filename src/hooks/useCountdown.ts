import { useEffect, useState } from 'react';

import { getHostNow } from '@/stores/roomStore';

/** Milliseconds left until `endsAt` (host clock), refreshed every 100 ms. */
export function useCountdown(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => getHostNow());

  useEffect(() => {
    if (endsAt === null) {
      return undefined;
    }
    const id = setInterval(() => {
      setNow(getHostNow());
    }, 100);
    return () => {
      clearInterval(id);
    };
  }, [endsAt]);

  return endsAt === null ? null : Math.max(0, endsAt - now);
}

/** Host clock, refreshed while `active` so live scores can climb. */
export function useHostNow(active: boolean): number {
  const [now, setNow] = useState(() => getHostNow());

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const id = setInterval(() => {
      setNow(getHostNow());
    }, 100);
    return () => {
      clearInterval(id);
    };
  }, [active]);

  return now;
}
