import { lstat, open, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { Provider } from '@office/shared';

const DROID_HEAD_BYTES = 8 * 1024;
const COPILOT_HEAD_BYTES = 256 * 1024;
const WORKSPACE_YAML_BYTES = 8 * 1024;
const MAX_LABEL_LENGTH = 60;
const TRANSCRIPT_EXTENSION = /\.jsonl$/;

function stateRoots(extraRoots: string[]): string[] {
  return [
    resolve(homedir(), '.factory'),
    resolve(homedir(), '.copilot'),
    resolve(homedir(), '.gemini'),
    resolve(homedir(), '.codex'),
    ...extraRoots.map((root) => resolve(root)),
  ];
}

/** Real path of `path`; a not-yet-written file resolves through its parent directory (never through a dangling link). */
async function realTarget(path: string): Promise<string | undefined> {
  try {
    return await realpath(path);
  } catch {
    try {
      await lstat(path);
      return undefined;
    } catch {
      try {
        return join(await realpath(dirname(path)), basename(path));
      } catch {
        return undefined;
      }
    }
  }
}

/** Payload paths are untrusted, so transcripts are only read from inside the CLIs' own state directories. */
export async function isAllowedTranscript(
  path: string,
  extraRoots: string[] = [],
): Promise<boolean> {
  if (!TRANSCRIPT_EXTENSION.test(path)) {
    return false;
  }
  const target = await realTarget(resolve(path));
  if (target === undefined) {
    return false;
  }
  for (const lexicalRoot of stateRoots(extraRoots)) {
    try {
      const root = await realpath(lexicalRoot);
      if (target.startsWith(root + sep) && TRANSCRIPT_EXTENSION.test(target)) {
        return true;
      }
    } catch {
      // A missing root cannot contain the file.
    }
  }
  return false;
}

async function readHead(path: string, bytes: number): Promise<string> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
    return buffer.subarray(0, bytesRead).toString('utf8');
  } finally {
    await handle.close();
  }
}

function toLabel(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > MAX_LABEL_LENGTH
    ? `${collapsed.slice(0, MAX_LABEL_LENGTH - 1)}…`
    : collapsed;
}

interface DroidSessionStart {
  type?: string;
  title?: string;
}

interface CopilotSubagentStarted {
  type?: string;
  agentId?: string;
  data?: { agentDisplayName?: string; agentDescription?: string };
}

/** Droid: the first line of a child transcript is a session_start record carrying the delegated task title. */
export async function droidTaskLabel(
  path: string,
  extraRoots: string[] = [],
): Promise<string | undefined> {
  if (!(await isAllowedTranscript(path, extraRoots))) {
    return undefined;
  }
  try {
    const firstLine = (await readHead(path, DROID_HEAD_BYTES)).split('\n', 1)[0] ?? '';
    const record = JSON.parse(firstLine) as DroidSessionStart;
    const isStartRecord =
      record.type === 'session_start' &&
      typeof record.title === 'string' &&
      record.title.length > 0;
    return isStartRecord && record.title ? toLabel(record.title) : undefined;
  } catch {
    // The transcript may not be written yet, or the line may be partial.
    return undefined;
  }
}

/** Copilot: events.jsonl holds subagent.started with the agentId at top level and a display name in data. */
export async function copilotTaskLabel(
  path: string,
  agentId: string,
  extraRoots: string[] = [],
): Promise<string | undefined> {
  if (!(await isAllowedTranscript(path, extraRoots))) {
    return undefined;
  }
  try {
    const head = await readHead(path, COPILOT_HEAD_BYTES);
    for (const line of head.split('\n')) {
      const mightMatch = line.includes('subagent.started') && line.includes(agentId);
      if (!mightMatch) {
        continue;
      }
      const record = JSON.parse(line) as CopilotSubagentStarted;
      if (record.type !== 'subagent.started' || record.agentId !== agentId) {
        continue;
      }
      const label = [record.data?.agentDisplayName, record.data?.agentDescription]
        .filter(Boolean)
        .join(': ');
      if (label) {
        return toLabel(label);
      }
    }
  } catch {
    // The last line may be partial while the CLI is still writing.
    return undefined;
  }
  return undefined;
}

/** Copilot keeps the session name next to events.jsonl, as `name:` in workspace.yaml. */
async function copilotSessionTitle(
  transcriptPath: string,
  extraRoots: string[],
): Promise<string | undefined> {
  if (!(await isAllowedTranscript(transcriptPath, extraRoots))) {
    return undefined;
  }
  try {
    const yaml = await readHead(
      resolve(dirname(transcriptPath), 'workspace.yaml'),
      WORKSPACE_YAML_BYTES,
    );
    const match = /^name:\s*(.+)$/m.exec(yaml);
    const raw = match?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
    return raw ? toLabel(raw) : undefined;
  } catch {
    return undefined;
  }
}

const SAFE_SESSION_ID = /^[\w-]+$/;

/**
 * The title the CLI shows for a root session, read from its own files. Best effort.
 * Copilot only sends transcriptPath on some root hooks, but its session folder is named after the session id.
 */
export async function lookupSessionTitle(
  provider: Provider,
  sessionId: string,
  transcriptPath: string | undefined,
  extraRoots: string[] = [],
): Promise<string | undefined> {
  switch (provider) {
    case Provider.Droid:
      return transcriptPath ? droidTaskLabel(transcriptPath, extraRoots) : undefined;
    case Provider.Copilot:
      return copilotTitle(sessionId, transcriptPath, extraRoots);
    default:
      // Gemini and Codex transcripts hold prompts and replies and their title format is unverified: not read.
      return undefined;
  }
}

async function copilotTitle(
  sessionId: string,
  transcriptPath: string | undefined,
  extraRoots: string[],
): Promise<string | undefined> {
  const candidates = transcriptPath
    ? [transcriptPath]
    : copilotTranscriptCandidates(sessionId, extraRoots);
  for (const candidate of candidates) {
    const title = await copilotSessionTitle(candidate, extraRoots);
    if (title) {
      return title;
    }
  }
  return undefined;
}

function copilotTranscriptCandidates(sessionId: string, extraRoots: string[]): string[] {
  if (!SAFE_SESSION_ID.test(sessionId)) {
    return [];
  }
  const roots = [
    resolve(homedir(), '.copilot', 'session-state'),
    ...extraRoots.map((root) => resolve(root)),
  ];
  return roots.map((root) => resolve(root, sessionId, 'events.jsonl'));
}

/** Looks up the task label for a child agent from the CLI's own transcript. Best effort. */
export async function lookupTask(
  provider: Provider,
  agentId: string,
  transcriptPath: string | undefined,
  extraRoots: string[] = [],
): Promise<string | undefined> {
  if (!transcriptPath) {
    return undefined;
  }
  switch (provider) {
    case Provider.Droid:
      return droidTaskLabel(transcriptPath, extraRoots);
    case Provider.Copilot:
      return copilotTaskLabel(transcriptPath, agentId, extraRoots);
    default:
      return undefined;
  }
}
