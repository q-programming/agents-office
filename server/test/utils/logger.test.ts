import { describe, expect, it } from 'vitest';
import { createLogger, parseLogLevel } from '../../src/utils/logger.js';

describe('logger', () => {
  it('filters by level', () => {
    const lines: string[] = [];
    const logger = createLogger('warn', (line) => lines.push(line));
    logger.debug('a');
    logger.info('b');
    logger.warn('c');
    logger.error('d');
    expect(lines).toEqual(['[office] warn: c', '[office] error: d']);
  });

  it('silent emits nothing', () => {
    const lines: string[] = [];
    createLogger('silent', (line) => lines.push(line)).error('x');
    expect(lines).toEqual([]);
  });

  it('parses levels and falls back to info', () => {
    expect(parseLogLevel('DEBUG')).toBe('debug');
    expect(parseLogLevel('nonsense')).toBe('info');
    expect(parseLogLevel(undefined)).toBe('info');
  });
});
