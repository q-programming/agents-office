import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../src/app.js';
import type { Config } from '../../src/config/config.js';

const TOKEN = 't'.repeat(24);

describe('collector route, health version and handshake', () => {
  let dir: string;
  let app: App;
  let base: string;
  const logs: string[] = [];

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'office-collector-'));
    writeFileSync(join(dir, 'cli.mjs'), '// cli\n');
    writeFileSync(join(dir, 'agents-office-hook.mjs'), '// hook\n');
    writeFileSync(join(dir, 'secret.mjs'), '// secret\n');
    const config: Config = {
      host: '127.0.0.1',
      port: 0,
      token: TOKEN,
      dataDir: dir,
      webDir: dir,
      collectorDir: dir,
      version: '9.9.9',
      debug: false,
      staleAfterMs: 60_000,
      pruneAfterMs: 60_000,
      childPruneAfterMs: 60_000,
      extraTranscriptRoots: [],
      allowedHosts: [],
    };
    app = createApp(config, (message) => logs.push(message));
    await new Promise<void>((done) => app.server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await app.stop(500);
    rmSync(dir, { recursive: true, force: true });
  });

  it.each(['cli.mjs', 'agents-office-hook.mjs'])('serves %s with safe headers', async (name) => {
    const response = await fetch(`${base}/collector/${name}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-agents-office-version')).toBe('9.9.9');
    expect(await response.text()).toMatch(/^\/\/ (cli|hook)/);
  });

  it.each(['secret.mjs', '', '..%2Fcli.mjs', 'cli.mjs/x', 'CLI.MJS'])(
    'answers 404 for "%s"',
    async (name) => {
      const response = await fetch(`${base}/collector/${name}`);
      expect(response.status).toBe(404);
    },
  );

  it('enforces the Host allow-list', async () => {
    const { request } = await import('node:http');
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        `${base}/collector/cli.mjs`,
        { headers: { host: 'evil.example' } },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  it('reports the version in /api/health', async () => {
    const body = (await (await fetch(`${base}/api/health`)).json()) as {
      ok: boolean;
      version: string;
    };
    expect(body).toMatchObject({ ok: true, version: '9.9.9' });
  });

  async function ingest(headers: Record<string, string>): Promise<number> {
    const response = await fetch(`${base}/ingest`, {
      method: 'POST',
      headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ provider: 'copilot', event: 'sessionStart', payload: {} }),
    });
    return response.status;
  }

  it('warns once on collector version mismatch but still accepts', async () => {
    expect(await ingest({ 'x-agents-office-collector': '0.1.0' })).toBe(202);
    expect(await ingest({ 'x-agents-office-collector': '0.1.0' })).toBe(202);
    expect(logs.filter((line) => line.includes('0.1.0'))).toHaveLength(1);
  });

  it('stays quiet and compatible when the header is absent or matches', async () => {
    const before = logs.length;
    expect(await ingest({})).toBe(202);
    expect(await ingest({ 'x-agents-office-collector': '9.9.9' })).toBe(202);
    expect(logs.length).toBe(before);
  });
});
