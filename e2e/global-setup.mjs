import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = 'e2e-token-0123456789abcdef';
const FIXTURE = join(ROOT, 'server', 'test', 'fixtures', 'droid1.json');

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, child) {
  for (let i = 0; i < 100; i += 1) {
    if (child.exitCode !== null) {
      throw new Error(`server exited early with code ${child.exitCode}`);
    }
    try {
      if ((await fetch(`${baseUrl}/api/health`)).ok) {
        return;
      }
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not become healthy (did you run `npm run build`?)');
}

/** Starts the built server on a random port and feeds it the captured Droid hooks. */
export default async function globalSetup() {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'office-e2e-'));
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [join(ROOT, 'server', 'dist', 'index.js')], {
    env: {
      PATH: process.env.PATH,
      OFFICE_PORT: String(port),
      OFFICE_HOST: '127.0.0.1',
      OFFICE_TOKEN: TOKEN,
      OFFICE_DATA_DIR: dataDir,
    },
    stdio: 'ignore',
  });
  try {
    await waitForHealth(baseUrl, child);
    const hooks = JSON.parse(readFileSync(FIXTURE, 'utf8')).sort((a, b) => a.recvAt - b.recvAt);
    for (const hook of hooks) {
      const response = await fetch(`${baseUrl}/ingest`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({
          provider: 'droid',
          event: hook.label,
          receivedAt: hook.recvAt,
          payload: hook.payload,
        }),
      });
      if (!response.ok) {
        throw new Error(`ingest of ${hook.label} failed with ${response.status}`);
      }
    }
  } catch (error) {
    child.kill('SIGTERM');
    rmSync(dataDir, { recursive: true, force: true });
    throw error;
  }
  process.env.E2E_BASE_URL = baseUrl;
  return async () => {
    child.kill('SIGTERM');
    rmSync(dataDir, { recursive: true, force: true });
  };
}
