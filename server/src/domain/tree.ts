import { AgentStatus, isLive, type Agent } from '@office/shared';
import type { Changes } from './changes.js';

export const MAX_TREE_DEPTH = 64;
export const MAX_TREE_SIZE = 10_000;

export type AgentMap = ReadonlyMap<string, Agent>;

/** Ids of an agent and all its descendants, bounded by MAX_TREE_SIZE. */
export function subtree(agents: AgentMap, rootId: string): string[] {
  const collected: string[] = [];
  const pending = [rootId];
  while (pending.length > 0 && collected.length < MAX_TREE_SIZE) {
    const current = pending.pop();
    if (current === undefined) {
      break;
    }
    collected.push(current);
    pending.push(...(agents.get(current)?.children ?? []));
  }
  return collected;
}

/** Root of the tree an agent belongs to, found by walking explicit parent links only. */
export function rootOf(agents: AgentMap, agentId: string): string {
  let current = agentId;
  for (let depth = 0; depth < MAX_TREE_DEPTH; depth++) {
    const parentId = agents.get(current)?.parentId;
    if (!parentId) {
      return current;
    }
    current = parentId;
  }
  return current;
}

/** True when `candidateId` appears on the parent chain starting at `ofId` (inclusive). */
export function isAncestor(agents: AgentMap, candidateId: string, ofId: string): boolean {
  let current: string | undefined = ofId;
  for (let depth = 0; current && depth < MAX_TREE_DEPTH; depth++) {
    if (current === candidateId) {
      return true;
    }
    current = agents.get(current)?.parentId;
  }
  return false;
}

/** True when any child is live and not idle, i.e. still doing work the parent may be waiting on. */
export function hasBusyChild(agents: AgentMap, agent: Agent): boolean {
  return agent.children.some((childId) => {
    const child = agents.get(childId);
    return child !== undefined && isLive(child.status) && child.status !== AgentStatus.Idle;
  });
}

/** Removes the agent from its current parent's child list, flagging the parent as changed. */
export function detachFromParent(agents: AgentMap, agent: Agent, changes: Changes): void {
  const previous = agent.parentId ? agents.get(agent.parentId) : undefined;
  if (!previous) {
    return;
  }
  previous.children = previous.children.filter((childId) => childId !== agent.id);
  changes.upsert.add(previous.id);
}
