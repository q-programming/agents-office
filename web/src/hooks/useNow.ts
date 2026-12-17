import { useSyncExternalStore } from 'react';
import { startClock } from './useClock';

const NOW_TICK_MS = 15_000;
const nowListeners = new Set<() => void>();
let nowValue = Date.now();
let stopNowClock: (() => void) | undefined;

function subscribeNow(listener: () => void): () => void {
  nowListeners.add(listener);
  if (nowListeners.size === 1) {
    nowValue = Date.now();
    stopNowClock = startClock((d) => {
      nowValue = d.getTime();
      nowListeners.forEach((l) => l());
    }, NOW_TICK_MS);
  }
  return () => {
    nowListeners.delete(listener);
    if (nowListeners.size === 0) {
      stopNowClock?.();
      stopNowClock = undefined;
    }
  };
}

/** Epoch ms, refreshed every 15s from one shared interval, so silence labels update without events. */
export const useNow = (): number => {
  return useSyncExternalStore(subscribeNow, () => nowValue);
};
