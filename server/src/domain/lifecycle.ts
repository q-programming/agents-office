import {
  AgentStatus,
  AttentionKind,
  EventType,
  isFinished,
  type Agent,
  type AgentEvent,
} from '@office/shared';
import { describeAttention } from './attention.js';
import type { DelegationTracker } from './delegations.js';
import { hasBusyChild, type AgentMap } from './tree.js';

const PROMPT_ACTIVITY = 'Reading your prompt';

/** Applies one event to one agent's status, activity and attention. Knows nothing about the tree except busy children. */
export class Lifecycle {
  /** Latest tool call started per agent, and the one a pending permission prompt belongs to. */
  private readonly lastToolCall = new Map<string, string>();
  private readonly promptedToolCall = new Map<string, string>();

  constructor(
    private readonly agents: AgentMap,
    private readonly delegations: DelegationTracker,
    /** Roots that went idle while background subagents were still running. Evidence-based: children must be reporting as busy. */
    private readonly backgroundWaiting: Set<string>,
  ) {}

  apply(agent: Agent, event: AgentEvent): void {
    // An older event must not overwrite fresher activity, but a completion is still honoured.
    // A finished root restarted by /clear or a new prompt must rejoin even if clock skew makes the event look older.
    const restartsRoot =
      agent.isRoot &&
      isFinished(agent.status) &&
      (event.type === EventType.Started || event.type === EventType.Thinking);
    const isOutOfOrder = event.timestamp < agent.updatedAt && !restartsRoot;
    if (isOutOfOrder && event.type !== EventType.Completed) {
      return;
    }
    if (isOutOfOrder && isFinished(agent.status)) {
      return;
    }
    if (!isOutOfOrder) {
      agent.updatedAt = event.timestamp;
    }
    this.transition(agent, event);
  }

  private transition(agent: Agent, event: AgentEvent): void {
    switch (event.type) {
      case EventType.Started: {
        this.onStarted(agent, event);
        return;
      }
      case EventType.Activity: {
        this.onActivity(agent, event);
        return;
      }
      case EventType.Thinking: {
        this.onThinking(agent, event);
        return;
      }
      case EventType.Waiting: {
        this.onWaiting(agent, event);
        return;
      }
      case EventType.Attention: {
        this.onAttention(agent, event);
        return;
      }
      case EventType.AttentionCleared: {
        this.onAttentionCleared(agent);
        return;
      }
      case EventType.Idle: {
        this.onIdle(agent, event);
        return;
      }
      case EventType.Completed:
      case EventType.Failed: {
        this.onFinished(agent, event);
        return;
      }
      case EventType.Disconnected: {
        this.onDisconnected(agent, event);
        return;
      }
    }
  }

  /** A late tool event for a finished child must not bring it back to life. */
  private isIgnoredAfterFinish(agent: Agent): boolean {
    return isFinished(agent.status) && !agent.isRoot;
  }

  private onStarted(agent: Agent, event: AgentEvent): void {
    const wasDormant =
      agent.status === AgentStatus.Idle ||
      isFinished(agent.status) ||
      agent.status === AgentStatus.Disconnected;
    if (wasDormant) {
      agent.endedAt = undefined;
      agent.status = AgentStatus.Working;
    }
    agent.currentActivity = event.activity ?? (agent.isRoot ? 'Session started' : 'Starting up');
  }

  private onActivity(agent: Agent, event: AgentEvent): void {
    if (this.isIgnoredAfterFinish(agent)) {
      return;
    }
    if (event.invocationId) {
      this.lastToolCall.set(agent.id, event.invocationId);
    }
    agent.status = AgentStatus.Working;
    agent.currentActivity = event.activity ?? agent.currentActivity;
    agent.endedAt = undefined;
    // Tools are running again, so the user must have answered.
    agent.attention = undefined;
  }

  private onThinking(agent: Agent, event: AgentEvent): void {
    if (this.isIgnoredAfterFinish(agent)) {
      return;
    }
    if (agent.status === AgentStatus.Waiting && this.delegations.hasOpen(agent.id)) {
      return;
    }
    agent.endedAt = undefined;
    // A parallel tool finishing does not prove the pending prompt was answered; only a new user prompt does. While the
    // prompt stays open the agent must keep showing it, so status and attention never disagree.
    // No hook fires between approval and completion, so the prompted tool finishing is the earliest sign it was answered.
    const promptedToolFinished =
      agent.attention?.kind === AttentionKind.PermissionPrompt &&
      event.invocationId !== undefined &&
      this.promptedToolCall.get(agent.id) === event.invocationId;
    const keepsAttention =
      agent.attention !== undefined && event.activity !== PROMPT_ACTIVITY && !promptedToolFinished;
    if (keepsAttention) {
      return;
    }
    agent.attention = undefined;
    agent.status = AgentStatus.Thinking;
    agent.currentActivity = event.activity ?? agent.currentActivity;
  }

  private onWaiting(agent: Agent, event: AgentEvent): void {
    if (event.invocationId) {
      this.delegations.begin(agent.id, event.invocationId);
    }
    agent.status = AgentStatus.Waiting;
    agent.currentActivity = event.activity ?? 'Delegating to a subagent';
    agent.endedAt = undefined;
    // A new tool call started, so an earlier permission prompt was answered (same rule as onActivity).
    agent.attention = undefined;
    if (event.invocationId) {
      this.lastToolCall.set(agent.id, event.invocationId);
    }
  }

  private onAttention(agent: Agent, event: AgentEvent): void {
    agent.status = AgentStatus.Attention;
    agent.attention = {
      kind: event.attention?.kind ?? AttentionKind.Other,
      message: event.attention?.message,
      since: event.timestamp,
    };
    agent.currentActivity = describeAttention(event.attention?.kind, event.attention?.message);
    const prompted = this.lastToolCall.get(agent.id);
    if (prompted) {
      this.promptedToolCall.set(agent.id, prompted);
    } else {
      this.promptedToolCall.delete(agent.id);
    }
  }

  private onAttentionCleared(agent: Agent): void {
    if (!agent.attention) {
      return;
    }
    agent.attention = undefined;
    agent.status = AgentStatus.Working;
    agent.currentActivity = 'Resumed after your answer';
  }

  private onIdle(agent: Agent, event: AgentEvent): void {
    agent.status = AgentStatus.Idle;
    agent.currentActivity = event.activity ?? 'Idle';
    agent.attention = undefined;
    this.delegations.clear(agent.id);
    if (hasBusyChild(this.agents, agent)) {
      agent.status = AgentStatus.Waiting;
      agent.currentActivity = 'Waiting for background subagents';
      this.backgroundWaiting.add(agent.id);
    }
  }

  private onFinished(agent: Agent, event: AgentEvent): void {
    const failed = event.type === EventType.Failed;
    agent.status = failed ? AgentStatus.Failed : AgentStatus.Completed;
    agent.currentActivity = event.activity ?? (failed ? 'Failed' : 'Completed');
    agent.endedAt = event.timestamp;
    agent.attention = undefined;
    this.delegations.clear(agent.id);
  }

  private onDisconnected(agent: Agent, event: AgentEvent): void {
    if (isFinished(agent.status)) {
      return;
    }
    agent.status = AgentStatus.Disconnected;
    agent.currentActivity = event.activity ?? 'Connection lost';
  }
}
