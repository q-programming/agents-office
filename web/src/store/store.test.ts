import {
  AgentStatus,
  ConnectionState,
  Provider,
  ServerMessageKind,
  type Agent,
  type PatchMessage,
  type SnapshotMessage,
} from '@office/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyMessage, useStore } from './index';

function makeAgent(id: string, status: AgentStatus = AgentStatus.Working): Agent {
  return {
    id,
    rawId: id,
    sessionId: 's',
    provider: Provider.Droid,
    children: [],
    unlinked: false,
    isRoot: true,
    placeholder: false,
    name: id,
    task: id,
    currentActivity: '',
    status,
    startedAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    recent: [],
  };
}

const snapshot = (agents: Agent[]): SnapshotMessage => ({
  kind: ServerMessageKind.Snapshot,
  seq: 0,
  data: { agents, sessions: [], capabilities: {}, serverTime: '2026-01-01T00:00:00Z' },
});

const patch = (upsert: Agent[], removed: string[] = []): PatchMessage => ({
  kind: ServerMessageKind.Patch,
  seq: 1,
  upsert,
  sessions: [],
  removed,
});

describe('applyMessage', () => {
  it('replaces everything on a snapshot', () => {
    const before = applyMessage(
      { agents: { old: makeAgent('old') }, sessions: [], capabilities: {} },
      snapshot([makeAgent('a')]),
    );
    expect(Object.keys(before.agents)).toEqual(['a']);
  });

  it('merges upserts and removals on a patch', () => {
    const start = {
      agents: { a: makeAgent('a'), b: makeAgent('b') },
      sessions: [],
      capabilities: {},
    };
    const next = applyMessage(
      start,
      patch([makeAgent('a', AgentStatus.Completed), makeAgent('c')], ['b']),
    );

    expect(Object.keys(next.agents).sort()).toEqual(['a', 'c']);
    expect(next.agents.a?.status).toBe(AgentStatus.Completed);
  });
});

describe('pause', () => {
  beforeEach(() => {
    useStore.setState({
      agents: {},
      paused: false,
      bufferedWhilePaused: [],
      connection: ConnectionState.Live,
    });
  });

  it('buffers patches while paused and applies them on resume', () => {
    const store = useStore.getState();
    store.receive(snapshot([makeAgent('a')]));
    store.setPaused(true);
    useStore.getState().receive(patch([makeAgent('b')]));

    expect(Object.keys(useStore.getState().agents)).toEqual(['a']);

    useStore.getState().setPaused(false);
    expect(Object.keys(useStore.getState().agents).sort()).toEqual(['a', 'b']);
    expect(useStore.getState().bufferedWhilePaused).toHaveLength(0);
  });

  it('still applies a snapshot while paused so a reconnect never leaves stale data', () => {
    const store = useStore.getState();
    store.receive(snapshot([makeAgent('a')]));
    store.setPaused(true);
    useStore.getState().receive(snapshot([makeAgent('z')]));

    expect(Object.keys(useStore.getState().agents)).toEqual(['z']);
  });

  it('drops buffered patches when a snapshot arrives so resume never replays stale patches', () => {
    const store = useStore.getState();
    store.receive(snapshot([makeAgent('a')]));
    store.setPaused(true);
    useStore.getState().receive(patch([makeAgent('b')]));
    expect(useStore.getState().bufferedWhilePaused).toHaveLength(1);
    useStore.getState().receive(snapshot([makeAgent('z')]));
    expect(useStore.getState().bufferedWhilePaused).toEqual([]);
    useStore.getState().setPaused(false);
    expect(Object.keys(useStore.getState().agents)).toEqual(['z']);
  });
});

describe('dismissAgent', () => {
  const tree = (
    childStatus: AgentStatus,
    rootStatus: AgentStatus = AgentStatus.Working,
  ): Agent[] => [
    { ...makeAgent('r', rootStatus), children: ['c'] },
    { ...makeAgent('c', childStatus), parentId: 'r', isRoot: false },
  ];

  beforeEach(() => {
    useStore.setState({ dismissed: {}, selectedId: undefined });
  });

  it('dismisses a finished agent and clears selection', () => {
    useStore.setState({
      agents: Object.fromEntries(tree(AgentStatus.Completed).map((a) => [a.id, a])),
      selectedId: 'c',
    });
    useStore.getState().dismissAgent('c');
    expect(useStore.getState().dismissed).toEqual({ c: true });
    expect(useStore.getState().selectedId).toBeUndefined();
  });

  it('ignores agents that are still active', () => {
    useStore.setState({
      agents: Object.fromEntries(tree(AgentStatus.Working).map((a) => [a.id, a])),
    });
    useStore.getState().dismissAgent('c');
    expect(useStore.getState().dismissed).toEqual({});
  });

  it('ignores a finished agent with a live descendant, and unknown ids', () => {
    useStore.setState({
      agents: Object.fromEntries(
        tree(AgentStatus.Working, AgentStatus.Completed).map((a) => [a.id, a]),
      ),
    });
    useStore.getState().dismissAgent('r');
    useStore.getState().dismissAgent('nope');
    expect(useStore.getState().dismissed).toEqual({});
  });

  it('revives a dismissed disconnected agent when it reports live again', () => {
    useStore.setState({
      agents: { c: makeAgent('c', AgentStatus.Disconnected) },
    });
    useStore.getState().dismissAgent('c');
    expect(useStore.getState().dismissed).toEqual({ c: true });
    useStore.getState().receive(patch([makeAgent('c', AgentStatus.Disconnected)]));
    expect(useStore.getState().dismissed).toEqual({ c: true });
    useStore.getState().receive(patch([makeAgent('c', AgentStatus.Working)]));
    expect(useStore.getState().dismissed).toEqual({});
  });

  it('keeps finished agents dismissed and revives on paused-buffer flush', () => {
    useStore.setState({
      agents: {
        c: makeAgent('c', AgentStatus.Completed),
        d: makeAgent('d', AgentStatus.Disconnected),
      },
      dismissed: { c: true, d: true },
    });
    useStore.getState().setPaused(true);
    useStore.getState().receive(patch([makeAgent('d', AgentStatus.Working)]));
    useStore.getState().setPaused(false);
    expect(useStore.getState().dismissed).toEqual({ c: true });
  });
});
