import { AgentStatus, isFinished, isLive, type Agent } from '@office/shared';
import { emptyChanges, type Changes } from './changes.js';
import type { DelegationTracker } from './delegations.js';
import type { StateOptions } from './options.js';
import type { SignalTracker } from './signals.js';
import { detachFromParent, rootOf, subtree } from './tree.js';
import type { WaitingRefresher } from './waiting.js';

const CRASH_ACTIVITY = 'No signal (session may have crashed)';
const CLOSED_ACTIVITY = 'Session closed (no end signal)';

/** Periodic housekeeping: marks silent agents disconnected and prunes finished trees. */
export class Sweeper {
  constructor(
    private readonly agents: Map<string, Agent>,
    private readonly delegations: DelegationTracker,
    private readonly signals: SignalTracker,
    private readonly waiting: WaitingRefresher,
    private readonly options: StateOptions,
  ) {}

  sweep(): Changes {
    const changes = emptyChanges();
    this.markStaleDisconnected(changes);
    this.pruneFinishedChildren(changes);
    this.pruneQuietTrees(changes);
    this.enforceCap(changes);
    return changes;
  }

  /** Keeps the agent count under the cap by evicting the oldest trees that are entirely idle or finished. */
  enforceCap(changes: Changes, protectedId?: string): void {
    if (this.agents.size <= this.options.maxAgents) {
      return;
    }
    const protectedRoot = protectedId ? rootOf(this.agents, protectedId) : undefined;
    const candidates = [...this.agents.values()]
      .filter((agent) => !agent.parentId && agent.id !== protectedRoot)
      .map((root) => ({ root, ids: subtree(this.agents, root.id) }))
      .filter(({ ids }) =>
        ids.every((id) => {
          const status = this.agents.get(id)?.status;
          return status === undefined || status === AgentStatus.Idle || !isLive(status);
        }),
      )
      .sort((a, b) => Date.parse(a.root.updatedAt) - Date.parse(b.root.updatedAt));
    for (const { ids } of candidates) {
      if (this.agents.size <= this.options.maxAgents) {
        break;
      }
      for (const id of ids) {
        this.agents.delete(id);
        this.delegations.clear(id);
        changes.upsert.delete(id);
        changes.removed.add(id);
      }
    }
  }

  private markStaleDisconnected(changes: Changes): void {
    const now = this.options.now();
    for (const agent of this.agents.values()) {
      if (agent.status === AgentStatus.Waiting) {
        this.signals.refresh(agent);
        this.waiting.refreshActivity(agent, changes);
      }
      const lastMs =
        agent.status === AgentStatus.Waiting && agent.lastSignalAt
          ? Math.max(Date.parse(agent.updatedAt), Date.parse(agent.lastSignalAt))
          : Date.parse(agent.updatedAt);
      const idleMs = now - lastMs;
      if (isLive(agent.status) && idleMs > this.options.staleAfterMs) {
        // An idle agent that goes silent most likely just quit (Droid sends no SessionEnd on double Ctrl+C).
        agent.currentActivity =
          agent.status === AgentStatus.Idle ? CLOSED_ACTIVITY : CRASH_ACTIVITY;
        agent.status = AgentStatus.Disconnected;
        agent.attention = undefined;
        changes.upsert.add(agent.id);
      }
    }
  }

  /** A finished sub-agent whose whole branch is finished leaves its parent once it has been done for a while. */
  private pruneFinishedChildren(changes: Changes): void {
    const now = this.options.now();
    for (const agent of [...this.agents.values()]) {
      if (!agent.parentId || !isFinished(agent.status) || !this.agents.has(agent.id)) {
        continue;
      }
      const finishedAt = Date.parse(agent.endedAt ?? agent.updatedAt);
      const branch = subtree(this.agents, agent.id).map((id) => this.agents.get(id));
      const isBranchSettled = branch.every(
        (member) =>
          member === undefined ||
          (isFinished(member.status) &&
            now - Date.parse(member.endedAt ?? member.updatedAt) > this.options.childPruneAfterMs),
      );
      if (now - finishedAt <= this.options.childPruneAfterMs || !isBranchSettled) {
        continue;
      }
      detachFromParent(this.agents, agent, changes);
      for (const member of branch) {
        if (member) {
          this.agents.delete(member.id);
          this.delegations.clear(member.id);
          changes.removed.add(member.id);
        }
      }
    }
  }

  private pruneQuietTrees(changes: Changes): void {
    const now = this.options.now();
    for (const root of [...this.agents.values()]) {
      if (root.parentId) {
        continue;
      }
      const treeIds = subtree(this.agents, root.id);
      const isQuiet = treeIds.every((id) => {
        const member = this.agents.get(id);
        return (
          member === undefined ||
          (!isLive(member.status) && now - Date.parse(member.updatedAt) > this.options.pruneAfterMs)
        );
      });
      if (!isQuiet) {
        continue;
      }
      for (const id of treeIds) {
        this.agents.delete(id);
        this.delegations.clear(id);
        changes.removed.add(id);
      }
    }
  }
}
