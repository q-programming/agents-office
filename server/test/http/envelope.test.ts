import { Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { parseEnvelope } from '../../src/http/envelope.js';

describe('parseEnvelope', () => {
  it('accepts a valid envelope', () => {
    const envelope = parseEnvelope(
      JSON.stringify({ provider: 'droid', event: 'Stop', receivedAt: 5, payload: { a: 1 } }),
    );
    expect(envelope).toEqual({
      provider: Provider.Droid,
      event: 'Stop',
      receivedAt: 5,
      payload: { a: 1 },
    });
  });

  it('defaults receivedAt to now', () => {
    expect(parseEnvelope('{"provider":"codex","event":"x"}')?.receivedAt).toBeGreaterThan(0);
  });

  it.each(['not json', 'null', '"str"', '{"provider":"nope","event":"x"}', '{"provider":"droid"}'])(
    'rejects %s',
    (body) => {
      expect(parseEnvelope(body)).toBeUndefined();
    },
  );
});
