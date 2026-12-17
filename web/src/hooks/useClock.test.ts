import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatClock } from '../lib/format';
import { startClock } from './useClock';

describe('startClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 0, 1, 10, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('ticks every second with the current time', () => {
    const seen: string[] = [];
    const stop = startClock((d) => seen.push(formatClock(d)));
    vi.advanceTimersByTime(3000);
    expect(seen).toEqual(['10:00:01', '10:00:02', '10:00:03']);
    stop();
  });

  it('stops ticking after cleanup', () => {
    const onTick = vi.fn();
    const stop = startClock(onTick);
    vi.advanceTimersByTime(1000);
    stop();
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
