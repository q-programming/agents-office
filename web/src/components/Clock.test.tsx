import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from './Clock';

describe('Clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
  });
  afterEach(() => vi.useRealTimers());

  it('renders local time with zero padding and a datetime attribute', () => {
    const { container } = render(<Clock />);
    expect(screen.getByTestId('header-clock')).toBeTruthy();
    const time = container.querySelector('time')!;
    expect(time.textContent).toBe('03:04:05');
    expect(time.getAttribute('datetime')).toBe(new Date(2026, 0, 2, 3, 4, 5).toISOString());
  });

  it('ticks every second', () => {
    const { container } = render(<Clock />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(container.querySelector('time')!.textContent).toBe('03:04:07');
  });

  it('stops ticking after unmount', () => {
    const { unmount } = render(<Clock />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
