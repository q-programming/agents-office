import dagre from '@dagrejs/dagre';
import { AgentStatus, ProviderFilter, isFinished, isLive, type Agent } from '@office/shared';

export const NODE_WIDTH = 232;
export const OFFICE_NODE_HEIGHT = 150;
const HORIZONTAL_GAP = 36;
const VERTICAL_GAP = 70;
const GRAPH_MARGIN = 24;

export interface Filters {
  hideCompleted: boolean;
  provider: ProviderFilter;
  /** When set, only the tree whose root has this id is shown. */
  rootId?: string;
  collapsed: Record<string, true>;
  /** Roots the user cleared from the view. */
  dismissed?: Record<string, true>;
}

export interface LaidNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hiddenDescendants: number;
  depth: number;
}

export interface LaidEdge {
  id: string;
  source: string;
  target: string;
  live: boolean;
}

export interface Layout {
  nodes: LaidNode[];
  edges: LaidEdge[];
}

export interface Counts {
  agents: number;
  working: number;
  attention: number;
}

type AgentMap = Record<string, Agent>;

/** Forest roots: agents with no explicit parent, including unlinked ones. */
export function rootsOf(agents: AgentMap): Agent[] {
  return Object.values(agents)
    .filter((agent) => !agent.parentId || !agents[agent.parentId])
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
}

function countSubtree(agents: AgentMap, id: string): number {
  const children = agents[id]?.children ?? [];
  return 1 + children.reduce((total, childId) => total + countSubtree(agents, childId), 0);
}

/** True if the subtree holds anything not finished, so live descendants keep their finished ancestors visible. */
function hasUnfinished(agents: AgentMap, id: string, memo: Map<string, boolean>): boolean {
  const cached = memo.get(id);
  if (cached !== undefined) {
    return cached;
  }
  const agent = agents[id];
  const result =
    agent !== undefined &&
    (!isFinished(agent.status) ||
      agent.children.some((childId) => hasUnfinished(agents, childId, memo)));
  memo.set(id, result);
  return result;
}

/** True if the subtree holds anything live (neither finished nor disconnected). Memoised per id. */
function hasLiveInSubtree(agents: AgentMap, id: string, memo: Map<string, boolean>): boolean {
  const cached = memo.get(id);
  if (cached !== undefined) {
    return cached;
  }
  const agent = agents[id];
  const result =
    agent !== undefined &&
    (isLive(agent.status) ||
      agent.children.some((childId) => hasLiveInSubtree(agents, childId, memo)));
  memo.set(id, result);
  return result;
}

/** True if the agent or anything beneath it is live; used to revive dismissed agents that report again. */
export function hasLiveAgent(agents: AgentMap, id: string): boolean {
  return hasLiveInSubtree(agents, id, new Map());
}

/** A finished or disconnected agent may be dismissed only if nothing beneath it is live (dismissing hides its subtree). */
export function canDismissAgent(agents: AgentMap, id: string): boolean {
  const agent = agents[id];
  return (
    agent !== undefined && !agent.placeholder && !isLive(agent.status) && !hasLiveAgent(agents, id)
  );
}

function isRootVisible(root: Agent, filters: Filters): boolean {
  const providerMatches =
    filters.provider === ProviderFilter.All || root.provider === (filters.provider as string);
  const rootMatches = filters.rootId === undefined || root.id === filters.rootId;
  return providerMatches && rootMatches && !filters.dismissed?.[root.id];
}

export function visibleIds(
  agents: AgentMap,
  filters: Filters,
): { ids: string[]; hidden: Record<string, number> } {
  const ids: string[] = [];
  const hidden: Record<string, number> = {};
  const memo = new Map<string, boolean>();

  const walk = (id: string): void => {
    const agent = agents[id];
    if (!agent) {
      return;
    }
    ids.push(id);
    if (filters.collapsed[id]) {
      hidden[id] = agent.children.reduce(
        (total, childId) => total + countSubtree(agents, childId),
        0,
      );
      return;
    }
    for (const childId of agent.children) {
      if (filters.dismissed?.[childId]) {
        continue;
      }
      if (filters.hideCompleted && !hasUnfinished(agents, childId, memo)) {
        continue;
      }
      walk(childId);
    }
  };

  for (const root of rootsOf(agents)) {
    if (!isRootVisible(root, filters)) {
      continue;
    }
    if (filters.hideCompleted && !hasUnfinished(agents, root.id, memo)) {
      continue;
    }
    walk(root.id);
  }
  return { ids, hidden };
}

function depthOf(agents: AgentMap, id: string): number {
  let depth = 0;
  let current = agents[id];
  while (current?.parentId && agents[current.parentId]) {
    depth += 1;
    current = agents[current.parentId];
  }
  return depth;
}

export function computeLayout(
  agents: AgentMap,
  filters: Filters,
  nodeHeight: number = OFFICE_NODE_HEIGHT,
): Layout {
  const { ids, hidden } = visibleIds(agents, filters);
  const visible = new Set(ids);

  const graph = new dagre.graphlib.Graph();
  graph.setGraph({
    rankdir: 'TB',
    nodesep: HORIZONTAL_GAP,
    ranksep: VERTICAL_GAP,
    marginx: GRAPH_MARGIN,
    marginy: GRAPH_MARGIN,
    ranker: 'tight-tree',
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const edges: LaidEdge[] = [];
  for (const id of ids) {
    graph.setNode(id, { width: NODE_WIDTH, height: nodeHeight });
  }
  for (const id of ids) {
    const agent = agents[id];
    if (agent?.parentId && visible.has(agent.parentId)) {
      graph.setEdge(agent.parentId, id);
      edges.push({
        id: `${agent.parentId}>${id}`,
        source: agent.parentId,
        target: id,
        live: isLive(agent.status),
      });
    }
  }
  dagre.layout(graph);

  const nodes = ids.map((id): LaidNode => {
    const position = graph.node(id);
    return {
      id,
      x: position.x - NODE_WIDTH / 2,
      y: position.y - nodeHeight / 2,
      width: NODE_WIDTH,
      height: nodeHeight,
      hiddenDescendants: hidden[id] ?? 0,
      depth: depthOf(agents, id),
    };
  });
  return { nodes, edges };
}

export function countAgents(agents: AgentMap): Counts {
  const list = Object.values(agents);
  return {
    agents: list.filter((agent) => isLive(agent.status)).length,
    working: list.filter(
      (agent) => agent.status === AgentStatus.Working || agent.status === AgentStatus.Thinking,
    ).length,
    attention: list.filter((agent) => agent.status === AgentStatus.Attention).length,
  };
}
