import { AttentionKind, EventType, Provider, type AgentEvent } from '@office/shared';
import { describeTool, describeToolDetail } from '../utils/activity.js';
import { asString, buildEventId, isObject, toIso, type RawHook } from './util.js';

/**
 * Gemini CLI hooks. PAYLOAD SHAPE UNVERIFIED: built from the Gemini CLI hooks documentation, never captured from a
 * live CLI (it was not installed when this was written). Common fields: session_id, transcript_path, cwd,
 * hook_event_name, timestamp. Gemini hooks carry no parent identifier, so every session is a root; nothing is guessed.
 * Prompts (`prompt`), responses (`prompt_response`) and tool output (`tool_response`) are never read or stored.
 */
enum GeminiHook {
  SessionStart = 'SessionStart',
  SessionEnd = 'SessionEnd',
  BeforeAgent = 'BeforeAgent',
  AfterAgent = 'AfterAgent',
  BeforeTool = 'BeforeTool',
  AfterTool = 'AfterTool',
  Notification = 'Notification',
}

const TOOL_PERMISSION = 'ToolPermission';

const ACTIVITY = {
  readingPrompt: 'Reading your prompt',
  reviewingResults: 'Reviewing results',
  turnFinished: 'Finished a turn, ready for input',
  sessionEnded: 'Session ended',
} as const;

export function adaptGemini(raw: RawHook): AgentEvent[] {
  const payload = raw.payload;
  if (!isObject(payload)) {
    return [];
  }
  const sessionId = asString(payload.session_id);
  if (!sessionId) {
    return [];
  }
  const hook = asString(payload.hook_event_name) ?? raw.event;
  const toolName = asString(payload.tool_name);
  const base = {
    provider: Provider.Gemini,
    sessionId,
    agentId: sessionId,
    cwd: asString(payload.cwd),
    transcriptPath: asString(payload.transcript_path),
    timestamp: toIso(payload.timestamp, raw.receivedAt),
  };
  const eventId = (...parts: Array<string | number | undefined>): string =>
    buildEventId('gemini', hook, sessionId, String(raw.receivedAt), ...parts);

  switch (hook) {
    case GeminiHook.SessionStart:
      return [
        {
          ...base,
          eventId: eventId(asString(payload.source)),
          type: EventType.Started,
          name: 'Gemini',
        },
      ];
    case GeminiHook.BeforeAgent:
      return [
        { ...base, eventId: eventId(), type: EventType.Thinking, activity: ACTIVITY.readingPrompt },
      ];
    case GeminiHook.BeforeTool:
      return [
        {
          ...base,
          eventId: eventId(toolName),
          type: EventType.Activity,
          activity: describeTool(toolName, payload.tool_input),
          activityDetail: describeToolDetail(toolName, payload.tool_input),
        },
      ];
    case GeminiHook.AfterTool:
      return [
        {
          ...base,
          eventId: eventId(toolName, 'post'),
          type: EventType.Thinking,
          activity: ACTIVITY.reviewingResults,
        },
      ];
    case GeminiHook.AfterAgent:
      return [
        { ...base, eventId: eventId(), type: EventType.Idle, activity: ACTIVITY.turnFinished },
      ];
    case GeminiHook.Notification: {
      const kind = asString(payload.notification_type);
      if (kind !== TOOL_PERMISSION) {
        return [];
      }
      return [
        {
          ...base,
          eventId: eventId(kind),
          type: EventType.Attention,
          attention: { kind: AttentionKind.PermissionPrompt, message: asString(payload.message) },
        },
      ];
    }
    case GeminiHook.SessionEnd:
      return [
        {
          ...base,
          eventId: eventId(asString(payload.reason)),
          type: EventType.Completed,
          sessionEnded: true,
          activity: ACTIVITY.sessionEnded,
        },
      ];
    default:
      return [];
  }
}
