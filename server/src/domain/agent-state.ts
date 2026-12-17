import {
  AgentStatus,
  EventType,
  agentKey,
  isLive,
  type Agent,
  type AgentEvent,
  type SessionInfo,
} from '@office/shared';
import { DelegationTracker } from './delegations.js';
import { emptyChanges, type Changes } from './changes.js';
import { Lifecycle } from './lifecycle.js';
import { DEFAULT_OPTIONS, type StateOptions } from './options.js';
import { recordRecent } from './recent-events.js';
import { SeenEvents } from './seen-events.js';
import { SignalTracker } from './signals.js';
import { Sweeper } from './sweeper.js';
import { detachFromParent, isAncestor, rootOf, subtree } from './tree.js';
import { WaitingRefresher } from './waiting.js';

export { DEFAULT_OPTIONS, type StateOptions } from './options.js';
export type { Changes } from './changes.js';

const GENERIC_NAMES: ReadonlySet<string> = new Set(['Agent', 'Subagent', 'Copilot', 'Droid']);
const DELEGATED_TASK = 'Delegated task';
const PARENT_UNKNOWN_TASK = 'Parent unknown';
const PLACEHOLDER_TASK = 'Parent not yet seen';
const PLACEHOLDER_ACTIVITY = 'Named as parent by a child; no events received from it yet';

function defaultTask(agent: Pick<Agent, 'isRoot' | 'unlinked'>): string {
  if (agent.isRoot) {
    return 'CLI session';
  }
  return agent.unlinked ? PARENT_UNKNOWN_TASK : DELEGATED_TASK;
}

/**
 * In-memory model. There is a single writer (the ingest path), so no locking is needed.
 * A parent/child relationship is only ever created from an explicit parent id carried by an event.
 */
export class AgentState {
  readonly agents = new Map<string, Agent>();
  private readonly seenEvents = new SeenEvents();
  private readonly delegations = new DelegationTracker();
  private readonly backgroundWaiting = new Set<string>();
  private readonly signals: SignalTracker;
  private readonly lifecycle: Lifecycle;
  private readonly waiting: WaitingRefresher;
  private readonly sweeper: Sweeper;

  constructor(options: Partial<StateOptions> = {}) {
    const resolved = { ...DEFAULT_OPTIONS, ...options };
    this.signals = new SignalTracker(this.agents);
    this.lifecycle = new Lifecycle(this.agents, this.delegations, this.backgroundWaiting);
    this.waiting = new WaitingRefresher(
      this.agents,
      this.delegations,
      this.backgroundWaiting,
      this.signals,
      resolved,
    );
    this.sweeper = new Sweeper(this.agents, this.delegations, this.signals, this.waiting, resolved);
  }

  /** Reduces one event into the model and reports which agents changed. Duplicates are ignored. */
  apply(event: AgentEvent): Changes {
    const changes = emptyChanges();
    if (!this.seenEvents.add(event.eventId)) {
      return changes;
    }

    const key = agentKey(event.provider, event.agentId);
    const agent = this.agents.get(key) ?? this.createIfAcceptable(event, key, changes);
    if (!agent) {
      return changes;
    }

    if (agent.placeholder) {
      agent.placeholder = false;
      agent.task = defaultTask(agent);
      agent.currentActivity = '';
    }
    this.linkParent(agent, event, changes);
    if (event.closesInvocation) {
      this.delegations.end(event.provider, event.agentId, event.invocationId);
    }
    this.mergeDescriptors(agent, event);
    this.lifecycle.apply(agent, event);
    recordRecent(agent, event);
    changes.upsert.add(key);

    if (event.sessionEnded) {
      // The root ended. Children keep their own lifecycle: Copilot background agents were observed still reporting after
      // the root's sessionEnd, so a root ending never implies its children ended.
      this.delegations.clear(key);
    }
    this.signals.note(agent, event.timestamp);
    this.waiting.refresh(agent, changes);
    this.waiting.refreshParent(agent, changes);
    this.waiting.refreshAncestorSignals(agent, changes);
    this.sweeper.enforceCap(changes, key);
    return changes;
  }

  /** Mark stale agents disconnected and prune old finished trees. */
  sweep(): Changes {
    return this.sweeper.sweep();
  }

  /** Ids of an agent and all its descendants. */
  subtree(rootId: string): string[] {
    return subtree(this.agents, rootId);
  }

  /** Root of the tree an agent belongs to, found by walking explicit parent links only. */
  rootOf(agentId: string): string {
    return rootOf(this.agents, agentId);
  }

  /** One entry per root agent, newest first. */
  sessions(): SessionInfo[] {
    const sessions: SessionInfo[] = [];
    for (const agent of this.agents.values()) {
      if (agent.parentId) {
        continue;
      }
      const tree = this.subtree(agent.id)
        .map((id) => this.agents.get(id))
        .filter((member): member is Agent => member !== undefined);
      sessions.push({
        id: agent.unlinked ? agent.id : `${agent.provider}:${agent.sessionId}`,
        provider: agent.provider,
        sessionId: agent.sessionId,
        cwd: agent.cwd,
        rootAgentId: agent.id,
        startedAt: agent.startedAt,
        updatedAt: tree.reduce(
          (latest, member) => (member.updatedAt > latest ? member.updatedAt : latest),
          agent.updatedAt,
        ),
        ended: tree.every((member) => !isLive(member.status)),
      });
    }
    return sessions.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  private createIfAcceptable(event: AgentEvent, key: string, changes: Changes): Agent | undefined {
    const isOrphanCompletion =
      event.type === EventType.Completed && !event.parentAgentId && !event.sessionEnded;
    if (isOrphanCompletion) {
      // A completion for something never seen is ignored rather than fabricated as a finished agent.
      return undefined;
    }
    const agent = this.create(event);
    this.agents.set(key, agent);
    changes.upsert.add(key);
    return agent;
  }

  private create(event: AgentEvent): Agent {
    const agent: Agent = {
      id: agentKey(event.provider, event.agentId),
      rawId: event.agentId,
      sessionId: event.sessionId,
      provider: event.provider,
      children: [],
      unlinked: event.linkUnknown === true,
      isRoot: !event.parentAgentId && !event.linkUnknown,
      placeholder: false,
      name: event.name ?? 'Agent',
      task: '',
      currentActivity: event.activity ?? '',
      status: AgentStatus.Idle,
      startedAt: event.timestamp,
      updatedAt: event.timestamp,
      cwd: event.cwd,
      recent: [],
    };
    agent.task = defaultTask(agent);
    return agent;
  }

  private linkParent(agent: Agent, event: AgentEvent, changes: Changes): void {
    if (!event.parentAgentId) {
      if (event.linkUnknown && !agent.parentId) {
        agent.unlinked = true;
      }
      return;
    }
    const parentKey = agentKey(event.provider, event.parentAgentId);
    if (
      agent.parentId === parentKey ||
      parentKey === agent.id ||
      isAncestor(this.agents, agent.id, parentKey)
    ) {
      return;
    }
    detachFromParent(this.agents, agent, changes);
    const parent = this.agents.get(parentKey) ?? this.createParentPlaceholder(event, parentKey);
    agent.parentId = parentKey;
    agent.unlinked = false;
    agent.isRoot = false;
    if (!parent.children.includes(agent.id)) {
      parent.children.push(agent.id);
    }
    changes.upsert.add(parentKey);
  }

  /** Parent not seen yet (events arrived out of order). It is a real node the parent's own events will fill in. */
  private createParentPlaceholder(event: AgentEvent, parentKey: string): Agent {
    const parentRawId = event.parentAgentId ?? '';
    const placeholder = this.create({
      ...event,
      agentId: parentRawId,
      parentAgentId: undefined,
      linkUnknown: undefined,
      name: undefined,
      activity: undefined,
      type: EventType.Activity,
    });
    placeholder.placeholder = true;
    placeholder.task = PLACEHOLDER_TASK;
    placeholder.currentActivity = PLACEHOLDER_ACTIVITY;
    this.agents.set(parentKey, placeholder);
    return placeholder;
  }

  private mergeDescriptors(agent: Agent, event: AgentEvent): void {
    if (event.task && (!agent.task || agent.task === defaultTask(agent))) {
      agent.task = event.task;
    }
    if (event.title && agent.isRoot) {
      agent.title = event.title;
    }
    if (
      event.name &&
      GENERIC_NAMES.has(agent.name) &&
      !(event.name === 'Subagent' && agent.name !== 'Agent')
    ) {
      agent.name = event.name;
    }
    if (event.cwd && !agent.cwd) {
      agent.cwd = event.cwd;
    }
  }
}
