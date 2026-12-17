import { AttentionKind, EventType, Provider, type AgentEvent } from '@office/shared';
import { describeTool, describeToolDetail } from '../utils/activity.js';
import { asString, buildEventId, isObject, toIso, type RawHook } from './util.js';

/**
 * Antigravity CLI (`agy`) hooks, configured in ~/.gemini/config/hooks.json. Payloads are camelCase (verified against a
 * live `agy`) with common fields conversationId, rootConversationId, cwd, transcriptPath, hookEventName. A conversation
 * whose conversationId differs from rootConversationId is treated as a child of the root (the sub-agent payload itself
 * has not been captured). There is no permission-prompt hook; that state comes from the collector watching agy's log. Prompts
 * (`lastUserInput`), model output and tool results are never read or stored.
 */
enum AgyHook {
  SessionStart = 'SessionStart',
  PreInvocation = 'PreInvocation',
  PreToolUse = 'PreToolUse',
  PostToolUse = 'PostToolUse',
  // Not a real agy hook: the collector's log watcher sends it when agy logs that it is showing a permission prompt.
  PermissionPrompt = 'PermissionPrompt',
  Stop = 'Stop',
}

const ACTIVITY = {
  thinking: 'Thinking',
  reviewingResults: 'Reviewing results',
  turnFinished: 'Finished a turn, ready for input',
} as const;

/** Agy tool names and argument keys differ from the other CLIs; map them onto the shared activity vocabulary. */
const TOOL_ALIASES: Readonly<Record<string, string>> = {
  run_command: 'bash',
  command_status: 'read_bash',
  read_file: 'read',
  view_file: 'read',
  write_file: 'create',
  write_to_file: 'create',
  edit_file: 'edit',
  replace_file_content: 'edit',
  multi_replace_file_content: 'edit',
  grep_search: 'grep',
  find_by_name: 'glob',
  list_dir: 'ls',
  search_web: 'web_search',
  read_url_content: 'web_fetch',
};

const PATH_KEYS = ['AbsolutePath', 'TargetFile', 'FilePath', 'File', 'Path'] as const;

function toSharedArgs(args: unknown): Record<string, unknown> {
  if (!isObject(args)) {
    return {};
  }
  const mapped: Record<string, unknown> = { ...args };
  mapped.command ??= args.CommandLine;
  for (const key of PATH_KEYS) {
    if (typeof args[key] === 'string') {
      mapped.file_path ??= args[key];
    }
  }
  return mapped;
}

export function adaptAgy(raw: RawHook): AgentEvent[] {
  const payload = raw.payload;
  if (!isObject(payload)) {
    return [];
  }
  const sessionId = asString(payload.rootConversationId) ?? asString(payload.conversationId);
  const agentId = asString(payload.conversationId);
  if (!sessionId || !agentId) {
    return [];
  }
  const hook = asString(payload.hookEventName) ?? raw.event;
  const toolCall = isObject(payload.toolCall) ? payload.toolCall : {};
  const toolName = asString(toolCall.name);
  const base = {
    provider: Provider.Agy,
    sessionId,
    agentId,
    parentAgentId: agentId === sessionId ? undefined : sessionId,
    cwd: asString(payload.cwd),
    transcriptPath: asString(payload.transcriptPath),
    timestamp: toIso(undefined, raw.receivedAt),
  };
  const eventId = (...parts: Array<string | number | undefined>): string =>
    buildEventId('agy', hook, sessionId, String(raw.receivedAt), ...parts);

  switch (hook) {
    case AgyHook.SessionStart:
      return [{ ...base, eventId: eventId(), type: EventType.Started, name: 'Antigravity' }];
    case AgyHook.PreInvocation:
      return [
        { ...base, eventId: eventId(), type: EventType.Thinking, activity: ACTIVITY.thinking },
      ];
    case AgyHook.PreToolUse: {
      if (toolName === 'ask_question') {
        return [
          {
            ...base,
            eventId: eventId(asString(toolCall.id), toolName),
            type: EventType.Attention,
            invocationId: asString(toolCall.id),
            attention: { kind: AttentionKind.AskUser },
          },
        ];
      }
      const tool = TOOL_ALIASES[toolName ?? ''] ?? toolName;
      const args = toSharedArgs(toolCall.args);
      return [
        {
          ...base,
          eventId: eventId(asString(toolCall.id), toolName),
          type: EventType.Activity,
          invocationId: asString(toolCall.id),
          activity: describeTool(tool, args),
          activityDetail: describeToolDetail(tool, args),
        },
      ];
    }
    case AgyHook.PostToolUse:
      if (toolName === 'ask_question') {
        return [
          {
            ...base,
            eventId: eventId(asString(toolCall.id), 'post'),
            type: EventType.AttentionCleared,
          },
        ];
      }
      return [
        {
          ...base,
          eventId: eventId(asString(toolCall.id), 'post'),
          type: EventType.Thinking,
          invocationId: asString(toolCall.id),
          activity: ACTIVITY.reviewingResults,
        },
      ];
    case AgyHook.PermissionPrompt:
      return [
        {
          ...base,
          eventId: eventId(asString(toolCall.id), 'prompt'),
          type: EventType.Attention,
          invocationId: asString(toolCall.id),
          attention: { kind: AttentionKind.PermissionPrompt },
        },
      ];
    case AgyHook.Stop:
      return [
        { ...base, eventId: eventId(), type: EventType.Idle, activity: ACTIVITY.turnFinished },
      ];
    default:
      return [];
  }
}
