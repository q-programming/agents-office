import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

const DEFAULT_PORT = 3333;
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_STALE_MS = 15 * 60_000;
const DEFAULT_PRUNE_MS = 30 * 60_000;
const DEFAULT_CHILD_PRUNE_MS = 2 * 60_000;
const TOKEN_BYTES = 24;
const MIN_TOKEN_LENGTH = 16;
const PRIVATE_DIR_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

/** Nearest ancestor holding a package.json: the server package in dev (src/config) and in the bundle (dist). */
function findPackageRoot(start: string): string {
  let current = start;
  while (!existsSync(join(current, 'package.json')) && dirname(current) !== current) {
    current = dirname(current);
  }
  return current;
}

function resolveCollectorDir(env: NodeJS.ProcessEnv): string {
  if (env.OFFICE_COLLECTOR_DIR) {
    return env.OFFICE_COLLECTOR_DIR;
  }
  const here = import.meta.dirname;
  const beside = join(here, 'collector');
  // Image: /app/index.js with /app/collector. Dev and local build: <repo>/collector.
  return existsSync(beside) ? beside : join(findPackageRoot(here), '..', 'collector');
}

function resolveVersion(env: NodeJS.ProcessEnv): string {
  if (env.OFFICE_VERSION) {
    return env.OFFICE_VERSION;
  }
  try {
    const manifest = JSON.parse(
      readFileSync(join(findPackageRoot(import.meta.dirname), 'package.json'), 'utf8'),
    ) as { version?: unknown };
    return typeof manifest.version === 'string' ? manifest.version : 'dev';
  } catch {
    return 'dev';
  }
}

/** Runtime settings, read from OFFICE_* environment variables. */
export interface Config {
  host: string;
  port: number;
  token: string;
  dataDir: string;
  webDir: string;
  /** Directory holding cli.mjs and agents-office-hook.mjs, served under /collector/. */
  collectorDir: string;
  /** Server version: OFFICE_VERSION, else the package version, else "dev". */
  version: string;
  debug: boolean;
  staleAfterMs: number;
  pruneAfterMs: number;
  childPruneAfterMs: number;
  extraTranscriptRoots: string[];
  /** Extra Host header values (hostname without port, lowercase) accepted besides loopback. */
  allowedHosts?: string[];
}

export function resolveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.OFFICE_DATA_DIR || join(homedir(), '.agents-office');
}

/** The token persists across restarts so already-installed hooks keep working. */
export function loadToken(dir: string, env: NodeJS.ProcessEnv = process.env): string {
  if (env.OFFICE_TOKEN) {
    if (env.OFFICE_TOKEN.length < MIN_TOKEN_LENGTH) {
      throw new Error(`OFFICE_TOKEN must be at least ${MIN_TOKEN_LENGTH} characters long`);
    }
    return env.OFFICE_TOKEN;
  }
  mkdirSync(dir, { recursive: true, mode: PRIVATE_DIR_MODE });
  const file = join(dir, 'token');
  if (existsSync(file)) {
    const stored = readFileSync(file, 'utf8').trim();
    if (stored.length >= MIN_TOKEN_LENGTH) {
      return stored;
    }
  }
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  writeFileSync(file, `${token}\n`, { mode: PRIVATE_FILE_MODE });
  try {
    chmodSync(file, PRIVATE_FILE_MODE);
  } catch {
    // chmod is not meaningful on Windows file systems.
  }
  return token;
}

const LOOPBACK_BIND_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '::1']);

function numberFromEnv(env: NodeJS.ProcessEnv, names: string[], fallback: number): number {
  for (const name of names) {
    const raw = env[name];
    if (raw) {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`${name} must be a non-negative number, got "${raw}"`);
      }
      return value;
    }
  }
  return fallback;
}

function parseAllowedHosts(raw: string): string[] {
  const hosts = raw.split(',').map((host) => host.trim().toLowerCase());
  for (const host of hosts) {
    if (host === '' || host === '*' || /[/\s]/.test(host)) {
      throw new Error(
        `OFFICE_ALLOWED_HOSTS entries must be plain host names without wildcards, slashes or spaces, got "${host}"`,
      );
    }
  }
  return hosts;
}

/** Builds the config from the environment, creating the data directory and token file when missing. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dataDir = resolveDataDir(env);
  const host = env.OFFICE_HOST || DEFAULT_HOST;
  if (!LOOPBACK_BIND_HOSTS.has(host) && env.OFFICE_ALLOW_REMOTE !== '1') {
    throw new Error(
      `OFFICE_HOST=${host} exposes the dashboard beyond loopback. Set OFFICE_ALLOW_REMOTE=1 to confirm.`,
    );
  }
  return {
    host,
    port: numberFromEnv(env, ['OFFICE_PORT', 'PORT'], DEFAULT_PORT),
    token: loadToken(dataDir, env),
    dataDir,
    webDir: env.OFFICE_WEB_DIR || join(findPackageRoot(import.meta.dirname), '..', 'web', 'dist'),
    collectorDir: resolveCollectorDir(env),
    version: resolveVersion(env),
    debug: env.OFFICE_DEBUG === '1',
    staleAfterMs: numberFromEnv(env, ['OFFICE_STALE_MS'], DEFAULT_STALE_MS),
    pruneAfterMs: numberFromEnv(env, ['OFFICE_PRUNE_MS'], DEFAULT_PRUNE_MS),
    childPruneAfterMs: numberFromEnv(env, ['OFFICE_CHILD_PRUNE_MS'], DEFAULT_CHILD_PRUNE_MS),
    extraTranscriptRoots: (env.OFFICE_TRANSCRIPT_ROOTS || '').split(delimiter).filter(Boolean),
    allowedHosts: env.OFFICE_ALLOWED_HOSTS ? parseAllowedHosts(env.OFFICE_ALLOWED_HOSTS) : [],
  };
}
