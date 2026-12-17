import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNow } from './useNow';

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 0, 1, 10, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('returns the current time on mount and refreshes after 15s', () => {
    const { result, unmount } = renderHook(() => useNow());
    const first = result.current;
    expect(first).toBe(Date.now());
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current).toBe(first + 15_000);
    unmount();
  });

  it('shares one interval and stops it when the last subscriber leaves', () => {
    const a = renderHook(() => useNow());
    const b = renderHook(() => useNow());
    expect(vi.getTimerCount()).toBe(1);
    a.unmount();
    expect(vi.getTimerCount()).toBe(1);
    b.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
