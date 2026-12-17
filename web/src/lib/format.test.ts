import { describe, expect, it } from 'vitest';
import { folderName, formatClock, shortId, timeAgo } from './format';

const NOW = Date.parse('2024-01-01T12:00:00Z');
const ago = (seconds: number): string => new Date(NOW - seconds * 1000).toISOString();

describe('formatClock', () => {
  it('zero-pads HH:MM:SS', () => {
    expect(formatClock(new Date(2024, 0, 1, 3, 4, 5))).toBe('03:04:05');
  });
  it('handles end of day', () => {
    expect(formatClock(new Date(2024, 0, 1, 23, 59, 59))).toBe('23:59:59');
  });
});

describe('timeAgo', () => {
  it.each([
    [2, 'just now'],
    [30, '30s ago'],
    [300, '5m ago'],
    [7200, '2h ago'],
    [3 * 86400, '3d ago'],
  ])('%is -> %s', (seconds, expected) => {
    expect(timeAgo(ago(seconds), NOW)).toBe(expected);
  });
  it('clamps future timestamps to just now', () => {
    expect(timeAgo(ago(-60), NOW)).toBe('just now');
  });
});

describe('folderName', () => {
  it('returns the last segment', () => {
    expect(folderName('/home/user/project')).toBe('project');
    expect(folderName('C:\\work\\app\\')).toBe('app');
  });
  it('is empty without a cwd', () => {
    expect(folderName(undefined)).toBe('');
    expect(folderName('')).toBe('');
  });
  it('falls back to the input for a bare root', () => {
    expect(folderName('/')).toBe('/');
  });
});

describe('shortId', () => {
  it('truncates to 8 characters', () => {
    expect(shortId('0123456789abcdef')).toBe('01234567');
    expect(shortId('abc')).toBe('abc');
  });
});
