import { AgentStatus, Provider, type Agent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { emptyChanges } from '../../src/domain/changes.js';
import {
  detachFromParent,
  hasBusyChild,
  isAncestor,
  rootOf,
  subtree,
} from '../../src/domain/tree.js';

function agent(id: string, parentId?: string, status: AgentStatus = AgentStatus.Working): Agent {
  return {
    id,
    rawId: id,
    sessionId: id,
    provider: Provider.Droid,
    parentId,
    children: [],
    unlinked: false,
    isRoot: !parentId,
    placeholder: false,
    name: id,
    task: '',
    currentActivity: '',
    status,
    startedAt: '',
    updatedAt: '',
    recent: [],
  };
}

function build(...agents: Agent[]): Map<string, Agent> {
  const map = new Map(agents.map((a) => [a.id, a]));
  for (const a of agents) {
    if (a.parentId) {
      map.get(a.parentId)?.children.push(a.id);
    }
  }
  return map;
}

describe('tree helpers', () => {
  it('collects a subtree and finds the root', () => {
    const agents = build(agent('r'), agent('a', 'r'), agent('b', 'a'));
    expect(subtree(agents, 'r').sort()).toEqual(['a', 'b', 'r']);
    expect(rootOf(agents, 'b')).toBe('r');
    expect(rootOf(agents, 'missing')).toBe('missing');
  });

  it('detects ancestors including itself and terminates on cycles', () => {
    const agents = build(agent('r'), agent('a', 'r'));
    expect(isAncestor(agents, 'r', 'a')).toBe(true);
    expect(isAncestor(agents, 'a', 'a')).toBe(true);
    expect(isAncestor(agents, 'a', 'r')).toBe(false);
    const x = agent('x', 'y');
    const y = agent('y', 'x');
    expect(
      isAncestor(
        new Map([
          ['x', x],
          ['y', y],
        ]),
        'z',
        'x',
      ),
    ).toBe(false);
  });

  it('reports busy children only when live and not idle', () => {
    const agents = build(
      agent('r'),
      agent('idle', 'r', AgentStatus.Idle),
      agent('done', 'r', AgentStatus.Completed),
    );
    const root = agents.get('r') as Agent;
    expect(hasBusyChild(agents, root)).toBe(false);
    agents.get('idle')!.status = AgentStatus.Working;
    expect(hasBusyChild(agents, root)).toBe(true);
  });

  it('detaches from the parent and flags it as changed', () => {
    const agents = build(agent('r'), agent('a', 'r'));
    const changes = emptyChanges();
    detachFromParent(agents, agents.get('a') as Agent, changes);
    expect(agents.get('r')?.children).toEqual([]);
    expect([...changes.upsert]).toEqual(['r']);
  });
});
