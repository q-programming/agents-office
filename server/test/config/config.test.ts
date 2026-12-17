import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, loadToken, resolveDataDir } from '../../src/config/config.js';

describe('config', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'office-cfg-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('prefers OFFICE_DATA_DIR and falls back to a home directory', () => {
    expect(resolveDataDir({ OFFICE_DATA_DIR: '/x' })).toBe('/x');
    expect(resolveDataDir({})).toMatch(/\.agents-office$/);
  });

  it('uses OFFICE_TOKEN without touching disk', () => {
    expect(loadToken(join(dir, 'none'), { OFFICE_TOKEN: 'abc-0123456789abcdef' })).toBe(
      'abc-0123456789abcdef',
    );
    expect(existsSync(join(dir, 'none'))).toBe(false);
  });

  it('generates a token once and reuses it', () => {
    const first = loadToken(dir, {});
    expect(first.length).toBeGreaterThanOrEqual(16);
    expect(readFileSync(join(dir, 'token'), 'utf8').trim()).toBe(first);
    expect(loadToken(dir, {})).toBe(first);
  });

  it('regenerates a too-short stored token', () => {
    writeFileSync(join(dir, 'token'), 'short\n');
    const token = loadToken(dir, {});
    expect(token).not.toBe('short');
    expect(token.length).toBeGreaterThanOrEqual(16);
  });

  it('applies defaults', () => {
    const config = loadConfig({ OFFICE_DATA_DIR: dir });
    expect(config).toMatchObject({
      host: '127.0.0.1',
      port: 3333,
      debug: false,
      staleAfterMs: 15 * 60_000,
      pruneAfterMs: 30 * 60_000,
      childPruneAfterMs: 2 * 60_000,
      extraTranscriptRoots: [],
      allowedHosts: [],
    });
    expect(config.webDir).toMatch(/web[/\\]dist$/);
  });

  it('parses overrides', () => {
    const config = loadConfig({
      OFFICE_DATA_DIR: dir,
      OFFICE_TOKEN: 'tok-0123456789abcdef',
      OFFICE_HOST: '0.0.0.0',
      OFFICE_ALLOW_REMOTE: '1',
      PORT: '4000',
      OFFICE_DEBUG: '1',
      OFFICE_STALE_MS: '10',
      OFFICE_PRUNE_MS: '20',
      OFFICE_CHILD_PRUNE_MS: '30',
      OFFICE_WEB_DIR: '/w',
      OFFICE_TRANSCRIPT_ROOTS: `/a${delimiter}${delimiter}/b`,
      OFFICE_ALLOWED_HOSTS: ' Office.LAN , x.test',
    });
    expect(config).toMatchObject({
      host: '0.0.0.0',
      port: 4000,
      token: 'tok-0123456789abcdef',
      debug: true,
      staleAfterMs: 10,
      pruneAfterMs: 20,
      childPruneAfterMs: 30,
      webDir: '/w',
      extraTranscriptRoots: ['/a', '/b'],
      allowedHosts: ['office.lan', 'x.test'],
    });
    expect(loadConfig({ OFFICE_DATA_DIR: dir, OFFICE_PORT: '1', PORT: '2' }).port).toBe(1);
  });

  it('rejects a too-short OFFICE_TOKEN', () => {
    expect(() => loadConfig({ OFFICE_DATA_DIR: dir, OFFICE_TOKEN: 'short' })).toThrow(
      /OFFICE_TOKEN/,
    );
  });

  it('requires OFFICE_ALLOW_REMOTE for a non-loopback host', () => {
    expect(() => loadConfig({ OFFICE_DATA_DIR: dir, OFFICE_HOST: '0.0.0.0' })).toThrow(
      /OFFICE_ALLOW_REMOTE/,
    );
    expect(loadConfig({ OFFICE_DATA_DIR: dir, OFFICE_HOST: 'localhost' }).host).toBe('localhost');
  });

  it.each(['*', 'a,,b', 'a/b', 'bad host', 'x,*'])('rejects OFFICE_ALLOWED_HOSTS %j', (value) => {
    expect(() => loadConfig({ OFFICE_DATA_DIR: dir, OFFICE_ALLOWED_HOSTS: value })).toThrow(
      /OFFICE_ALLOWED_HOSTS/,
    );
  });

  it.each(['OFFICE_PORT', 'PORT', 'OFFICE_STALE_MS', 'OFFICE_PRUNE_MS', 'OFFICE_CHILD_PRUNE_MS'])(
    'rejects a non-numeric %s',
    (name) => {
      expect(() => loadConfig({ OFFICE_DATA_DIR: dir, [name]: 'abc' })).toThrow(new RegExp(name));
    },
  );
});
