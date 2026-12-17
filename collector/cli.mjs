#!/usr/bin/env node
// Install/uninstall/status for the agents-office hooks. Additive and reversible.
import { randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = 'agents-office-hook';
const SELF_DIR = dirname(fileURLToPath(import.meta.url));
const HOOK_NAME = 'agents-office-hook.mjs';
const SIBLING_HOOK = resolve(SELF_DIR, HOOK_NAME);
const FETCH_TIMEOUT_MS = 10_000;
const MAX_HOOK_BYTES = 256 * 1024;
const DEFAULT_URL = 'http://127.0.0.1:3333';
const COPILOT_TIMEOUT_SEC = 3;
const DROID_TIMEOUT_SEC = 5;
const TOKEN_BYTES = 24;
const MODE_PRIVATE_FILE = 0o600;
const MODE_PRIVATE_DIR = 0o700;
const MODE_PUBLIC_FILE = 0o644;
const MODE_EXECUTABLE_FILE = 0o755;

const GEMINI_TIMEOUT_MS = 5000;

const Target = Object.freeze({
  Copilot: 'copilot',
  Droid: 'droid',
  Gemini: 'gemini',
  Codex: 'codex',
  Agy: 'agy',
});
const TARGETS = Object.values(Target);

export const COPILOT_EVENTS = [
  'sessionStart',
  'sessionEnd',
  'userPromptSubmitted',
  'preToolUse',
  'postToolUse',
  'postToolUseFailure',
  'agentStop',
  'subagentStart',
  'subagentStop',
  'notification',
  'permissionRequest',
  'errorOccurred',
];

export const DROID_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'Notification',
  'Stop',
  'SubagentStop',
];

// UNVERIFIED against a live CLI: names and settings layout come from the Gemini CLI hooks docs.
export const GEMINI_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'BeforeAgent',
  'AfterAgent',
  'BeforeTool',
  'AfterTool',
  'Notification',
];

// Antigravity CLI: tool events take a matcher group, the others are a flat handler list.
export const AGY_TOOL_EVENTS = ['PreToolUse', 'PostToolUse'];
export const AGY_FLAT_EVENTS = ['SessionStart', 'PreInvocation', 'Stop'];
const AGY_HOOK_NAME = 'agents-office';
const AGY_TIMEOUT_SEC = 5;

// UNVERIFIED against a live CLI: Codex runs `notify` with one JSON argument, only for this event type.
export const CODEX_EVENT = 'agent-turn-complete';

const LAUNCHER_NAME = 'agents-office-hook';

const quotePosix = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;
const quotePowerShell = (value) => `'${String(value).replace(/'/g, "''")}'`;
const quoteWindowsCmd = (value) => `"${String(value).replace(/"/g, '""')}"`;

/**
 * Hook commands call a tiny launcher instead of spelling out the node and script paths, so the CLIs print a short line
 * (`~/.agents-office/agents-office-hook droid Stop`). The launcher pins the absolute node path because nvm-style installs are
 * not on PATH in the non-interactive shells that run hooks. The launcher name carries the marker so uninstall finds our entries.
 * `bash` and `powershell` are what Copilot expects; `generic` is the single string Droid runs through the platform shell.
 */
export function commandFor(
  provider,
  event,
  launcher = launcherPath(),
  platform = process.platform,
) {
  const bash = [quotePosix(launcher), provider, event].join(' ');
  const powershell = `& ${[quotePowerShell(launcher), provider, event].join(' ')}`;
  const generic =
    platform === 'win32' ? [quoteWindowsCmd(launcher), provider, event].join(' ') : bash;
  return { bash, powershell, generic };
}

function launcherPath(dataDir = paths().dataDir, platform = process.platform) {
  return join(dataDir, platform === 'win32' ? `${LAUNCHER_NAME}.cmd` : LAUNCHER_NAME);
}

export function launcherScript(
  node = process.env.OFFICE_NODE || process.execPath,
  hook = hookPath(),
  platform = process.platform,
) {
  if (platform === 'win32') {
    return `@echo off\r\n${quoteWindowsCmd(node)} ${quoteWindowsCmd(hook)} %*\r\n`;
  }
  return `#!/bin/sh\nexec ${quotePosix(node)} ${quotePosix(hook)} "$@"\n`;
}

/** The hook copy that launchers run. It lives in the data dir so hooks survive moving or deleting the checkout. */
function hookPath(dataDir = paths().dataDir) {
  return join(dataDir, HOOK_NAME);
}

/** Copies the sibling hook when present (repo flow); otherwise downloads it from the dashboard. */
async function installHookCopy(dataDir, url, fetchImpl) {
  const target = hookPath(dataDir);
  let source;
  if (existsSync(SIBLING_HOOK)) {
    source = readFileSync(SIBLING_HOOK);
  } else {
    const base = (url || DEFAULT_URL).replace(/\/$/, '');
    let response;
    try {
      response = await fetchImpl(`${base}/collector/${HOOK_NAME}`, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (error) {
      throw new Error(
        `could not download ${HOOK_NAME} from ${base} (${error.message}). Pass --url of a running dashboard.`,
        { cause: error },
      );
    }
    if (!response.ok) {
      throw new Error(`could not download ${HOOK_NAME} from ${base}: HTTP ${response.status}`);
    }
    source = Buffer.from(await response.arrayBuffer());
    if (source.length === 0 || source.length > MAX_HOOK_BYTES) {
      throw new Error(`downloaded ${HOOK_NAME} has an unexpected size`);
    }
  }
  writeAtomic(target, source, MODE_EXECUTABLE_FILE);
  return target;
}

function writeLauncher(dataDir) {
  const target = launcherPath(dataDir);
  writeAtomic(target, launcherScript(undefined, hookPath(dataDir)), MODE_EXECUTABLE_FILE);
  return target;
}

export function isOurs(command) {
  return typeof command === 'string' && command.includes(MARKER);
}

// ---------- Copilot: our own file in ~/.copilot/hooks (never merged with anyone else's) ----------

export function copilotConfig(options = {}) {
  const hooks = {};
  for (const event of COPILOT_EVENTS) {
    const { bash, powershell } = commandFor(Target.Copilot, event, options.launcher);
    hooks[event] = [{ type: 'command', bash, powershell, timeoutSec: COPILOT_TIMEOUT_SEC }];
  }
  return { version: 1, hooks };
}

// ---------- Droid: merge into ~/.factory/settings.json hooks, preserving everything else ----------

function groupHasOurHook(group) {
  return (group.hooks ?? []).some((hook) => isOurs(hook.command));
}

/** Our own entries are dropped and re-added, so reinstalling migrates an older (longer) command to the current one. */
export function mergeDroid(settings, options = {}) {
  return mergeHooks(
    settings,
    Target.Droid,
    DROID_EVENTS,
    { type: 'command', timeout: DROID_TIMEOUT_SEC },
    options,
  );
}

function mergeHooks(settings, provider, events, hookFields, options) {
  const merged = unmergeDroid(settings);
  merged.hooks ??= {};
  for (const event of events) {
    const groups = (merged.hooks[event] ??= []);
    const { generic } = commandFor(provider, event, options.launcher, options.platform);
    groups.push({ hooks: [{ ...hookFields, command: generic }] });
  }
  return merged;
}

// ---------- Gemini: same settings.hooks layout as Droid, timeout in milliseconds ----------

export function mergeGemini(settings, options = {}) {
  return mergeHooks(
    settings,
    Target.Gemini,
    GEMINI_EVENTS,
    { name: LAUNCHER_NAME, type: 'command', timeout: GEMINI_TIMEOUT_MS },
    options,
  );
}

export function unmergeGemini(settings) {
  const cleaned = unmergeDroid(settings);
  if (cleaned.hooks && Object.keys(cleaned.hooks).length === 0) {
    delete cleaned.hooks;
  }
  return cleaned;
}

// ---------- Antigravity CLI: one named entry in ~/.gemini/config/hooks.json, other hooks untouched ----------

export function mergeAgy(hooksFile, options = {}) {
  const handler = (event) => ({
    type: 'command',
    command: commandFor(Target.Agy, event, options.launcher, options.platform).generic,
    timeout: AGY_TIMEOUT_SEC,
  });
  const entry = {};
  for (const event of AGY_TOOL_EVENTS) {
    entry[event] = [{ matcher: '*', hooks: [handler(event)] }];
  }
  for (const event of AGY_FLAT_EVENTS) {
    entry[event] = [handler(event)];
  }
  return { ...unmergeAgy(hooksFile), [AGY_HOOK_NAME]: entry };
}

export function unmergeAgy(hooksFile) {
  const { [AGY_HOOK_NAME]: _ours, ...rest } = hooksFile;
  return rest;
}

// ---------- Codex: a top-level `notify = [...]` line in ~/.codex/config.toml ----------

const TOML_TABLE_HEADER = /^[ \t]*\[\[?[ \t]*[A-Za-z_][\w.\- ]*\]\]?[ \t]*(#.*)?$/m;
const TOML_NOTIFY = /^[ \t]*notify[ \t]*=/m;

/** Top-level keys live before the first table header. Returns the index where that region ends. */
function topLevelEnd(text) {
  const header = TOML_TABLE_HEADER.exec(text);
  return header ? header.index : text.length;
}

export function codexNotifyLine(launcher = launcherPath()) {
  return `notify = [${[launcher, Target.Codex, CODEX_EVENT].map((part) => JSON.stringify(part)).join(', ')}]`;
}

/** Returns { state: 'none' | 'ours' | 'foreign' } describing the top-level notify setting. */
export function codexNotifyState(text) {
  const top = text.slice(0, topLevelEnd(text));
  const match = TOML_NOTIFY.exec(top);
  if (!match) {
    return 'none';
  }
  const line = top.slice(match.index).split('\n', 1)[0];
  return isOurs(line) ? 'ours' : 'foreign';
}

/** Adds or refreshes our notify line. Throws when another notify exists; never rewrites anything else. */
export function mergeCodex(text, options = {}) {
  const state = codexNotifyState(text);
  if (state === 'foreign') {
    throw new Error(
      'Codex config.toml already sets `notify`. Refusing to replace it; chain our forwarder from your existing notify program or remove it first (see README).',
    );
  }
  const line = codexNotifyLine(options.launcher);
  const base = state === 'ours' ? unmergeCodex(text) : text;
  const end = topLevelEnd(base);
  const before = base.slice(0, end).replace(/\n+$/, '');
  const rest = base.slice(end);
  const head = before.length > 0 ? `${before}\n${line}\n` : `${line}\n`;
  return rest.length > 0 ? `${head}\n${rest}` : head;
}

export function unmergeCodex(text) {
  return text
    .split('\n')
    .filter((line) => !(TOML_NOTIFY.test(line) && isOurs(line)))
    .join('\n');
}

export function unmergeDroid(settings) {
  const cleaned = structuredClone(settings);
  if (!cleaned.hooks) {
    return cleaned;
  }
  for (const [event, groups] of Object.entries(cleaned.hooks)) {
    if (!Array.isArray(groups)) {
      continue;
    }
    const kept = groups
      .map((group) => ({
        ...group,
        hooks: (group.hooks ?? []).filter((hook) => !isOurs(hook.command)),
      }))
      .filter((group) => group.hooks.length > 0);
    if (kept.length > 0) {
      cleaned.hooks[event] = kept;
    } else {
      delete cleaned.hooks[event];
    }
  }
  return cleaned;
}

// ---------- file helpers ----------

const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

function backup(file) {
  if (!existsSync(file)) {
    return undefined;
  }
  const copy = `${file}.office-backup-${timestamp()}`;
  copyFileSync(file, copy);
  return copy;
}

function writeAtomic(file, text, mode) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  writeFileSync(temporary, text, { mode });
  renameSync(temporary, file);
}

const toJson = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** settings.json may contain comments or a BOM (JSONC). Refuse to touch what cannot be parsed faithfully. */
function readJson(file) {
  if (!existsSync(file)) {
    return {};
  }
  const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      `${file} is not plain JSON (comments?). Refusing to rewrite it; add the hooks manually (see README).`,
    );
  }
}

export function paths(env = process.env) {
  const home = env.HOME || env.USERPROFILE || homedir();
  return {
    copilotFile: join(env.COPILOT_HOME || join(home, '.copilot'), 'hooks', 'agents-office.json'),
    droidSettings: join(env.FACTORY_HOME || join(home, '.factory'), 'settings.json'),
    geminiSettings: join(env.GEMINI_HOME || join(home, '.gemini'), 'settings.json'),
    codexConfig: join(env.CODEX_HOME || join(home, '.codex'), 'config.toml'),
    agyHooks: join(env.GEMINI_HOME || join(home, '.gemini'), 'config', 'hooks.json'),
    dataDir: env.OFFICE_DATA_DIR || join(home, '.agents-office'),
  };
}

function checkOnly(only) {
  if (only && !TARGETS.includes(only)) {
    throw new Error(`unknown --only value "${only}" (expected ${TARGETS.join('|')})`);
  }
}

const wants = (only, target) => !only || only === target;

function resolveToken(tokenFile, requested) {
  if (requested) {
    return requested;
  }
  if (existsSync(tokenFile)) {
    return readFileSync(tokenFile, 'utf8').trim();
  }
  return randomBytes(TOKEN_BYTES).toString('hex');
}

/** The forwarder reads url and token from here, so hook commands never contain the secret. */
function warnIfInsecureUrl(url) {
  try {
    const { protocol, hostname } = new URL(url);
    const loopback = ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname);
    if (protocol === 'http:' && !loopback) {
      console.error(
        `warning: ${url} is plain http to a non-loopback host; the ingest token is sent unencrypted. Prefer https or a trusted network.`,
      );
    }
  } catch {
    // An invalid URL is reported when the forwarder first runs.
  }
}

function writeCollectorConfig(dataDir, url, token) {
  if (url) {
    warnIfInsecureUrl(url);
  }
  mkdirSync(dataDir, { recursive: true, mode: MODE_PRIVATE_DIR });
  const tokenFile = join(dataDir, 'token');
  const resolved = resolveToken(tokenFile, token);
  writeAtomic(
    join(dataDir, 'collector.json'),
    toJson({ url: url || DEFAULT_URL, token: resolved }),
    MODE_PRIVATE_FILE,
  );
  if (!existsSync(tokenFile)) {
    writeAtomic(tokenFile, `${resolved}\n`, MODE_PRIVATE_FILE);
  }
}

function installCopilot(target, launcher) {
  backup(target);
  writeAtomic(target, toJson(copilotConfig({ launcher })), MODE_PUBLIC_FILE);
  return target;
}

function installDroid(target, launcher) {
  const current = readJson(target);
  const saved = backup(target);
  writeAtomic(target, toJson(mergeDroid(current, { launcher })), MODE_PRIVATE_FILE);
  return saved ? `${target} (backup: ${saved})` : target;
}

function installGemini(target, launcher) {
  const current = readJson(target);
  const saved = backup(target);
  writeAtomic(target, toJson(mergeGemini(current, { launcher })), MODE_PRIVATE_FILE);
  return saved ? `${target} (backup: ${saved})` : target;
}

function installAgy(target, launcher) {
  const current = readJson(target);
  const saved = backup(target);
  writeAtomic(target, toJson(mergeAgy(current, { launcher })), MODE_PRIVATE_FILE);
  return saved ? `${target} (backup: ${saved})` : target;
}

function installCodex(target, launcher) {
  const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
  const next = mergeCodex(current, { launcher });
  const saved = backup(target);
  writeAtomic(target, next, MODE_PRIVATE_FILE);
  return saved ? `${target} (backup: ${saved})` : target;
}

export async function install({
  only,
  url,
  token,
  env = process.env,
  log = console.log,
  fetchImpl = fetch,
} = {}) {
  const where = paths(env);
  const done = [];
  checkOnly(only);
  // Download first so a failure leaves the machine untouched.
  await installHookCopy(where.dataDir, url, fetchImpl);
  writeCollectorConfig(where.dataDir, url, token);
  const launcher = writeLauncher(where.dataDir);
  if (wants(only, Target.Copilot)) {
    done.push(installCopilot(where.copilotFile, launcher));
  }
  if (wants(only, Target.Droid)) {
    done.push(installDroid(where.droidSettings, launcher));
  }
  if (wants(only, Target.Gemini)) {
    done.push(installGemini(where.geminiSettings, launcher));
  }
  if (wants(only, Target.Codex)) {
    done.push(installCodex(where.codexConfig, launcher));
  }
  if (wants(only, Target.Agy)) {
    done.push(installAgy(where.agyHooks, launcher));
  }
  log(`Installed hooks:\n  ${done.join('\n  ')}`);
  log('Existing hooks were preserved. Restart running CLI sessions to pick up hook changes.');
  return done;
}

function uninstallCopilot(target) {
  if (!existsSync(target)) {
    return undefined;
  }
  unlinkSync(target);
  return `removed ${target}`;
}

function uninstallDroid(target) {
  if (!existsSync(target)) {
    return undefined;
  }
  const current = readJson(target);
  const next = unmergeDroid(current);
  if (JSON.stringify(current) === JSON.stringify(next)) {
    return undefined;
  }
  backup(target);
  writeAtomic(target, toJson(next), MODE_PRIVATE_FILE);
  return `cleaned ${target}`;
}

function uninstallGemini(target) {
  if (!existsSync(target)) {
    return undefined;
  }
  const current = readJson(target);
  const next = unmergeGemini(current);
  if (JSON.stringify(current) === JSON.stringify(next)) {
    return undefined;
  }
  backup(target);
  writeAtomic(target, toJson(next), MODE_PRIVATE_FILE);
  return `cleaned ${target}`;
}

function uninstallAgy(target) {
  if (!existsSync(target)) {
    return undefined;
  }
  const current = readJson(target);
  const next = unmergeAgy(current);
  if (JSON.stringify(current) === JSON.stringify(next)) {
    return undefined;
  }
  backup(target);
  writeAtomic(target, toJson(next), MODE_PRIVATE_FILE);
  return `cleaned ${target}`;
}

function uninstallCodex(target) {
  if (!existsSync(target)) {
    return undefined;
  }
  const current = readFileSync(target, 'utf8');
  const next = unmergeCodex(current);
  if (current === next) {
    return undefined;
  }
  backup(target);
  writeAtomic(target, next, MODE_PRIVATE_FILE);
  return `cleaned ${target}`;
}

export function uninstall({ only, env = process.env, log = console.log } = {}) {
  const where = paths(env);
  const done = [];
  checkOnly(only);
  if (wants(only, Target.Copilot)) {
    done.push(uninstallCopilot(where.copilotFile));
  }
  if (wants(only, Target.Droid)) {
    done.push(uninstallDroid(where.droidSettings));
  }
  if (wants(only, Target.Gemini)) {
    done.push(uninstallGemini(where.geminiSettings));
  }
  if (wants(only, Target.Codex)) {
    done.push(uninstallCodex(where.codexConfig));
  }
  if (wants(only, Target.Agy)) {
    done.push(uninstallAgy(where.agyHooks));
  }
  if (!only) {
    const launcher = launcherPath(where.dataDir);
    if (existsSync(launcher)) {
      unlinkSync(launcher);
      done.push(`removed ${launcher}`);
    }
    const hook = hookPath(where.dataDir);
    if (existsSync(hook)) {
      unlinkSync(hook);
      done.push(`removed ${hook}`);
    }
  }
  const removed = done.filter(Boolean);
  log(removed.length > 0 ? removed.join('\n') : 'Nothing to remove.');
  return removed;
}

function droidHooksInstalled(settingsFile) {
  try {
    return Object.values(readJson(settingsFile).hooks ?? {}).some(
      (groups) => Array.isArray(groups) && groups.some(groupHasOurHook),
    );
  } catch {
    // Unparseable settings: report "not installed" rather than failing a read-only command.
    return false;
  }
}

function agyInstalled(file) {
  try {
    return AGY_HOOK_NAME in readJson(file);
  } catch {
    return false;
  }
}

function codexInstalled(file) {
  try {
    return codexNotifyState(readFileSync(file, 'utf8')) === 'ours';
  } catch {
    return false;
  }
}

export function status({ env = process.env, log = console.log } = {}) {
  const where = paths(env);
  const copilot = existsSync(where.copilotFile);
  const droid = droidHooksInstalled(where.droidSettings);
  const gemini = droidHooksInstalled(where.geminiSettings);
  const codex = codexInstalled(where.codexConfig);
  const agy = agyInstalled(where.agyHooks);
  log(`copilot hooks: ${copilot ? `installed (${where.copilotFile})` : 'not installed'}`);
  log(`droid hooks:   ${droid ? `installed (${where.droidSettings})` : 'not installed'}`);
  log(`gemini hooks:  ${gemini ? `installed (${where.geminiSettings})` : 'not installed'}`);
  log(`codex notify:  ${codex ? `installed (${where.codexConfig})` : 'not installed'}`);
  log(`agy hooks:     ${agy ? `installed (${where.agyHooks})` : 'not installed'}`);
  return { copilot, droid, gemini, codex, agy };
}

// ---------- command line ----------

const USAGE =
  'usage: cli.mjs <install|uninstall|status> [--only copilot|droid|gemini|codex|agy] [--url http://host:3333] [--token T]';

function flagValue(args, name) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

async function runCli(args) {
  const [command] = args;
  const only = flagValue(args, 'only');
  switch (command) {
    case 'install':
      await install({
        only,
        url: flagValue(args, 'url'),
        token: flagValue(args, 'token') || process.env.OFFICE_TOKEN || undefined,
      });
      return 0;
    case 'uninstall':
      uninstall({ only });
      return 0;
    case 'status':
      status();
      return 0;
    default:
      console.log(USAGE);
      return command ? 1 : 0;
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  // import.meta.url is symlink-resolved (e.g. macOS /var -> /private/var), argv[1] is not.
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isMainModule()) {
  try {
    process.exitCode = await runCli(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
  }
}
