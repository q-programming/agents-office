#!/usr/bin/env node
// agents-office-hook: passive forwarder. Reads one hook payload on stdin and POSTs it to the local dashboard.
// Contract: never write to stdout/stderr, never block the CLI, always exit 0 (so it can never approve, deny or alter a call).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep in sync with the root package.json version (a test enforces it). The server warns on mismatch.
export const COLLECTOR_VERSION = '1.0.1';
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

async function post(provider, event, payload) {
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

/** Codex passes its payload as the last argument instead of stdin, so argv wins and stdin is not read at all. */
async function forward(provider, event, argvPayload) {
  const fromArgv =
    argvPayload && argvPayload.length <= MAX_PAYLOAD_BYTES ? parseJson(argvPayload) : undefined;
  const payload = fromArgv ?? (await readPayload());
  await post(provider, event, payload);
  if (provider === 'agy' && event === 'PreToolUse') {
    startAgyPromptWatcher(payload);
  }
}

// Antigravity has no permission hook, but it logs a line when it shows a permission prompt. A short-lived detached
// watcher looks for that line right after each tool starts, so the hook itself never waits.
const AGY_WATCH_FLAG = '--agy-watch';
const AGY_PROMPT_MARKER = 'Surfacing tool confirmation';
const AGY_WATCH_MS = 6000;
const AGY_POLL_MS = 250;
const AGY_SLACK_MS = 1500;
const AGY_TAIL_CHARS = 64 * 1024;

function agyLogDir() {
  return (
    process.env.OFFICE_AGY_LOG_DIR ||
    join(process.env.GEMINI_HOME || join(homedir(), '.gemini'), 'antigravity-cli', 'log')
  );
}

function newestAgyLog(dir) {
  try {
    return readdirSync(dir)
      .filter((name) => name.startsWith('cli-') && name.endsWith('.log'))
      .map((name) => ({ path: join(dir, name), mtime: statSync(join(dir, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0]?.path;
  } catch {
    return undefined;
  }
}

function startAgyPromptWatcher(payload) {
  const toolCall = payload && typeof payload.toolCall === 'object' ? payload.toolCall : {};
  const minimal = {
    hookEventName: 'PermissionPrompt',
    conversationId: payload?.conversationId,
    rootConversationId: payload?.rootConversationId,
    cwd: payload?.cwd,
    toolCall: { id: toolCall.id, name: toolCall.name },
  };
  try {
    spawn(
      process.execPath,
      [fileURLToPath(import.meta.url), AGY_WATCH_FLAG, JSON.stringify(minimal), String(Date.now())],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      },
    ).unref();
  } catch {
    // The watcher is best effort; the hook must never fail because of it.
  }
}

/** glog lines start with `I<MMDD> <HH:MM:SS.ffffff>` in local time. */
function glogTimeMs(line) {
  const match = /^[A-Z](\d{2})(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})/.exec(line);
  if (!match) {
    return undefined;
  }
  const [, month, day, hour, minute, second, ms] = match.map(Number);
  return new Date(new Date().getFullYear(), month - 1, day, hour, minute, second, ms).getTime();
}

function promptLoggedSince(logPath, sinceMs) {
  try {
    const tail = readFileSync(logPath, 'utf8').slice(-AGY_TAIL_CHARS);
    return tail
      .split('\n')
      .some((line) => line.includes(AGY_PROMPT_MARKER) && (glogTimeMs(line) ?? 0) >= sinceMs);
  } catch {
    return false;
  }
}

// The prompt line can be written a few ms after the hook fires, before this process is even up, so it is matched by
// its timestamp instead of by file position.
async function watchAgyPrompt(json, sinceArg) {
  const payload = parseJson(json);
  const sinceMs = Number(sinceArg) - AGY_SLACK_MS;
  if (!payload || Number.isNaN(sinceMs)) {
    return;
  }
  const deadline = Date.now() + AGY_WATCH_MS;
  while (Date.now() < deadline) {
    const logPath = newestAgyLog(agyLogDir());
    if (logPath && promptLoggedSince(logPath, sinceMs)) {
      await post('agy', 'PermissionPrompt', payload);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, AGY_POLL_MS));
  }
}

async function main() {
  const [provider, event, argvPayload] = process.argv.slice(2);
  if (provider === AGY_WATCH_FLAG) {
    await watchAgyPrompt(event, argvPayload);
  } else if (provider && event) {
    await forward(provider, event, argvPayload);
  }
}

main()
  .catch(() => undefined)
  .finally(() => process.exit(0));
