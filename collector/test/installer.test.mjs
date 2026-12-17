import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  codexNotifyState,
  commandFor,
  install,
  isOurs,
  launcherScript,
  mergeCodex,
  mergeDroid,
  mergeAgy,
  mergeGemini,
  paths,
  status,
  uninstall,
  unmergeCodex,
  unmergeDroid,
  unmergeAgy,
  unmergeGemini,
} from '../cli.mjs';

const HOOK_SCRIPT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'agents-office-hook.mjs',
);
const quiet = () => undefined;
const launcherFile = (dataDir) =>
  join(dataDir, process.platform === 'win32' ? 'agents-office-hook.cmd' : 'agents-office-hook');

function sandbox() {
  const home = mkdtempSync(join(tmpdir(), 'office-home-'));
  return {
    home,
    env: { HOME: home, USERPROFILE: home, OFFICE_DATA_DIR: join(home, '.agents-office') },
  };
}

const existing = {
  theme: 'dark',
  hooks: {
    PreToolUse: [
      {
        matcher: 'Execute',
        hooks: [{ type: 'command', command: 'node /x/cubicle-hook.js droid', timeout: 5 }],
      },
    ],
    Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }],
  },
};

test('merge/unmerge is a perfect round trip and idempotent', () => {
  const once = mergeDroid(existing);
  const twice = mergeDroid(once);
  assert.deepEqual(once, twice, 'installing twice must not duplicate entries');
  assert.equal(once.hooks.PreToolUse.length, 2);
  assert.equal(once.hooks.Stop.length, 2);
  assert.ok(
    once.hooks.SessionStart.some((group) => group.hooks.some((hook) => isOurs(hook.command))),
  );
  assert.deepEqual(unmergeDroid(once), existing, 'unmerge must give back exactly the original');
});

test('reinstalling replaces an older long command with the launcher command', () => {
  const old = {
    hooks: {
      Stop: [
        {
          hooks: [
            {
              type: 'command',
              command: "'/n/node' '/o/agents-office-hook.mjs' droid Stop",
              timeout: 5,
            },
          ],
        },
      ],
    },
  };
  const next = mergeDroid(old, { launcher: '/h/.agents-office/agents-office-hook' });
  const commands = next.hooks.Stop.flatMap((group) => group.hooks.map((hook) => hook.command));
  const expected = commandFor('droid', 'Stop', '/h/.agents-office/agents-office-hook');
  assert.deepEqual(commands, [process.platform === 'win32' ? expected.generic : expected.bash]);
});

test('end to end in a sandbox HOME: install, status, uninstall, backups exist, other hooks untouched', async () => {
  const { home, env } = sandbox();
  const where = paths(env);
  mkdirSync(join(home, '.factory'), { recursive: true });
  mkdirSync(join(home, '.copilot', 'hooks'), { recursive: true });
  writeFileSync(where.droidSettings, JSON.stringify(existing, null, 2));
  writeFileSync(join(home, '.copilot', 'hooks', 'cubicle.json'), '{"version":1,"hooks":{}}');

  await install({ env, log: quiet });
  assert.ok(existsSync(where.copilotFile));
  assert.ok(existsSync(join(where.dataDir, 'collector.json')));
  assert.ok(existsSync(launcherFile(where.dataDir)), 'launcher written');
  assert.deepEqual(status({ env, log: quiet }), {
    copilot: true,
    droid: true,
    gemini: true,
    codex: true,
    agy: true,
  });
  assert.ok(
    readdirSync(join(home, '.factory')).some((name) => name.includes('office-backup')),
    'droid settings backup written',
  );
  const copilot = JSON.parse(readFileSync(where.copilotFile, 'utf8'));
  assert.ok(copilot.hooks.subagentStart && copilot.hooks.notification && copilot.hooks.sessionEnd);
  const token = readFileSync(join(where.dataDir, 'token'), 'utf8').trim();
  assert.ok(
    !JSON.stringify(copilot).includes(token),
    'token must not be embedded in hook commands',
  );

  uninstall({ env, log: quiet });
  assert.deepEqual(status({ env, log: quiet }), {
    copilot: false,
    droid: false,
    gemini: false,
    codex: false,
    agy: false,
  });
  assert.ok(!existsSync(launcherFile(where.dataDir)), 'launcher removed on full uninstall');
  assert.deepEqual(
    JSON.parse(readFileSync(where.droidSettings, 'utf8')),
    existing,
    'user settings restored exactly',
  );
  assert.ok(
    existsSync(join(home, '.copilot', 'hooks', 'cubicle.json')),
    'other tools hook files are never touched',
  );
});

test('refuses to rewrite settings it cannot parse faithfully', async () => {
  const { home, env } = sandbox();
  const where = paths(env);
  mkdirSync(join(home, '.factory'), { recursive: true });
  const jsonc = '{\n // my comment\n "hooks": {}\n}';
  writeFileSync(where.droidSettings, jsonc);
  await assert.rejects(install({ only: 'droid', env, log: quiet }), /not plain JSON/);
  assert.equal(readFileSync(where.droidSettings, 'utf8'), jsonc, 'file untouched on refusal');
});

test('hook commands are short: only the launcher path, provider and event', () => {
  const windows = commandFor(
    'droid',
    'PreToolUse',
    'C:\\Users\\me\\.agents-office\\agents-office-hook.cmd',
    'win32',
  );
  assert.equal(
    windows.generic,
    '"C:\\Users\\me\\.agents-office\\agents-office-hook.cmd" droid PreToolUse',
  );
  const posix = commandFor(
    'droid',
    'PreToolUse',
    "/home/it's/.agents-office/agents-office-hook",
    'linux',
  );
  assert.equal(
    posix.generic,
    `'/home/it'\\''s/.agents-office/agents-office-hook' droid PreToolUse`,
  );
  assert.ok(isOurs(windows.generic) && isOurs(posix.generic));
});

test('the launcher pins the absolute node path because hook shells may not have node on PATH', () => {
  assert.equal(
    launcherScript('/n/bin/node', '/o/hook.mjs', 'linux'),
    "#!/bin/sh\nexec '/n/bin/node' '/o/hook.mjs' \"$@\"\n",
  );
  assert.equal(
    launcherScript('C:\\n\\node.exe', 'C:\\o\\hook.mjs', 'win32'),
    '@echo off\r\n"C:\\n\\node.exe" "C:\\o\\hook.mjs" %*\r\n',
  );
});

function runForwarder(args, stdin, env) {
  return new Promise((resolveRun) => {
    const child = spawn(process.execPath, [HOOK_SCRIPT, ...args], {
      env: { ...process.env, ...env },
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => resolveRun({ code, output }));
    child.stdin.end(stdin);
  });
}

test('forwarder posts the payload with the bearer token and stays silent', async () => {
  const seen = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      seen.push({ url: request.url, auth: request.headers.authorization, body: JSON.parse(body) });
      response.end('{}');
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  const result = await runForwarder(
    ['droid', 'SessionStart'],
    JSON.stringify({ session_id: 's1' }),
    { OFFICE_URL: `http://127.0.0.1:${port}`, OFFICE_TOKEN: 'secret-token' },
  );
  server.close();

  assert.equal(result.code, 0);
  assert.equal(result.output, '', 'must not write to stdout or stderr');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, '/ingest');
  assert.equal(seen[0].auth, 'Bearer secret-token');
  assert.deepEqual(seen[0].body.payload, { session_id: 's1' });
  assert.equal(seen[0].body.provider, 'droid');
  assert.equal(seen[0].body.event, 'SessionStart');
});

test('forwarder exits 0 silently when the dashboard is down, input is not JSON, or no token exists', async () => {
  const { env } = sandbox();
  const down = await runForwarder(['droid', 'Stop'], '{"a":1}', {
    ...env,
    OFFICE_URL: 'http://127.0.0.1:9',
    OFFICE_TOKEN: 't',
    OFFICE_HOOK_TIMEOUT_MS: '300',
  });
  const garbage = await runForwarder(['droid', 'Stop'], 'not json', { ...env, OFFICE_TOKEN: 't' });
  const noToken = await runForwarder(['droid', 'Stop'], '{"a":1}', { ...env, OFFICE_TOKEN: '' });
  for (const result of [down, garbage, noToken]) {
    assert.equal(result.code, 0);
    assert.equal(result.output, '');
  }
});

test('gemini merge round trips, is idempotent and uses millisecond timeouts', () => {
  const settings = {
    theme: 'x',
    hooks: { AfterTool: [{ matcher: '*', hooks: [{ type: 'command', command: 'echo mine' }] }] },
  };
  const once = mergeGemini(settings, { launcher: '/h/.agents-office/agents-office-hook' });
  assert.deepEqual(mergeGemini(once, { launcher: '/h/.agents-office/agents-office-hook' }), once);
  assert.equal(once.hooks.AfterTool.length, 2);
  assert.equal(once.hooks.BeforeAgent[0].hooks[0].timeout, 5000);
  assert.ok(once.hooks.Notification[0].hooks[0].command.endsWith(' gemini Notification'));
  assert.deepEqual(unmergeGemini(once), settings);
});

test('agy merge adds one named entry, is idempotent, keeps other hooks and unmerges exactly', () => {
  const others = {
    linter: { PostToolUse: [{ matcher: 'run_command', hooks: [{ command: './lint.sh' }] }] },
  };
  const once = mergeAgy(others, { launcher: '/h/.agents-office/agents-office-hook' });
  assert.deepEqual(mergeAgy(once, { launcher: '/h/.agents-office/agents-office-hook' }), once);
  assert.deepEqual(once.linter, others.linter);
  const ours = once['agents-office'];
  assert.deepEqual(Object.keys(ours).sort(), [
    'PostToolUse',
    'PreInvocation',
    'PreToolUse',
    'SessionStart',
    'Stop',
  ]);
  assert.equal(ours.PreToolUse[0].matcher, '*');
  assert.ok(ours.PreToolUse[0].hooks[0].command.includes('agy PreToolUse'));
  assert.ok(ours.Stop[0].command.includes('agy Stop'));
  assert.deepEqual(unmergeAgy(once), others);
});

test('codex notify: added before tables, refreshed, removed exactly, foreign notify refused', () => {
  const launcher = '/h/.agents-office/agents-office-hook';
  const original = 'model = "x"\n\n[profiles.a]\nnotify_me = true\n';
  const merged = mergeCodex(original, { launcher });
  assert.equal(codexNotifyState(merged), 'ours');
  assert.ok(merged.indexOf('notify = [') < merged.indexOf('[profiles.a]'), 'must be top level');
  assert.equal(mergeCodex(merged, { launcher }), merged, 'idempotent');
  assert.equal(unmergeCodex(merged).replace(/\n+/g, '\n'), original.replace(/\n+/g, '\n'));
  assert.equal(codexNotifyState('notify = ["/x/mine"]\n'), 'foreign');
  assert.throws(
    () => mergeCodex('notify = ["/x/mine"]\n[a]\n', { launcher }),
    /already sets `notify`/,
  );
  assert.equal(
    codexNotifyState('[a]\nnotify = ["/x"]\n'),
    'none',
    'notify inside a table is not the top-level key',
  );
  assert.match(
    mergeCodex('', { launcher }),
    /^notify = \["\/h\/\.agents-office\/agents-office-hook", "codex", "agent-turn-complete"\]\n$/,
  );
});

test('gemini and codex end to end: backups, refusal on comments and on foreign notify, files untouched', async () => {
  const { home, env } = sandbox();
  const where = paths(env);
  mkdirSync(join(home, '.gemini'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  const geminiOriginal = { general: { vimMode: true } };
  const codexOriginal = 'model = "o"\n';
  writeFileSync(where.geminiSettings, JSON.stringify(geminiOriginal));
  writeFileSync(where.codexConfig, codexOriginal);

  await install({ only: 'gemini', env, log: quiet });
  await install({ only: 'codex', env, log: quiet });
  assert.deepEqual(status({ env, log: quiet }), {
    copilot: false,
    droid: false,
    gemini: true,
    codex: true,
    agy: false,
  });
  assert.ok(readdirSync(join(home, '.gemini')).some((name) => name.includes('office-backup')));
  assert.ok(readdirSync(join(home, '.codex')).some((name) => name.includes('office-backup')));

  uninstall({ env, log: quiet });
  assert.deepEqual(JSON.parse(readFileSync(where.geminiSettings, 'utf8')), geminiOriginal);
  assert.equal(readFileSync(where.codexConfig, 'utf8').replace(/\n+/g, '\n'), codexOriginal);

  const jsonc = '{\n // c\n "hooks": {}\n}';
  writeFileSync(where.geminiSettings, jsonc);
  await assert.rejects(install({ only: 'gemini', env, log: quiet }), /not plain JSON/);
  assert.equal(readFileSync(where.geminiSettings, 'utf8'), jsonc);

  const foreign = 'notify = ["/x/mine"]\n';
  writeFileSync(where.codexConfig, foreign);
  await assert.rejects(install({ only: 'codex', env, log: quiet }), /already sets `notify`/);
  assert.equal(readFileSync(where.codexConfig, 'utf8'), foreign);
  await assert.rejects(install({ only: 'bogus', env, log: quiet }), /unknown --only/);
});

test('forwarder takes the payload from argv when given (Codex) without reading stdin', async () => {
  const seen = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      seen.push(JSON.parse(body));
      response.end('{}');
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  const payload = JSON.stringify({ type: 'agent-turn-complete', 'thread-id': 'th' });
  const result = await runForwarder(['codex', 'agent-turn-complete', payload], '', {
    OFFICE_URL: `http://127.0.0.1:${port}`,
    OFFICE_TOKEN: 't',
  });
  server.close();
  assert.equal(result.code, 0);
  assert.equal(result.output, '');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].provider, 'codex');
  assert.equal(seen[0].payload['thread-id'], 'th');
});

// ---------- standalone install (cli.mjs downloaded without its sibling hook) ----------

const CLI_SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs');

async function withCollectorServer(fn) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url, headers: request.headers });
    if (request.url === '/collector/agents-office-hook.mjs') {
      response.writeHead(200, { 'content-type': 'text/javascript' });
      response.end(readFileSync(HOOK_SCRIPT));
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`, requests);
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}

function runNode(args, env) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { env: { PATH: process.env.PATH, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => done({ code, out }));
  });
}

test('standalone cli.mjs from a temp dir downloads the hook, pins launcher to ~/.agents-office, uninstall cleans up', async () => {
  const { home, env } = sandbox();
  const lonely = mkdtempSync(join(tmpdir(), 'office-cli-'));
  const standalone = join(lonely, 'agents-office-cli.mjs');
  writeFileSync(standalone, readFileSync(CLI_SCRIPT));
  const where = paths(env);
  await withCollectorServer(async (origin, requests) => {
    const result = await runNode(
      [standalone, 'install', '--url', origin, '--token', 'tok-123'],
      env,
    );
    assert.equal(result.code, 0, result.out);
    assert.ok(requests.some((r) => r.url === '/collector/agents-office-hook.mjs'));
    const hook = join(where.dataDir, 'agents-office-hook.mjs');
    assert.equal(readFileSync(hook, 'utf8'), readFileSync(HOOK_SCRIPT, 'utf8'));
    const launcher = readFileSync(launcherFile(where.dataDir), 'utf8');
    assert.ok(launcher.includes(hook), 'launcher pinned to the data dir copy');
    assert.ok(!launcher.includes(lonely), 'launcher does not reference the download location');
    assert.equal(
      JSON.parse(readFileSync(join(where.dataDir, 'collector.json'), 'utf8')).url,
      origin,
    );

    const removed = await runNode([standalone, 'uninstall'], env);
    assert.equal(removed.code, 0, removed.out);
    assert.ok(!existsSync(hook), 'hook copy removed');
    assert.ok(!existsSync(launcherFile(where.dataDir)));
  });
  assert.ok(existsSync(home));
});

test('standalone install fails cleanly, touching nothing, when the hook cannot be downloaded', async () => {
  const { env } = sandbox();
  const lonely = mkdtempSync(join(tmpdir(), 'office-cli-'));
  const standalone = join(lonely, 'cli.mjs');
  writeFileSync(standalone, readFileSync(CLI_SCRIPT));
  const where = paths(env);
  const missing = createServer((_request, response) => response.writeHead(404).end());
  await new Promise((done) => missing.listen(0, '127.0.0.1', done));
  try {
    const origin = `http://127.0.0.1:${missing.address().port}`;
    const result = await runNode([standalone, 'install', '--url', origin], env);
    assert.equal(result.code, 1);
    assert.match(result.out, /HTTP 404/);
    assert.ok(!existsSync(where.copilotFile));
    assert.ok(!existsSync(join(where.dataDir, 'collector.json')));
  } finally {
    missing.closeAllConnections();
    await new Promise((done) => missing.close(done));
  }
});

test('repo install also copies the hook into the data dir and pins the launcher to it', async () => {
  const { env } = sandbox();
  const where = paths(env);
  await install({ only: 'copilot', env, log: quiet });
  const hook = join(where.dataDir, 'agents-office-hook.mjs');
  assert.ok(existsSync(hook));
  assert.ok(readFileSync(launcherFile(where.dataDir), 'utf8').includes(hook));
});
