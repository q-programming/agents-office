import { AttentionKind, EventType, Provider, type AgentEvent } from '@office/shared';
import { describeTool, describeToolDetail } from '../utils/activity.js';
import { asString, buildEventId, isObject, toIso, type JsonObject, type RawHook } from './util.js';

/**
 * GitHub Copilot CLI, verified against copilot 1.0.128:
 * - hooks inside a subagent carry agentId + parentAgentId, and sessionId equals the child's own id
 * - subagentStart / subagentStop (sessionId = root) carry agentId + parentAgentId
 * - the root agent has no agentId and is identified by sessionId
 * Both camelCase and PascalCase (snake_case) payload shapes are accepted.
 */
enum CopilotHook {
  SessionStart = 'sessionStart',
  SessionEnd = 'sessionEnd',
  UserPromptSubmitted = 'userPromptSubmitted',
  PreToolUse = 'preToolUse',
  PostToolUse = 'postToolUse',
  PostToolUseFailure = 'postToolUseFailure',
  ErrorOccurred = 'errorOccurred',
  PermissionRequest = 'permissionRequest',
  Notification = 'notification',
  SubagentStart = 'subagentStart',
  SubagentStop = 'subagentStop',
  AgentStop = 'agentStop',
}

enum CopilotTool {
  AskUser = 'ask_user',
  Task = 'task',
}

enum CopilotNotification {
  PermissionPrompt = 'permission_prompt',
  ElicitationDialog = 'elicitation_dialog',
}

const ACTIVITY = {
  readingPrompt: 'Reading your prompt',
  delegating: 'Delegating to a subagent',
  reviewingResults: 'Reviewing results',
  reviewingSubagents: 'Reviewing subagent results',
  turnFinished: 'Finished a turn, ready for input',
  subagentFinished: 'Subagent finished',
  sessionEnded: 'Session ended',
  hitError: 'Hit an error (see Copilot)',
  askingQuestion: 'Asking you a question',
} as const;

const ATTENTION_KINDS: Record<string, AttentionKind> = {
  [CopilotNotification.PermissionPrompt]: AttentionKind.PermissionPrompt,
  [CopilotNotification.ElicitationDialog]: AttentionKind.ElicitationDialog,
};

function normalizeHookName(name: string): string {
  return name.replace(/^[A-Z]/, (first) => first.toLowerCase());
}

type CopilotBase = Omit<AgentEvent, 'eventId' | 'type'>;

export function adaptCopilot(raw: RawHook): AgentEvent[] {
  const payload = raw.payload;
  if (!isObject(payload)) {
    return [];
  }
  const sessionId = asString(payload.sessionId) ?? asString(payload.session_id);
  if (!sessionId) {
    return [];
  }

  const reportedAgentId = asString(payload.agentId) ?? asString(payload.agent_id);
  const parentAgentId = asString(payload.parentAgentId) ?? asString(payload.parent_agent_id);
  const hook = normalizeHookName(asString(payload.hook_event_name) ?? raw.event);
  // Inside a child, sessionId equals the child's own agentId (observed), so parentAgentId is the reliable marker.
  const isChild =
    parentAgentId !== undefined || (reportedAgentId !== undefined && reportedAgentId !== sessionId);
  const agentId = isChild ? (reportedAgentId ?? sessionId) : sessionId;
  const toolName = asString(payload.toolName) ?? asString(payload.tool_name);
  const toolCallId = asString(payload.toolCallId);

  const base: CopilotBase = {
    provider: Provider.Copilot,
    // As observed. The state manager groups agents into sessions by walking explicit parent links.
    sessionId,
    agentId,
    parentAgentId: isChild ? parentAgentId : undefined,
    // A child whose parent cannot be seen is reported as unlinked. A parent is never inferred.
    linkUnknown: isChild && parentAgentId === undefined ? true : undefined,
    cwd: asString(payload.cwd),
    transcriptPath: asString(payload.transcriptPath) ?? asString(payload.transcript_path),
    timestamp: toIso(payload.timestamp, raw.receivedAt),
  };
  const eventId = (...parts: Array<string | undefined>): string =>
    buildEventId(
      'copilot',
      hook,
      sessionId,
      agentId,
      toolCallId,
      String(payload.timestamp ?? raw.receivedAt),
      ...parts,
    );

  switch (hook) {
    case CopilotHook.SessionStart: {
      return [{ ...base, eventId: eventId(), type: EventType.Started, name: 'Copilot' }];
    }
    case CopilotHook.UserPromptSubmitted: {
      if (isChild) {
        return [];
      }
      return [
        { ...base, eventId: eventId(), type: EventType.Thinking, activity: ACTIVITY.readingPrompt },
      ];
    }
    case CopilotHook.SubagentStart: {
      const name = asString(payload.agentName) ?? asString(payload.agentType) ?? 'Subagent';
      return [{ ...base, eventId: eventId(), type: EventType.Started, name }];
    }
    case CopilotHook.PreToolUse: {
      return adaptPreToolUse(payload, base, eventId, toolName, toolCallId);
    }
    case CopilotHook.PostToolUse: {
      return adaptPostToolUse(base, eventId, toolName, toolCallId);
    }
    case CopilotHook.PostToolUseFailure:
    case CopilotHook.ErrorOccurred: {
      return [
        {
          ...base,
          eventId: eventId('error'),
          type: EventType.Activity,
          activity: ACTIVITY.hitError,
        },
      ];
    }
    case CopilotHook.PermissionRequest: {
      // Fires before auto-allow and session approvals, so it also fires under --allow-all. Only the permission_prompt
      // notification means a prompt is actually on screen.
      return [];
    }
    case CopilotHook.Notification: {
      return adaptNotification(payload, base, eventId);
    }
    case CopilotHook.SubagentStop: {
      return [
        {
          ...base,
          eventId: eventId(),
          type: EventType.Completed,
          activity: ACTIVITY.subagentFinished,
        },
      ];
    }
    case CopilotHook.AgentStop: {
      // A child's completion is reported by subagentStop.
      if (isChild) {
        return [];
      }
      return [
        { ...base, eventId: eventId(), type: EventType.Idle, activity: ACTIVITY.turnFinished },
      ];
    }
    case CopilotHook.SessionEnd: {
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

type EventIdFactory = (...parts: Array<string | undefined>) => string;

function adaptPreToolUse(
  payload: JsonObject,
  base: CopilotBase,
  eventId: EventIdFactory,
  toolName: string | undefined,
  toolCallId: string | undefined,
): AgentEvent[] {
  if (toolName === CopilotTool.AskUser) {
    return [
      {
        ...base,
        eventId: eventId(toolName),
        type: EventType.Attention,
        attention: { kind: AttentionKind.AskUser, message: ACTIVITY.askingQuestion },
      },
    ];
  }
  if (toolName === CopilotTool.Task) {
    return [
      {
        ...base,
        eventId: eventId(toolName),
        type: EventType.Waiting,
        invocationId: toolCallId,
        activity: ACTIVITY.delegating,
      },
    ];
  }
  const args = payload.toolArgs ?? payload.tool_input;
  return [
    {
      ...base,
      eventId: eventId(toolName),
      type: EventType.Activity,
      invocationId: toolCallId,
      activity: describeTool(toolName, args),
      activityDetail: describeToolDetail(toolName, args),
    },
  ];
}

function adaptPostToolUse(
  base: CopilotBase,
  eventId: EventIdFactory,
  toolName: string | undefined,
  toolCallId: string | undefined,
): AgentEvent[] {
  if (toolName === CopilotTool.AskUser) {
    return [
      {
        ...base,
        eventId: eventId(toolName, 'post'),
        type: EventType.AttentionCleared,
        invocationId: toolCallId,
      },
    ];
  }
  if (toolName === CopilotTool.Task) {
    return [
      {
        ...base,
        eventId: eventId(toolName, 'post'),
        type: EventType.Thinking,
        activity: ACTIVITY.reviewingSubagents,
        invocationId: toolCallId,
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
      invocationId: toolCallId,
    },
  ];
}

function adaptNotification(
  payload: JsonObject,
  base: CopilotBase,
  eventId: EventIdFactory,
): AgentEvent[] {
  const notificationType = asString(payload.notification_type) ?? '';
  const kind = ATTENTION_KINDS[notificationType];
  if (!kind) {
    // agent_idle, agent_completed and shell_* are informational, not a request for the user.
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
