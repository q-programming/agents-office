import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Provider, ServerMessageKind, type Agent } from '@office/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import type { Config } from '../src/config/config.js';
import { loadFixture } from './helpers.js';

const TOKEN = 'testtoken-0123456789abcdef';
const OVERSIZED_BODY_BYTES = 600_000;

const config: Config = {
  host: '127.0.0.1',
  port: 0,
  token: TOKEN,
  dataDir: '/tmp/office-test',
  collectorDir: '/tmp/office-test',
  version: 'test',
  webDir: '/tmp/office-test-none',
  debug: false,
  staleAfterMs: 1e9,
  pruneAfterMs: 1e9,
  childPruneAfterMs: 1e9,
  extraTranscriptRoots: [],
};

let app: App;
let baseUrl: string;

beforeAll(async () => {
  app = createApp(config);
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await app.stop();
});

function postHook(body: unknown, token: string | null = TOKEN): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(`${baseUrl}/ingest`, { method: 'POST', headers, body: JSON.stringify(body) });
}

interface StateResponse {
  agents: Agent[];
}

describe('http', () => {
  it('rejects ingest without a token or with a wrong token', async () => {
    const envelope = { provider: Provider.Droid, event: 'x', payload: {} };
    expect((await postHook(envelope, null)).status).toBe(401);
    expect((await postHook(envelope, 'wrong')).status).toBe(401);
  });

  it('rejects malformed envelopes and oversized bodies', async () => {
    expect((await postHook({ provider: 'nope', event: 'x' })).status).toBe(400);
    const oversized = await fetch(`${baseUrl}/ingest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}` },
      body: 'x'.repeat(OVERSIZED_BODY_BYTES),
    });
    expect(oversized.status).toBe(413);
  });

  it('rejects foreign Host headers on every endpoint, including ingest and health', async () => {
    const statusFor = (method: string, path: string, host: string): Promise<number> =>
      new Promise((resolve, reject) => {
        const { port } = app.server.address() as AddressInfo;
        const req = httpRequest(
          {
            host: '127.0.0.1',
            port,
            method,
            path,
            headers: { Host: host, Authorization: `Bearer ${TOKEN}` },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end(method === 'POST' ? '{}' : undefined);
      });
    expect(await statusFor('POST', '/ingest', 'evil.example')).toBe(403);
    expect(await statusFor('GET', '/api/health', 'evil.example')).toBe(403);
    expect(await statusFor('GET', '/api/state', 'evil.example')).toBe(403);
    expect(await statusFor('GET', '/api/health', 'localhost:3333')).toBe(200);
    expect(await statusFor('POST', '/ingest', '127.0.0.1:3333')).toBe(400);
  });

  it('sends no CORS headers', async () => {
    const response = await postHook({ provider: Provider.Droid, event: 'x', payload: {} });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('ingests a real Droid capture and exposes the hierarchy through /api/state', async () => {
    for (const hook of loadFixture('droid1')) {
      await postHook({
        provider: Provider.Droid,
        event: hook.label,
        receivedAt: hook.recvAt,
        payload: hook.payload,
      });
    }
    const state = (await (await fetch(`${baseUrl}/api/state`)).json()) as StateResponse;
    const roots = state.agents.filter((agent) => agent.isRoot);

    expect(roots).toHaveLength(1);
    expect(roots[0]?.children).toHaveLength(2);
  });

  it('streams a snapshot first and then coalesced patches over SSE', async () => {
    const abort = new AbortController();
    const response = await fetch(`${baseUrl}/events`, { signal: abort.signal });
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    async function nextMessage(): Promise<{ kind: ServerMessageKind; upsert?: Agent[] }> {
      for (;;) {
        const boundary = buffer.indexOf('\n\n');
        if (boundary >= 0) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (frame.startsWith('data: ')) {
            return JSON.parse(frame.slice('data: '.length)) as {
              kind: ServerMessageKind;
              upsert?: Agent[];
            };
          }
          continue;
        }
        const { value, done } = await reader.read();
        if (done) {
          throw new Error('stream closed');
        }
        buffer += decoder.decode(value);
      }
    }

    expect((await nextMessage()).kind).toBe(ServerMessageKind.Snapshot);
    await postHook({
      provider: Provider.Droid,
      event: 'SessionStart',
      payload: { session_id: 'sse-1', cwd: '/x', hook_event_name: 'SessionStart' },
    });
    const patch = await nextMessage();

    expect(patch.kind).toBe(ServerMessageKind.Patch);
    expect(patch.upsert?.some((agent) => agent.rawId === 'sse-1')).toBe(true);
    abort.abort();
  });
});

describe('host header check', () => {
  function getWithHost(path: string, host: string | null, target: App = app): Promise<number> {
    const { port } = target.server.address() as AddressInfo;
    const headers: Record<string, string> = {};
    if (host !== null) {
      headers.Host = host;
    }
    return new Promise((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port, path, headers, setHost: false }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      });
      req.on('error', reject);
      req.end();
    });
  }

  it.each(['127.0.0.1:3333', 'localhost', 'LOCALHOST:80', '[::1]:3333'])(
    'allows loopback host %s',
    async (host) => {
      expect(await getWithHost('/api/state', host)).toBe(200);
    },
  );

  it.each(['/api/state', '/', '/index.html'])(
    'rejects a non-loopback host on %s with 403',
    async (path) => {
      expect(await getWithHost(path, 'evil.example.com')).toBe(403);
      expect(await getWithHost(path, 'evil.example.com:3333')).toBe(403);
      expect(await getWithHost(path, 'localhost.evil.com')).toBe(403);
    },
  );

  it('rejects /events from a non-loopback host', async () => {
    expect(await getWithHost('/events', 'evil.example.com')).toBe(403);
  });

  it('accepts hosts from the allowlist only', async () => {
    const allowing = createApp({ ...config, allowedHosts: ['office.internal'] });
    await new Promise<void>((resolve) => allowing.server.listen(0, '127.0.0.1', resolve));
    try {
      expect(await getWithHost('/api/state', 'office.internal:3333', allowing)).toBe(200);
      expect(await getWithHost('/api/state', 'other.internal', allowing)).toBe(403);
    } finally {
      allowing.stop();
      allowing.server.close();
    }
  });
});

describe('graceful shutdown', () => {
  it('closes SSE clients and resolves once the server has closed', async () => {
    const local = createApp(config);
    await new Promise<void>((resolve) => local.server.listen(0, '127.0.0.1', resolve));
    const { port } = local.server.address() as AddressInfo;
    const controller = new AbortController();
    const response = await fetch(`http://127.0.0.1:${port}/events`, { signal: controller.signal });
    expect(response.status).toBe(200);
    await local.stop(2000);
    expect(local.server.listening).toBe(false);
    expect(local.hub.clientCount).toBe(0);
    controller.abort();
  });
});
