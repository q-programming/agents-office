import { AgentStatus, isLive, type Agent } from '@office/shared';
import { subtree, type AgentMap } from './tree.js';

/** Tracks the newest event time per agent and derives Agent.lastSignalAt, which never moves backwards. */
export class SignalTracker {
  private readonly ownSignalMs = new Map<string, number>();

  constructor(private readonly agents: AgentMap) {}

  /** Records an event time for the agent itself and refreshes its derived signal. */
  note(agent: Agent, timestamp: string): void {
    const ms = Date.parse(timestamp);
    if (Number.isFinite(ms) && ms > (this.ownSignalMs.get(agent.id) ?? -Infinity)) {
      this.ownSignalMs.set(agent.id, ms);
    }
    this.refresh(agent);
  }

  /** Newest event across the agent and, while it is waiting, its live descendants. Returns true when it advanced. */
  refresh(agent: Agent): boolean {
    let newest = this.ownSignalMs.get(agent.id) ?? -Infinity;
    if (agent.status === AgentStatus.Waiting) {
      for (const id of subtree(this.agents, agent.id)) {
        const member = this.agents.get(id);
        if (member && id !== agent.id && isLive(member.status)) {
          newest = Math.max(newest, this.ownSignalMs.get(id) ?? -Infinity);
        }
      }
    }
    const current = agent.lastSignalAt ? Date.parse(agent.lastSignalAt) : -Infinity;
    if (!Number.isFinite(newest) || newest <= current) {
      return false;
    }
    agent.lastSignalAt = new Date(newest).toISOString();
    return true;
  }

  /** Newest signal (ms) across the agent and its live descendants. */
  treeSignalMs(agent: Agent): number {
    let newest = this.ownSignalMs.get(agent.id) ?? Date.parse(agent.updatedAt);
    for (const id of subtree(this.agents, agent.id)) {
      const member = this.agents.get(id);
      if (member && isLive(member.status)) {
        newest = Math.max(newest, this.ownSignalMs.get(id) ?? -Infinity);
      }
    }
    return newest;
  }
}
