import { AgentStatus, Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { AgentState } from '../../src/domain/agent-state.js';
import { loadFixture, mustGet, replay, toEvents } from '../helpers.js';

describe('real Droid capture (parent + 2 parallel Task subagents)', () => {
  const events = toEvents(Provider.Droid, loadFixture('droid1'));
  const state = replay(events);
  const roots = [...state.agents.values()].filter((agent) => agent.isRoot);

  it('builds exactly one root with two children linked by calling_session_id', () => {
    expect(roots).toHaveLength(1);
    const root = mustGet(roots[0], 'root agent');
    const children = root.children.map((id) => mustGet(state.agents.get(id), 'child'));
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.parentId).toBe(root.id);
      expect(child.unlinked).toBe(false);
    }
  });

  it('marks every agent completed after SubagentStop and SessionEnd', () => {
    for (const agent of state.agents.values()) {
      expect(agent.status).toBe(AgentStatus.Completed);
    }
  });

  it('shows the root as waiting while both Task calls are open', () => {
    const firstCompletion = events.findIndex((event) => event.type === 'agent.completed');
    const midway = replay(events.slice(0, firstCompletion));
    const root = mustGet(
      [...midway.agents.values()].find((agent) => agent.isRoot),
      'root agent',
    );
    expect(root.status).toBe(AgentStatus.Waiting);
    expect(root.children).toHaveLength(2);
  });

  it('groups the whole tree into one session', () => {
    expect(state.sessions()).toHaveLength(1);
  });
});

describe('real Copilot capture (parent + 2 parallel explore subagents)', () => {
  const events = toEvents(Provider.Copilot, loadFixture('copilot1'));
  const state = replay(events);

  it('links both children to the root session via parentAgentId', () => {
    const roots = [...state.agents.values()].filter((agent) => agent.isRoot);
    expect(roots).toHaveLength(1);
    const root = mustGet(roots[0], 'root agent');
    const children = root.children.map((id) => mustGet(state.agents.get(id), 'child'));
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.name).toBe('explore');
      expect(child.unlinked).toBe(false);
    }
  });

  it('does not treat agent_idle notifications as attention', () => {
    const anyAttention = [...state.agents.values()].some((agent) => agent.attention !== undefined);
    expect(anyAttention).toBe(false);
  });

  it('is idempotent under duplicate delivery', () => {
    const twice = new AgentState();
    for (const event of [...events, ...events]) {
      twice.apply(event);
    }
    expect([...twice.agents.keys()].sort()).toEqual([...state.agents.keys()].sort());
  });

  it('produces the same hierarchy when events arrive in reverse order', () => {
    const reversed = replay([...events].reverse());
    const root = [...reversed.agents.values()].find(
      (agent) => !agent.parentId && agent.children.length === 2,
    );
    expect(root).toBeDefined();
  });
});
