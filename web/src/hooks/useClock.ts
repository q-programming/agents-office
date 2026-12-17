import { useEffect, useState } from 'react';

/** Calls onTick with the current Date every interval; returns a cleanup function. */
export function startClock(onTick: (now: Date) => void, intervalMs = 1000): () => void {
  const id = setInterval(() => onTick(new Date()), intervalMs);
  return () => clearInterval(id);
}

/** Current Date, refreshed every second. */
export const useClock = (): Date => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => startClock(setNow), []);
  return now;
};
