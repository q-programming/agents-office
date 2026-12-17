import { describe, expect, it } from 'vitest';
import { redact } from '../../src/utils/redact.js';

describe('redact', () => {
  it('omits prompt and body fields', () => {
    expect(redact({ prompt: 'secret stuff', tool_response: 'x', keep: 1 })).toEqual({
      prompt: '[omitted]',
      tool_response: '[omitted]',
      keep: 1,
    });
  });

  it('masks secrets in strings', () => {
    const out = redact({
      a: `ghp_${'a'.repeat(30)}`,
      b: 'password=hunter22222',
      c: `AKIA${'A'.repeat(16)}`,
    }) as Record<string, string>;
    expect(out.a).toBe('[redacted]');
    expect(out.b).toBe('[redacted]');
    expect(out.c).toBe('[redacted]');
  });

  it('clips long strings and arrays, and stops at max depth', () => {
    expect((redact('x'.repeat(500)) as string).length).toBe(201);
    expect(redact(Array.from({ length: 50 }, (_, i) => i))).toHaveLength(20);
    let deep: unknown = 'leaf';
    for (let i = 0; i < 10; i++) deep = { n: deep };
    expect(JSON.stringify(redact(deep))).toContain('[deep]');
  });

  it('passes primitives through', () => {
    expect(redact(5)).toBe(5);
    expect(redact(null)).toBeNull();
    expect(redact(undefined)).toBeUndefined();
  });
});
