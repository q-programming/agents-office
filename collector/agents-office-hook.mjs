#!/usr/bin/env node
// agents-office-hook: passive forwarder. Reads one hook payload on stdin and POSTs it to the local dashboard.
// Contract: never write to stdout/stderr, never block the CLI, always exit 0 (so it can never approve, deny or alter a call).
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Keep in sync with the root package.json version (a test enforces it). The server warns on mismatch.
export const COLLECTOR_VERSION = '1.0.0';
const MAX_PAYLOAD_BYTES = 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 1500;
const DEFAULT_URL = 'http://127.0.0.1:3333';
const timeoutMs = Number(process.env.OFFICE_HOOK_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);

function readJsonFile(path) {
  if (!existsSync(path)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    // A corrupt config must not break the CLI; fall back to defaults.
    return {};
  }
}

function readTokenFile(path) {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return undefined;
  }
}

function loadConfig() {
  const dir = process.env.OFFICE_DATA_DIR || join(homedir(), '.agents-office');
  const saved = readJsonFile(join(dir, 'collector.json'));
  const url = process.env.OFFICE_URL || saved.url || DEFAULT_URL;
  const token = process.env.OFFICE_TOKEN || saved.token || readTokenFile(join(dir, 'token'));
  return { url, token };
}

/** Returns the parsed payload, or undefined when stdin is oversized or not JSON. */
async function readPayload() {
  if (process.stdin.isTTY) {
    return undefined;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_PAYLOAD_BYTES) {
      return undefined;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Codex passes its payload as the last argument instead of stdin, so argv wins and stdin is not read at all. */
async function forward(provider, event, argvPayload) {
  const fromArgv =
    argvPayload && argvPayload.length <= MAX_PAYLOAD_BYTES ? parseJson(argvPayload) : undefined;
  const payload = fromArgv ?? (await readPayload());
  const { url, token } = loadConfig();
  if (payload === undefined || !token) {
    return;
  }
  await fetch(`${url.replace(/\/$/, '')}/ingest`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      'x-agents-office-collector': COLLECTOR_VERSION,
    },
    body: JSON.stringify({ provider, event, receivedAt: Date.now(), payload }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function main() {
  const [provider, event, argvPayload] = process.argv.slice(2);
  if (provider && event) {
    await forward(provider, event, argvPayload);
  }
}

main()
  .catch(() => undefined)
  .finally(() => process.exit(0));
