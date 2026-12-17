import { AgentStatus, isLive, type Agent } from '@office/shared';
import type { Changes } from './changes.js';
import type { DelegationTracker } from './delegations.js';
import type { StateOptions } from './options.js';
import type { SignalTracker } from './signals.js';
import { MAX_TREE_SIZE, hasBusyChild, type AgentMap } from './tree.js';

/** Keeps parents that wait on sub-agents consistent: status, activity text and propagated signal times. */
export class WaitingRefresher {
  constructor(
    private readonly agents: AgentMap,
    private readonly delegations: DelegationTracker,
    private readonly backgroundWaiting: Set<string>,
    private readonly signals: SignalTracker,
    private readonly options: StateOptions,
  ) {}

  /** A parent is "waiting" only while it has an open delegation call. It is never guessed from timing. */
  refresh(agent: Agent, changes: Changes): void {
    if (agent.status !== AgentStatus.Waiting) {
      this.backgroundWaiting.delete(agent.id);
      return;
    }
    if (this.backgroundWaiting.has(agent.id) && !this.delegations.hasOpen(agent.id)) {
      if (!hasBusyChild(this.agents, agent)) {
        this.backgroundWaiting.delete(agent.id);
        agent.status = AgentStatus.Idle;
        agent.currentActivity = 'Finished a turn, ready for input';
      } else {
        this.refreshActivity(agent, changes);
      }
      changes.upsert.add(agent.id);
      return;
    }
    if (!this.delegations.hasOpen(agent.id)) {
      agent.status = AgentStatus.Thinking;
      agent.currentActivity = 'Reviewing subagent results';
      changes.upsert.add(agent.id);
      return;
    }
    this.refreshActivity(agent, changes);
    const hasLiveChild = agent.children.some((childId) => {
      const child = this.agents.get(childId);
      return child !== undefined && isLive(child.status);
    });
    if (!hasLiveChild && agent.children.length > 0) {
      agent.currentActivity = 'Collecting subagent results';
      changes.upsert.add(agent.id);
    }
  }

  refreshParent(agent: Agent, changes: Changes): void {
    const parent = agent.parentId ? this.agents.get(agent.parentId) : undefined;
    if (!parent) {
      return;
    }
    this.recoverDisconnectedParent(parent, agent);
    this.refresh(parent, changes);
    changes.upsert.add(parent.id);
  }

  refreshAncestorSignals(agent: Agent, changes: Changes): void {
    let parent = agent.parentId ? this.agents.get(agent.parentId) : undefined;
    let depth = 0;
    while (parent && depth++ < MAX_TREE_SIZE) {
      if (parent.id !== agent.parentId) {
        this.recoverDisconnectedParent(parent, agent);
      }
      if (this.signals.refresh(parent)) {
        changes.upsert.add(parent.id);
      }
      this.refreshActivity(parent, changes);
      parent = parent.parentId ? this.agents.get(parent.parentId) : undefined;
    }
  }

  /** Facts only: how many live sub-agents are being waited on, and how long the quiet ones have been silent. */
  refreshActivity(agent: Agent, changes: Changes): void {
    if (agent.status !== AgentStatus.Waiting) {
      return;
    }
    const busy = agent.children
      .map((id) => this.agents.get(id))
      .filter(
        (child): child is Agent =>
          child !== undefined && isLive(child.status) && child.status !== AgentStatus.Idle,
      );
    if (busy.length === 0) {
      return;
    }
    const now = this.options.now();
    const newest = Math.max(...busy.map((child) => this.signals.treeSignalMs(child)));
    const quietMs = now - newest;
    let text = `Waiting on ${busy.length} sub-agent${busy.length === 1 ? '' : 's'}`;
    if (quietMs > this.options.quietChildAfterMs) {
      text +=
        busy.length === 1
          ? ` · no events from it for ${Math.max(1, Math.floor(quietMs / 60_000))}m`
          : ` · no events from them for ${Math.max(1, Math.floor(quietMs / 60_000))}m`;
    }
    if (agent.currentActivity !== text) {
      agent.currentActivity = text;
      changes.upsert.add(agent.id);
    }
  }

  /** A parent that went grey while still waiting on children is Waiting again as soon as a child reports. */
  private recoverDisconnectedParent(parent: Agent, child: Agent): void {
    if (parent.status !== AgentStatus.Disconnected || child.status === AgentStatus.Disconnected) {
      return;
    }
    if (this.delegations.hasOpen(parent.id) || this.backgroundWaiting.has(parent.id)) {
      parent.status = AgentStatus.Waiting;
      parent.currentActivity = 'Waiting for background subagents';
    }
  }
}
