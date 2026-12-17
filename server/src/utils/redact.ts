const MAX_STRING_LENGTH = 200;
const MAX_ARRAY_LENGTH = 20;
const MAX_DEPTH = 6;

/** Fields that hold user prompts, model output or file bodies. They are dropped entirely from debug logs. */
const OMITTED_FIELDS: ReadonlySet<string> = new Set([
  'prompt',
  'initialPrompt',
  'initial_prompt',
  'response',
  'last_assistant_message',
  'toolResult',
  'tool_response',
  'content',
  'script',
  'new_string',
  'old_string',
  'CLAUDE_ENV_FILE',
]);

const SECRET_PATTERN = new RegExp(
  [
    'gh[pousr]_[A-Za-z0-9]{20,}',
    'sk-[A-Za-z0-9_-]{16,}',
    'eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{5,}',
    'AKIA[0-9A-Z]{16}',
    '(?:token|secret|password|apikey|api_key|authorization)["\'=:\\s]+[^\\s"\',}]{6,}',
  ].join('|'),
  'gi',
);

/** Used for the optional debug log: strips prompts and bodies and masks obvious secrets. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) {
    return '[deep]';
  }
  if (typeof value === 'string') {
    const clipped =
      value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…` : value;
    return clipped.replace(SECRET_PATTERN, '[redacted]');
  }
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_LENGTH).map((item) => redact(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] = OMITTED_FIELDS.has(key) ? '[omitted]' : redact(child, depth + 1);
    }
    return result;
  }
  return value;
}
