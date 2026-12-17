import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { serveStatic } from '../../src/http/static.js';

function fakeResponse(): {
  response: ServerResponse;
  result: { status?: number; headers?: Record<string, string>; body?: unknown };
} {
  const result: { status?: number; headers?: Record<string, string>; body?: unknown } = {};
  const response = {
    writeHead(status: number, headers?: Record<string, string>) {
      result.status = status;
      result.headers = headers;
      return response;
    },
    end(body?: unknown) {
      result.body = body;
    },
  } as unknown as ServerResponse;
  return { response, result };
}

describe('serveStatic', () => {
  const dir = mkdtempSync(join(tmpdir(), 'office-web-'));
  writeFileSync(join(dir, 'index.html'), '<html></html>');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'app.js'), 'x');

  it('serves index.html uncached and assets immutable', async () => {
    const index = fakeResponse();
    await serveStatic(dir, '/', index.response);
    expect(index.result.status).toBe(200);
    expect(index.result.headers?.['Cache-Control']).toBe('no-cache');

    const asset = fakeResponse();
    await serveStatic(dir, '/assets/app.js?v=1', asset.response);
    expect(asset.result.headers?.['Content-Type']).toContain('javascript');
    expect(asset.result.headers?.['Cache-Control']).toContain('immutable');
  });

  it('falls back to index.html for unknown paths', async () => {
    const res = fakeResponse();
    await serveStatic(dir, '/some/route', res.response);
    expect(res.result.headers?.['Content-Type']).toContain('text/html');
  });

  it('rejects path traversal', async () => {
    const res = fakeResponse();
    await serveStatic(dir, '/..%2F..%2Fetc/passwd', res.response);
    expect(res.result.status).toBe(403);
  });

  it('reports a missing UI build', async () => {
    const res = fakeResponse();
    await serveStatic(join(dir, 'missing'), '/', res.response);
    expect(res.result.status).toBe(404);
  });

  it('sets hardening headers', async () => {
    const index = fakeResponse();
    await serveStatic(dir, '/', index.response);
    const headers = index.result.headers ?? {};
    expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(headers['Content-Security-Policy']).toContain("object-src 'none'");
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
  });

  it('answers 400 for bad escapes and NUL bytes', async () => {
    for (const url of ['/%E0%A4%A', '/a%00b']) {
      const res = fakeResponse();
      await serveStatic(dir, url, res.response);
      expect(res.result.status).toBe(400);
    }
  });

  it('does not serve source maps', async () => {
    writeFileSync(join(dir, 'assets', 'app.js.map'), '{}');
    const res = fakeResponse();
    await serveStatic(dir, '/assets/app.js.map', res.response);
    expect(res.result.status).toBe(404);
  });
});
