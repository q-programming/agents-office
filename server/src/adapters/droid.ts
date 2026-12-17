import { createHash } from 'node:crypto';
import { AttentionKind, EventType, Provider, type AgentEvent } from '@office/shared';
import { describeTool, describeToolDetail } from '../utils/activity.js';
import { asString, buildEventId, isObject, toIso, type JsonObject, type RawHook } from './util.js';

/**
 * Factory Droid, verified against droid 1.35.0:
 * - every subagent is its own session with its own session_id
 * - child SessionStart and SubagentStop carry calling_session_id = parent session_id
 * - hooks inside a child arrive under the child's session_id
 */
enum DroidHook {
  SessionStart = 'SessionStart',
  SessionEnd = 'SessionEnd',
  UserPromptSubmit = 'UserPromptSubmit',
  PreToolUse = 'PreToolUse',
  PostToolUse = 'PostToolUse',
  Notification = 'Notification',
  Stop = 'Stop',
  SubagentStop = 'SubagentStop',
}

enum DroidNotification {
  PermissionPrompt = 'permission_prompt',
  ElicitationDialog = 'elicitation_dialog',
  IdlePrompt = 'idle_prompt',
}

const DELEGATION_TOOLS: ReadonlySet<string> = new Set(['Task', 'SpawnAgent']);
const INVOCATION_KEY_LENGTH = 16;

const ACTIVITY = {
  readingPrompt: 'Reading your prompt',
  delegating: 'Delegating to a subagent',
  reviewingResults: 'Reviewing results',
  reviewingSubagents: 'Reviewing subagent results',
  waitingForPrompt: 'Waiting for your next prompt',
  turnFinished: 'Finished a turn, ready for input',
  subagentFinished: 'Subagent finished',
  sessionEnded: 'Session ended',
} as const;

const ATTENTION_KINDS: Record<string, AttentionKind> = {
  [DroidNotification.PermissionPrompt]: AttentionKind.PermissionPrompt,
  [DroidNotification.ElicitationDialog]: AttentionKind.ElicitationDialog,
};

/**
 * Droid Task payloads carry no tool_use_id or message_id (verified). The Pre and Post events of one call have an
 * identical tool_input, so a hash of it pairs them. Identical concurrent calls collide; the state manager counts
 * opens instead of using a set, so that case stays correct.
 */
function invocationKey(payload: JsonObject): string | undefined {
  const explicit = asString(payload.tool_use_id) ?? asString(payload.message_id);
  if (explicit) {
    return explicit;
  }
  if (!isObject(payload.tool_input)) {
    return undefined;
  }
  return createHash('sha1')
    .update(JSON.stringify(payload.tool_input))
    .digest('hex')
    .slice(0, INVOCATION_KEY_LENGTH);
}

export function adaptDroid(raw: RawHook): AgentEvent[] {
  const payload = raw.payload;
  if (!isObject(payload)) {
    return [];
  }
  const sessionId = asString(payload.session_id);
  if (!sessionId) {
    return [];
  }

  const callingSessionId = asString(payload.calling_session_id);
  const hook = asString(payload.hook_event_name) ?? raw.event;
  const toolName = asString(payload.tool_name);
  const base = {
    provider: Provider.Droid,
    sessionId,
    agentId: sessionId,
    parentAgentId: callingSessionId,
    cwd: asString(payload.cwd),
    transcriptPath: asString(payload.transcript_path),
    timestamp: toIso(payload.timestamp, raw.receivedAt),
  };
  const eventId = (...parts: Array<string | number | undefined>): string =>
    buildEventId('droid', hook, sessionId, String(raw.receivedAt), ...parts);
  const isDelegation = toolName !== undefined && DELEGATION_TOOLS.has(toolName);

  switch (hook) {
    case DroidHook.SessionStart: {
      return [
        {
          ...base,
          eventId: eventId(asString(payload.source)),
          type: EventType.Started,
          name: callingSessionId ? 'Subagent' : 'Droid',
        },
      ];
    }
    case DroidHook.UserPromptSubmit: {
      // The prompt itself is never stored, only the fact that the agent is reading it.
      return [
        { ...base, eventId: eventId(), type: EventType.Thinking, activity: ACTIVITY.readingPrompt },
      ];
    }
    case DroidHook.PreToolUse: {
      if (isDelegation) {
        return [
          {
            ...base,
            eventId: eventId(toolName),
            type: EventType.Waiting,
            invocationId: invocationKey(payload),
            activity: ACTIVITY.delegating,
          },
        ];
      }
      return [
        {
          ...base,
          eventId: eventId(toolName),
          type: EventType.Activity,
          activity: describeTool(toolName, payload.tool_input),
          activityDetail: describeToolDetail(toolName, payload.tool_input),
        },
      ];
    }
    case DroidHook.PostToolUse: {
      if (isDelegation) {
        return [
          {
            ...base,
            eventId: eventId(toolName, 'post'),
            type: EventType.Thinking,
            activity: ACTIVITY.reviewingSubagents,
            invocationId: invocationKey(payload),
            closesInvocation: true,
          },
        ];
      }
      return [
        {
          ...base,
          eventId: eventId(toolName, 'post'),
          type: EventType.Thinking,
          activity: ACTIVITY.reviewingResults,
        },
      ];
    }
    case DroidHook.Notification: {
      return adaptNotification(payload, base, eventId);
    }
    case DroidHook.Stop: {
      return [
        { ...base, eventId: eventId(), type: EventType.Idle, activity: ACTIVITY.turnFinished },
      ];
    }
    case DroidHook.SubagentStop: {
      return [
        {
          ...base,
          eventId: eventId(),
          type: EventType.Completed,
          activity: ACTIVITY.subagentFinished,
        },
      ];
    }
    case DroidHook.SessionEnd: {
      return [
        {
          ...base,
          eventId: eventId(asString(payload.reason)),
          type: EventType.Completed,
          sessionEnded: true,
          activity: ACTIVITY.sessionEnded,
        },
      ];
    }
    default: {
      return [];
    }
  }
}

type DroidBase = Omit<AgentEvent, 'eventId' | 'type'>;

function adaptNotification(
  payload: JsonObject,
  base: DroidBase,
  eventId: (...parts: Array<string | undefined>) => string,
): AgentEvent[] {
  const notificationType = asString(payload.notification_type) ?? '';
  if (notificationType === DroidNotification.IdlePrompt) {
    return [
      {
        ...base,
        eventId: eventId(notificationType),
        type: EventType.Idle,
        activity: ACTIVITY.waitingForPrompt,
      },
    ];
  }
  const kind = ATTENTION_KINDS[notificationType];
  if (!kind) {
    return [];
  }
  return [
    {
      ...base,
      eventId: eventId(notificationType),
      type: EventType.Attention,
      attention: { kind, message: asString(payload.message) },
    },
  ];
}
