import { AgentStatus, EventType, Provider, type AgentEvent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { AgentState } from '../../src/domain/agent-state.js';

let now = 1_800_000_000_000;
let counter = 0;

function ev(
  agentId: string,
  type: EventType,
  extra: Partial<AgentEvent> = {},
  at = now,
): AgentEvent {
  counter += 1;
  return {
    eventId: `s-${counter}`,
    provider: Provider.Droid,
    sessionId: agentId,
    agentId,
    type,
    timestamp: new Date(at).toISOString(),
    ...extra,
  };
}

const options = {
  staleAfterMs: 1000,
  pruneAfterMs: 5000,
  childPruneAfterMs: 2000,
  quietChildAfterMs: 1000,
  now: () => now,
};

describe('Sweeper', () => {
  it('marks silent live agents disconnected, then prunes the tree', () => {
    now = 1_800_000_000_000;
    const state = new AgentState(options);
    state.apply(ev('a', EventType.Thinking));
    now += 2000;
    const first = state.sweep();
    expect(first.upsert.has('droid:a')).toBe(true);
    expect(state.agents.get('droid:a')?.status).toBe(AgentStatus.Disconnected);
    now += 6000;
    const second = state.sweep();
    expect(second.removed.has('droid:a')).toBe(true);
    expect(state.agents.size).toBe(0);
  });

  it('labels a silent idle agent as closed rather than crashed', () => {
    now = 1_800_000_000_000;
    const state = new AgentState(options);
    state.apply(ev('a', EventType.Idle));
    now += 2000;
    state.sweep();
    expect(state.agents.get('droid:a')?.currentActivity).toContain('closed');
  });

  it('prunes a finished child from a live parent', () => {
    now = 1_800_000_000_000;
    const state = new AgentState(options);
    state.apply(ev('p', EventType.Thinking));
    state.apply(ev('c', EventType.Started, { parentAgentId: 'p' }));
    state.apply(ev('c', EventType.Completed, { parentAgentId: 'p' }));
    now += 500;
    state.apply(ev('p', EventType.Thinking));
    expect(state.sweep().removed.size).toBe(0);
    now += 2500;
    state.apply(ev('p', EventType.Thinking));
    const changes = state.sweep();
    expect(changes.removed.has('droid:c')).toBe(true);
    expect(state.agents.get('droid:p')?.children).toEqual([]);
  });

  it('evicts oldest idle trees over the cap, never live or current ones', () => {
    now = 1_800_000_000_000;
    const state = new AgentState({
      ...options,
      staleAfterMs: 1e12,
      pruneAfterMs: 1e12,
      maxAgents: 3,
    });
    state.apply(ev('live', EventType.Thinking, {}, now));
    state.apply(ev('old', EventType.Idle, {}, now + 1));
    state.apply(ev('newer', EventType.Idle, {}, now + 2));
    const changes = state.apply(ev('newest', EventType.Idle, {}, now + 3));
    expect(state.agents.size).toBe(3);
    expect(state.agents.has('droid:old')).toBe(false);
    expect(changes.removed.has('droid:old')).toBe(true);
    expect(state.agents.has('droid:live')).toBe(true);
    expect(state.agents.has('droid:newest')).toBe(true);
  });

  it('allows exceeding the cap when everything is live', () => {
    const state = new AgentState({ ...options, staleAfterMs: 1e12, maxAgents: 1 });
    state.apply(ev('a', EventType.Thinking, {}, now));
    state.apply(ev('b', EventType.Thinking, {}, now));
    expect(state.agents.size).toBe(2);
  });
});
