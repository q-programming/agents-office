import { describe, expect, it } from 'vitest';
import { SeenEvents } from '../../src/domain/seen-events.js';

describe('SeenEvents', () => {
  it('rejects duplicates', () => {
    const seen = new SeenEvents();
    expect(seen.add('a')).toBe(true);
    expect(seen.add('a')).toBe(false);
  });

  it('evicts the oldest ids once over the limit and keeps recent ones', () => {
    const seen = new SeenEvents();
    for (let i = 0; i <= 5000; i++) {
      seen.add(`id-${i}`);
    }
    expect(seen.add('id-0')).toBe(true);
    expect(seen.add('id-5000')).toBe(false);
  });
});
