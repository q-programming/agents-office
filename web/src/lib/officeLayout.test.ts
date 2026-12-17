import { AgentStatus, Provider, ProviderFilter, type Agent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import {
  computeLayout,
  countAgents,
  visibleIds,
  canDismissAgent,
  type Filters,
} from './officeLayout';

function makeAgent(id: string, overrides: Partial<Agent> = {}): Agent {
  return {
    id,
    rawId: id,
    sessionId: 's',
    provider: Provider.Droid,
    children: [],
    unlinked: false,
    isRoot: !overrides.parentId,
    placeholder: false,
    name: id,
    task: id,
    currentActivity: '',
    status: AgentStatus.Working,
    startedAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    recent: [],
    ...overrides,
  };
}

function sampleTree(): Record<string, Agent> {
  return {
    r: makeAgent('r', { children: ['b', 'f'] }),
    b: makeAgent('b', { parentId: 'r', children: ['db', 'api'], status: AgentStatus.Waiting }),
    db: makeAgent('db', { parentId: 'b', status: AgentStatus.Completed }),
    api: makeAgent('api', { parentId: 'b' }),
    f: makeAgent('f', { parentId: 'r', status: AgentStatus.Completed }),
  };
}

function node(
  layout: ReturnType<typeof computeLayout>,
  id: string,
): ReturnType<typeof computeLayout>['nodes'][number] {
  const found = layout.nodes.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`node ${id} missing from layout`);
  }
  return found;
}

const NO_FILTERS: Filters = { hideCompleted: false, provider: ProviderFilter.All, collapsed: {} };

describe('layout', () => {
  it('places every visible agent with one edge per explicit parent link', () => {
    const layout = computeLayout(sampleTree(), NO_FILTERS);

    expect(layout.nodes).toHaveLength(5);
    expect(layout.edges.map((edge) => edge.id).sort()).toEqual(['b>api', 'b>db', 'r>b', 'r>f']);
    expect(node(layout, 'r').y).toBeLessThan(node(layout, 'b').y);
    expect(node(layout, 'b').y).toBeLessThan(node(layout, 'db').y);
  });

  it('never overlaps siblings', () => {
    const layout = computeLayout(sampleTree(), NO_FILTERS);
    const row = layout.nodes.filter((candidate) => candidate.depth === 2).sort((a, b) => a.x - b.x);

    for (let index = 1; index < row.length; index++) {
      const previous = row[index - 1];
      expect(row[index]?.x).toBeGreaterThanOrEqual((previous?.x ?? 0) + (previous?.width ?? 0));
    }
  });

  it('hides a collapsed subtree and reports how many agents are hidden', () => {
    const layout = computeLayout(sampleTree(), { ...NO_FILTERS, collapsed: { b: true } });

    expect(layout.nodes.map((candidate) => candidate.id).sort()).toEqual(['b', 'f', 'r']);
    expect(node(layout, 'b').hiddenDescendants).toBe(2);
  });

  it('keeps finished agents that have live descendants when hiding completed', () => {
    const agents = sampleTree();
    agents.b = {
      ...makeAgent('b', { parentId: 'r', children: ['db', 'api'] }),
      status: AgentStatus.Completed,
    };

    const { ids } = visibleIds(agents, { ...NO_FILTERS, hideCompleted: true });

    expect([...ids].sort()).toEqual(['api', 'b', 'r']);
  });

  it('drops a dismissed root together with its whole tree', () => {
    const agents = { ...sampleTree(), x: makeAgent('x', { provider: Provider.Copilot }) };

    expect(visibleIds(agents, { ...NO_FILTERS, dismissed: { r: true } }).ids).toEqual(['x']);
  });

  it("drops other providers' trees when a provider filter is set", () => {
    const agents = { ...sampleTree(), x: makeAgent('x', { provider: Provider.Copilot }) };

    expect(visibleIds(agents, { ...NO_FILTERS, provider: ProviderFilter.Copilot }).ids).toEqual([
      'x',
    ]);
  });

  it('treats unlinked agents as separate roots with no edge', () => {
    const agents = { ...sampleTree(), o: makeAgent('o', { unlinked: true, isRoot: false }) };
    const layout = computeLayout(agents, NO_FILTERS);

    expect(layout.nodes.some((candidate) => candidate.id === 'o')).toBe(true);
    expect(layout.edges.some((edge) => edge.target === 'o')).toBe(false);
  });

  it('counts live, working and attention agents', () => {
    const agents = sampleTree();
    agents.api = { ...makeAgent('api', { parentId: 'b' }), status: AgentStatus.Attention };

    expect(countAgents(agents)).toEqual({ agents: 3, working: 1, attention: 1 });
  });
});

describe('dismissing a single agent', () => {
  it('hides a dismissed child subtree but keeps its parent and siblings', () => {
    const agents = sampleTree();
    const ids = visibleIds(agents, { ...NO_FILTERS, dismissed: { db: true } }).ids;
    expect(ids).not.toContain('db');
    expect(ids).toContain('b');
  });

  it('only allows finished agents with nothing live beneath', () => {
    const agents = sampleTree();
    expect(canDismissAgent(agents, 'db')).toBe(true);
    expect(canDismissAgent(agents, 'b')).toBe(false);
    expect(canDismissAgent(agents, 'missing')).toBe(false);
  });

  it('allows disconnected agents unless something live is beneath', () => {
    const D = AgentStatus.Disconnected;
    const tree = (child: AgentStatus): Record<string, Agent> => ({
      p: makeAgent('p', { status: D, children: ['k'] }),
      k: makeAgent('k', { parentId: 'p', status: child }),
    });
    expect(canDismissAgent({ x: makeAgent('x', { status: D }) }, 'x')).toBe(true);
    expect(canDismissAgent(tree(AgentStatus.Working), 'p')).toBe(false);
    expect(canDismissAgent(tree(D), 'p')).toBe(true);
    expect(canDismissAgent({ x: makeAgent('x', { status: D, placeholder: true }) }, 'x')).toBe(
      false,
    );
  });
});
