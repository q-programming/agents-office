// Cross-platform `docker compose up`: shares the host's ingest token with the container and, where the CLIs' session
// folders can be mounted at their host path (Linux, macOS, WSL), adds the transcript mounts.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const env = { ...process.env };
const dataDir = env.OFFICE_DATA_DIR || join(homedir(), '.agents-office');
if (!env.OFFICE_TOKEN) {
  const tokenFile = join(dataDir, 'token');
  env.OFFICE_TOKEN = existsSync(tokenFile) ? readFileSync(tokenFile, 'utf8').trim() : '';
}
if (!env.OFFICE_TOKEN) {
  console.warn(
    'No ingest token found. Run `npm run hooks:install` first, or hooks will fail with 401.',
  );
}

const files = ['-f', 'docker-compose.yml'];
if (process.platform === 'win32') {
  // A Windows host path cannot be mounted at the same path inside the Linux container, so labels fall back to generic.
  console.warn('Windows host: transcript mounts skipped, sub-agents get generic labels.');
} else {
  env.HOME = homedir();
  if (typeof process.getuid === 'function') {
    env.OFFICE_UID ||= String(process.getuid());
    env.OFFICE_GID ||= String(process.getgid());
  }
  for (const dir of ['.factory/sessions', '.copilot/session-state']) {
    mkdirSync(join(homedir(), dir), { recursive: true });
  }
  files.push('-f', 'docker-compose.transcripts.yml');
}

const result = spawnSync('docker', ['compose', ...files, 'up', '-d', '--build'], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
