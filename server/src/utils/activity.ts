import { toDetail, toUrlDetail } from './detail.js';

const MAX_ACTIVITY_LENGTH = 60;

const TEST_RUNNER =
  /\b(dotnet test|mvn|gradle|gradlew|pytest|jest|vitest|go test|cargo test|npm (run )?test|pnpm (run )?test|yarn test|npx (jest|vitest))\b/;
const PLAYWRIGHT = /playwright/;
const BUILD =
  /\b(ng build|tsc|vite build|npm run build|pnpm (run )?build|webpack|dotnet build|cargo build|go build)\b/;
const INSTALL = /\b(npm|pnpm|yarn|pip|pip3|bundle|composer|nuget)\s+(install|i|add|ci)\b/;
const GIT_READ = /^git\s+(status|diff|log|show|branch)\b/;
const GIT_WRITE = /^git\s+(commit|push|pull|checkout|merge|rebase|add)\b/;
const DOCKER = /^(docker|docker-compose)\b/;
const FILE_INSPECTION = /^(ls|find|tree|pwd|cat|head|tail|rg|grep|wc)\b/;
const HTTP_CLIENT = /^(curl|wget)\b/;

const EDIT_TOOLS: ReadonlySet<string> = new Set([
  'edit',
  'str_replace_editor',
  'apply_patch',
  'applypatch',
  'multiedit',
]);
const CREATE_TOOLS: ReadonlySet<string> = new Set(['create', 'write']);
const READ_TOOLS: ReadonlySet<string> = new Set(['view', 'read']);
const SEARCH_TOOLS: ReadonlySet<string> = new Set(['grep', 'rg', 'glob', 'ls', 'search', 'find']);
const WEB_TOOLS: ReadonlySet<string> = new Set([
  'web_fetch',
  'fetchurl',
  'web_search',
  'websearch',
]);
const SHELL_TOOLS: ReadonlySet<string> = new Set(['bash', 'powershell', 'execute', 'shell']);
const DELEGATION_TOOLS: ReadonlySet<string> = new Set(['task', 'spawnagent']);
const QUESTION_TOOLS: ReadonlySet<string> = new Set(['ask_user', 'askuserquestion']);
const PLAN_TOOLS: ReadonlySet<string> = new Set(['update_todo', 'todowrite']);
const BACKGROUND_SHELL_TOOLS: ReadonlySet<string> = new Set([
  'read_bash',
  'read_powershell',
  'stop_bash',
]);

function clip(text: string, limit: number = MAX_ACTIVITY_LENGTH): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function baseName(path: unknown): string {
  if (typeof path !== 'string' || path.length === 0) {
    return '';
  }
  return path.split(/[\\/]/).filter(Boolean).pop() ?? '';
}

function toObject(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

/** Classify a shell command into a coarse, non-sensitive label. Arguments are never echoed. */
export function describeShell(command: unknown): string {
  const text = typeof command === 'string' ? command.trim() : '';
  if (!text) {
    return 'Running a shell command';
  }
  if (TEST_RUNNER.test(text)) {
    return PLAYWRIGHT.test(text) ? 'Waiting for Playwright results' : 'Running tests';
  }
  if (PLAYWRIGHT.test(text)) {
    return 'Waiting for Playwright results';
  }
  if (BUILD.test(text)) {
    return 'Building / compiling';
  }
  if (INSTALL.test(text)) {
    return 'Installing dependencies';
  }
  if (GIT_READ.test(text)) {
    return 'Inspecting git state';
  }
  if (GIT_WRITE.test(text)) {
    return `Running git ${text.split(/\s+/)[1] ?? ''}`.trim();
  }
  if (DOCKER.test(text)) {
    return 'Running docker';
  }
  if (FILE_INSPECTION.test(text)) {
    return 'Inspecting files';
  }
  if (HTTP_CLIENT.test(text)) {
    return 'Making an HTTP request';
  }
  const program = (text.split(/\s+/)[0] ?? '').replace(/^.*[\\/]/, '');
  return clip(`Running ${program || 'command'}`);
}

/** Map a tool name and arguments (either provider's shape) to a short, deterministic activity line. */
export function describeTool(toolName: string | undefined, args: unknown): string {
  const name = (toolName ?? '').toLowerCase();
  const input = toObject(args);
  const file = baseName(input.file_path ?? input.path ?? input.filePath ?? input.target_file);

  if (SHELL_TOOLS.has(name)) {
    return describeShell(input.command ?? input.cmd);
  }
  if (EDIT_TOOLS.has(name)) {
    return file ? clip(`Editing ${file}`) : 'Editing files';
  }
  if (CREATE_TOOLS.has(name)) {
    return file ? clip(`Creating ${file}`) : 'Creating a file';
  }
  if (READ_TOOLS.has(name)) {
    return file ? clip(`Reading ${file}`) : 'Reading files';
  }
  if (SEARCH_TOOLS.has(name)) {
    return 'Searching the codebase';
  }
  if (WEB_TOOLS.has(name)) {
    return 'Searching the web';
  }
  if (DELEGATION_TOOLS.has(name)) {
    return 'Delegating to a subagent';
  }
  if (QUESTION_TOOLS.has(name)) {
    return 'Asking you a question';
  }
  if (PLAN_TOOLS.has(name)) {
    return 'Updating the plan';
  }
  if (BACKGROUND_SHELL_TOOLS.has(name)) {
    return 'Checking a background command';
  }
  if (name === 'script') {
    return 'Running a script';
  }
  return describeUnknownTool(toolName, name);
}

/**
 * The specifics behind a tool call, for the expandable Recent events row. Commands are redacted and clipped; for file tools only
 * the path is kept, never the content being read or written.
 */
export function describeToolDetail(
  toolName: string | undefined,
  args: unknown,
): string | undefined {
  const name = (toolName ?? '').toLowerCase();
  const input = toObject(args);
  if (SHELL_TOOLS.has(name)) {
    return toDetail(input.command ?? input.cmd);
  }
  if (EDIT_TOOLS.has(name) || CREATE_TOOLS.has(name) || READ_TOOLS.has(name)) {
    return toDetail(input.file_path ?? input.path ?? input.filePath ?? input.target_file);
  }
  if (SEARCH_TOOLS.has(name)) {
    const pattern =
      typeof input.pattern === 'string'
        ? input.pattern
        : typeof input.query === 'string'
          ? input.query
          : undefined;
    const where = input.path ?? input.folder ?? input.directory_path;
    return toDetail(
      [pattern, typeof where === 'string' ? `in ${where}` : undefined].filter(Boolean).join(' '),
    );
  }
  if (WEB_TOOLS.has(name)) {
    return input.url !== undefined ? toUrlDetail(input.url) : toDetail(input.query);
  }
  if (DELEGATION_TOOLS.has(name)) {
    return toDetail(input.description ?? input.agent_type ?? input.subagent_type);
  }
  return undefined;
}

function describeUnknownTool(toolName: string | undefined, lowerName: string): string {
  if (lowerName.includes('playwright') || lowerName.includes('browser')) {
    return 'Waiting for Playwright results';
  }
  if (!toolName) {
    return 'Working';
  }
  const short =
    lowerName.includes('/') || lowerName.startsWith('mcp')
      ? (toolName.split('/').pop() ?? toolName)
      : toolName;
  return clip(`Using ${short}`);
}
