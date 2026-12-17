import { describe, expect, it } from 'vitest';
import { disconnectedNote, formatSilence, silenceLabel, silenceMs } from './silence';

const NOW = Date.parse('2024-01-01T12:00:00Z');
const ago = (s: number): string => new Date(NOW - s * 1000).toISOString();

describe('silenceLabel', () => {
  it('is hidden below threshold', () => expect(silenceLabel(ago(119), NOW)).toBeUndefined());
  it('shows at threshold', () => expect(silenceLabel(ago(120), NOW)).toBe('2m without events'));
  it('floors minutes', () => expect(silenceLabel(ago(359), NOW)).toBe('5m without events'));
  it('formats hours', () => expect(silenceLabel(ago(3900), NOW)).toBe('1h 5m without events'));
  it('handles absent/invalid', () => {
    expect(silenceLabel(undefined, NOW)).toBeUndefined();
    expect(silenceLabel('garbage', NOW)).toBeUndefined();
  });
  it('clamps future timestamps', () => expect(silenceMs(ago(-30), NOW)).toBe(0));
});

describe('formatSilence', () => {
  it('whole hours', () => expect(formatSilence(3_600_000)).toBe('1h'));
});

describe('disconnectedNote', () => {
  it('uses Copilot wording', () => {
    expect(disconnectedNote(ago(300), NOW, true)).toBe(
      'No events for 5m. Copilot sends none while a tool runs; it may still be working, or it may have crashed.',
    );
  });
  it('uses CLI wording for other providers', () => {
    expect(disconnectedNote(ago(300), NOW, false)).toContain(
      'The CLI may send none while a tool runs',
    );
  });
  it('uses a calmer note when the session closed without an end signal', () => {
    const note = disconnectedNote(ago(300), NOW, false, 'Session closed (no end signal)');
    expect(note).toContain('No end signal was received.');
    expect(note).not.toContain('crashed');
  });
  it('keeps the crash wording for other activities', () =>
    expect(disconnectedNote(ago(300), NOW, true, 'Reading file')).toContain('may have crashed'));
  it('falls back without a timestamp', () =>
    expect(disconnectedNote(undefined, NOW, true)).toMatch(/^No recent events\./));
});
