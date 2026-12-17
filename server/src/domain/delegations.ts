import { agentKey, type Provider } from '@office/shared';

/**
 * Tracks open delegation calls (Task / task tool) per agent.
 * Identical concurrent calls can share a key, so opens are counted rather than stored in a set.
 */
export class DelegationTracker {
  private readonly open = new Map<string, Map<string, number>>();

  begin(agentId: string, invocationId: string): void {
    const perAgent = this.open.get(agentId) ?? new Map<string, number>();
    perAgent.set(invocationId, (perAgent.get(invocationId) ?? 0) + 1);
    this.open.set(agentId, perAgent);
  }

  end(provider: Provider, rawAgentId: string, invocationId: string | undefined): void {
    const agentId = agentKey(provider, rawAgentId);
    const perAgent = this.open.get(agentId);
    if (!perAgent) {
      return;
    }
    if (invocationId !== undefined && perAgent.has(invocationId)) {
      const remaining = (perAgent.get(invocationId) ?? 1) - 1;
      if (remaining <= 0) {
        perAgent.delete(invocationId);
      } else {
        perAgent.set(invocationId, remaining);
      }
    }
    if (perAgent.size === 0) {
      this.open.delete(agentId);
    }
  }

  count(agentId: string): number {
    let total = 0;
    for (const opens of this.open.get(agentId)?.values() ?? []) {
      total += opens;
    }
    return total;
  }

  hasOpen(agentId: string): boolean {
    return this.count(agentId) > 0;
  }

  clear(agentId: string): void {
    this.open.delete(agentId);
  }
}
