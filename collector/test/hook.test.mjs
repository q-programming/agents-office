import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'agents-office-hook.mjs');

function runHook({ args = ['copilot', 'preToolUse'], stdin, env = {} }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [HOOK, ...args], {
      env: {
        PATH: process.env.PATH,
        OFFICE_DATA_DIR: mkdtempSync(join(tmpdir(), 'hook-test-')),
        ...env,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out, ms: Date.now() - started }));
    child.stdin.end(stdin);
  });
}

async function withServer(handler, fn) {
  const requests = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });
      handler(req, res);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`, requests);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
}

test('forwards the stdin payload with bearer token and exits 0 silently', async () => {
  await withServer(
    (_req, res) => res.writeHead(204).end(),
    async (url, requests) => {
      const payload = { sessionId: 's1', cwd: '/tmp/x' };
      const result = await runHook({
        stdin: JSON.stringify(payload),
        env: { OFFICE_URL: url, OFFICE_TOKEN: 'secret-token-0123456789' },
      });
      assert.equal(result.code, 0);
      assert.equal(result.out, '');
      assert.equal(requests.length, 1);
      assert.equal(requests[0].method, 'POST');
      assert.equal(requests[0].url, '/ingest');
      assert.equal(requests[0].headers.authorization, 'Bearer secret-token-0123456789');
      const body = JSON.parse(requests[0].body);
      assert.equal(body.provider, 'copilot');
      assert.equal(body.event, 'preToolUse');
      assert.deepEqual(body.payload, payload);
    },
  );
});

test('prefers the argv payload over stdin (codex style)', async () => {
  await withServer(
    (_req, res) => res.writeHead(204).end(),
    async (url, requests) => {
      const result = await runHook({
        args: ['codex', 'notify', JSON.stringify({ from: 'argv' })],
        stdin: JSON.stringify({ from: 'stdin' }),
        env: { OFFICE_URL: url, OFFICE_TOKEN: 'secret-token-0123456789' },
      });
      assert.equal(result.code, 0);
      assert.deepEqual(JSON.parse(requests[0].body).payload, { from: 'argv' });
    },
  );
});

test('never blocks or fails when the server is unreachable', async () => {
  const result = await runHook({
    stdin: '{"a":1}',
    env: { OFFICE_URL: 'http://127.0.0.1:1', OFFICE_TOKEN: 'secret-token-0123456789' },
  });
  assert.equal(result.code, 0);
  assert.equal(result.out, '');
});

test('exits 0 when the server answers with an error', async () => {
  await withServer(
    (_req, res) => res.writeHead(500).end('boom'),
    async (url) => {
      const result = await runHook({
        stdin: '{"a":1}',
        env: { OFFICE_URL: url, OFFICE_TOKEN: 'secret-token-0123456789' },
      });
      assert.equal(result.code, 0);
      assert.equal(result.out, '');
    },
  );
});

test('does not send invalid JSON or requests without a token', async () => {
  await withServer(
    (_req, res) => res.writeHead(204).end(),
    async (url, requests) => {
      const bad = await runHook({
        stdin: 'not json',
        env: { OFFICE_URL: url, OFFICE_TOKEN: 'secret-token-0123456789' },
      });
      const noToken = await runHook({ stdin: '{"a":1}', env: { OFFICE_URL: url } });
      assert.equal(bad.code, 0);
      assert.equal(noToken.code, 0);
      assert.equal(requests.length, 0);
    },
  );
});

test('gives up after the timeout when the server hangs', async () => {
  await withServer(
    () => {
      /* never answer */
    },
    async (url) => {
      const result = await runHook({
        stdin: '{"a":1}',
        env: {
          OFFICE_URL: url,
          OFFICE_TOKEN: 'secret-token-0123456789',
          OFFICE_HOOK_TIMEOUT_MS: '200',
        },
      });
      assert.equal(result.code, 0);
      assert.equal(result.out, '');
      assert.ok(result.ms < 3000, `took ${result.ms}ms`);
    },
  );
});

test('does nothing without provider and event arguments', async () => {
  const result = await runHook({ args: [], stdin: '{}' });
  assert.equal(result.code, 0);
  assert.equal(result.out, '');
});

test('sends its version in x-agents-office-collector', async () => {
  const pkg = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json'), 'utf8'),
  );
  await withServer(
    (_req, res) => res.writeHead(202).end('{}'),
    async (origin, requests) => {
      await runHook({
        stdin: '{"a":1}',
        env: { OFFICE_URL: origin, OFFICE_TOKEN: 'tok-123' },
      });
      assert.equal(requests.length, 1);
      assert.equal(requests[0].headers['x-agents-office-collector'], pkg.version);
    },
  );
});

test('agy: a logged permission prompt after PreToolUse is forwarded as PermissionPrompt', async () => {
  const logDir = mkdtempSync(join(tmpdir(), 'agy-log-'));
  const logFile = join(logDir, 'cli-1.log');
  writeFileSync(logFile, 'I0 started\n');
  await withServer(
    (_req, res) => res.writeHead(204).end(),
    async (url, requests) => {
      const payload = {
        hookEventName: 'PreToolUse',
        conversationId: 'c1',
        toolCall: { id: 't1', name: 'read_file', args: { Path: 'SECRET' } },
      };
      // agy can write the prompt line before the watcher process is up, so it is logged just before the hook runs.
      const at = new Date(Date.now() - 100);
      const pad = (n, w = 2) => String(n).padStart(w, '0');
      const stamp = `I${pad(at.getMonth() + 1)}${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}.${pad(at.getMilliseconds(), 3)}000`;
      appendFileSync(
        logFile,
        `${stamp}     1 tool_confirmation_manager.go:299] Surfacing tool confirmation: "ReadFile" at step 3\n`,
      );
      const result = await runHook({
        args: ['agy', 'PreToolUse'],
        stdin: JSON.stringify(payload),
        env: {
          OFFICE_URL: url,
          OFFICE_TOKEN: 'secret-token-0123456789',
          OFFICE_AGY_LOG_DIR: logDir,
        },
      });
      assert.equal(result.code, 0);
      assert.equal(result.out, '');
      const deadline = Date.now() + 5000;
      while (requests.length < 2 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.equal(requests.length, 2);
      const prompt = JSON.parse(requests[1].body);
      assert.equal(prompt.event, 'PermissionPrompt');
      assert.equal(prompt.payload.toolCall.id, 't1');
      assert.ok(!requests[1].body.includes('SECRET'));
    },
  );
});
