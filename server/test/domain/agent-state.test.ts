// SYNTHETIC events: these exercise reducer logic only. Real-CLI proof lives in real-fixtures.test.ts and docs/INTEGRATION.md.
import {
  AgentStatus,
  AttentionKind,
  EventType,
  Provider,
  type Agent,
  type AgentEvent,
} from '@office/shared';
import { describe, expect, it } from 'vitest';
import { AgentState } from '../../src/domain/agent-state.js';
import { mustGet } from '../helpers.js';

const BASE_TIME_MS = 1_800_000_000_000;
let counter = 0;

const at = (seconds: number): string => new Date(BASE_TIME_MS + seconds * 1000).toISOString();

function makeEvent(
  overrides: Partial<AgentEvent> & Pick<AgentEvent, 'type' | 'agentId'>,
): AgentEvent {
  counter += 1;
  return {
    eventId: `event-${counter}`,
    provider: Provider.Droid,
    sessionId: overrides.agentId,
    timestamp: at(counter),
    ...overrides,
  };
}

const droid = (id: string): string => `droid:${id}`;

function agentOf(state: AgentState, id: string): Agent {
  return mustGet(state.agents.get(droid(id)), `agent ${id}`);
}

function start(state: AgentState, agentId: string, parentAgentId?: string): void {
  state.apply(makeEvent({ type: EventType.Started, agentId, parentAgentId }));
}

describe('hierarchy', () => {
  it('supports nested delegation (root -> backend -> db + api)', () => {
    const state = new AgentState();
    start(state, 'root');
    start(state, 'backend', 'root');
    start(state, 'db', 'backend');
    start(state, 'api', 'backend');

    expect([...agentOf(state, 'backend').children].sort()).toEqual([droid('api'), droid('db')]);
    expect(state.rootOf(droid('db'))).toBe(droid('root'));
    expect(state.subtree(droid('root'))).toHaveLength(4);
  });

  it('never invents a parent: a child without parent evidence is unlinked and parentless', () => {
    const state = new AgentState();
    start(state, 'root');
    state.apply(makeEvent({ type: EventType.Started, agentId: 'orphan', linkUnknown: true }));

    const orphan = agentOf(state, 'orphan');
    expect(orphan.parentId).toBeUndefined();
    expect(orphan.unlinked).toBe(true);
    expect(orphan.isRoot).toBe(false);
    expect(agentOf(state, 'root').children).toEqual([]);
  });

  it('keeps concurrent sessions fully separate', () => {
    const state = new AgentState();
    start(state, 'A');
    start(state, 'B');
    start(state, 'a1', 'A');

    expect(state.sessions()).toHaveLength(2);
    expect(agentOf(state, 'B').children).toEqual([]);
  });

  it('does not collide the same raw id across providers', () => {
    const state = new AgentState();
    state.apply(makeEvent({ type: EventType.Started, agentId: 'x', provider: Provider.Droid }));
    state.apply(makeEvent({ type: EventType.Started, agentId: 'x', provider: Provider.Copilot }));

    expect(state.agents.size).toBe(2);
  });

  it('rejects self-parent and cycles', () => {
    const state = new AgentState();
    start(state, 'a', 'a');
    start(state, 'b', 'a');
    state.apply(makeEvent({ type: EventType.Activity, agentId: 'a', parentAgentId: 'b' }));

    expect(agentOf(state, 'a').parentId).toBeUndefined();
  });
});

describe('robustness', () => {
  it('drops exact duplicate events', () => {
    const state = new AgentState();
    const event = makeEvent({ type: EventType.Started, agentId: 'r' });
    state.apply(event);
    const changes = state.apply(event);

    expect(changes.upsert.size).toBe(0);
    expect(agentOf(state, 'r').recent).toHaveLength(1);
  });

  it('creates the parent placeholder when a child arrives first, then fills it in', () => {
    const state = new AgentState();
    start(state, 'kid', 'boss');
    expect(agentOf(state, 'boss').children).toEqual([droid('kid')]);

    state.apply(makeEvent({ type: EventType.Activity, agentId: 'boss', activity: 'Editing a.ts' }));

    expect(agentOf(state, 'boss').currentActivity).toBe('Editing a.ts');
    expect(state.sessions()).toHaveLength(1);
  });

  it('flags a parent named only by its child as a placeholder until it reports itself', () => {
    const state = new AgentState();
    start(state, 'kid', 'boss');

    const placeholder = agentOf(state, 'boss');
    expect(placeholder.placeholder).toBe(true);
    expect(placeholder.task).toBe('Parent not yet seen');
    expect(agentOf(state, 'kid').placeholder).toBe(false);

    start(state, 'boss');
    expect(agentOf(state, 'boss').placeholder).toBe(false);
    expect(agentOf(state, 'boss').task).toBe('CLI session');
  });

  it('ignores a completion for an agent it never saw instead of fabricating one', () => {
    const state = new AgentState();
    state.apply(makeEvent({ type: EventType.Completed, agentId: 'ghost' }));

    expect(state.agents.size).toBe(0);
  });

  it('does not let an out-of-order older activity overwrite newer state', () => {
    const state = new AgentState();
    state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(1) }));
    state.apply(
      makeEvent({ type: EventType.Activity, agentId: 'r', activity: 'new', timestamp: at(10) }),
    );
    state.apply(
      makeEvent({ type: EventType.Activity, agentId: 'r', activity: 'old', timestamp: at(5) }),
    );

    expect(agentOf(state, 'r').currentActivity).toBe('new');
  });

  it('lets a finished root rejoin on a new session start even with an older timestamp', () => {
    const state = new AgentState();
    state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(1) }));
    state.apply(
      makeEvent({ type: EventType.Completed, agentId: 'r', sessionEnded: true, timestamp: at(10) }),
    );
    state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(5) }));

    expect(agentOf(state, 'r').status).toBe(AgentStatus.Working);
  });

  it('does not resurrect a completed child on a late tool event', () => {
    const state = new AgentState();
    start(state, 'r');
    start(state, 'c', 'r');
    state.apply(makeEvent({ type: EventType.Completed, agentId: 'c', parentAgentId: 'r' }));
    state.apply(
      makeEvent({ type: EventType.Activity, agentId: 'c', parentAgentId: 'r', activity: 'late' }),
    );

    expect(agentOf(state, 'c').status).toBe(AgentStatus.Completed);
  });

  it('does not complete still-running children when the root session ends', () => {
    const state = new AgentState();
    start(state, 'r');
    start(state, 'c', 'r');
    state.apply(makeEvent({ type: EventType.Completed, agentId: 'r', sessionEnded: true }));

    expect(agentOf(state, 'r').status).toBe(AgentStatus.Completed);
    expect(agentOf(state, 'c').status).toBe(AgentStatus.Working);
  });

  it('marks agents disconnected after the stale window and prunes old finished trees', () => {
    let now = Date.parse(at(0));
    const state = new AgentState({ staleAfterMs: 60_000, pruneAfterMs: 120_000, now: () => now });
    state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));

    now += 61_000;
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);

    now += 130_000;
    const changes = state.sweep();
    expect(changes.removed.has(droid('r'))).toBe(true);
    expect(state.agents.size).toBe(0);
  });

  describe('stale wording', () => {
    const STALE = 60_000;
    function setup(): { state: AgentState; advance: (ms: number) => void } {
      let now = Date.parse(at(0));
      const state = new AgentState({ staleAfterMs: STALE, now: () => now });
      return {
        state,
        advance: (ms) => {
          now += ms;
        },
      };
    }

    it('labels a stale Idle agent as a closed session and revives it on a new event', () => {
      const { state, advance } = setup();
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(makeEvent({ type: EventType.Idle, agentId: 'r', timestamp: at(0) }));
      advance(STALE + 1000);
      state.sweep();
      expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);
      expect(agentOf(state, 'r').currentActivity).toBe('Session closed (no end signal)');

      state.apply(makeEvent({ type: EventType.Activity, agentId: 'r', timestamp: at(1000) }));
      expect(agentOf(state, 'r').status).toBe(AgentStatus.Working);
    });

    it('keeps the crash wording for a stale Working agent', () => {
      const { state, advance } = setup();
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(makeEvent({ type: EventType.Activity, agentId: 'r', timestamp: at(0) }));
      advance(STALE + 1000);
      state.sweep();
      expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);
      expect(agentOf(state, 'r').currentActivity).toBe('No signal (session may have crashed)');
    });
  });

  describe('finished sub-agents', () => {
    const CHILD_TTL_MS = 60_000;

    function treeWithFinishedChild(): { state: AgentState; advance: (ms: number) => void } {
      let now = Date.parse(at(0));
      const state = new AgentState({ childPruneAfterMs: CHILD_TTL_MS, now: () => now });
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(
        makeEvent({ type: EventType.Started, agentId: 'c', parentAgentId: 'r', timestamp: at(1) }),
      );
      state.apply(
        makeEvent({
          type: EventType.Completed,
          agentId: 'c',
          parentAgentId: 'r',
          timestamp: at(2),
        }),
      );
      return { state, advance: (ms) => (now += ms) };
    }

    it('stay for two minutes by default', () => {
      let now = Date.parse(at(0));
      const state = new AgentState({ now: () => now });
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(
        makeEvent({ type: EventType.Started, agentId: 'c', parentAgentId: 'r', timestamp: at(1) }),
      );
      state.apply(
        makeEvent({
          type: EventType.Completed,
          agentId: 'c',
          parentAgentId: 'r',
          timestamp: at(2),
        }),
      );

      now = Date.parse(at(2)) + 119_000;
      expect(state.sweep().removed.size).toBe(0);

      now = Date.parse(at(2)) + 121_000;
      expect(state.sweep().removed).toEqual(new Set([droid('c')]));
    });

    it('leave their parent once the window has passed, while the parent stays', () => {
      const { state, advance } = treeWithFinishedChild();

      advance(30_000);
      expect(state.sweep().removed.size).toBe(0);
      expect(agentOf(state, 'c').status).toBe(AgentStatus.Completed);

      advance(40_000);
      const changes = state.sweep();
      expect(changes.removed).toEqual(new Set([droid('c')]));
      expect(agentOf(state, 'r').children).toEqual([]);
      expect(state.agents.has(droid('c'))).toBe(false);
    });

    it('are kept while one of their own descendants is still running', () => {
      const { state, advance } = treeWithFinishedChild();
      state.apply(
        makeEvent({ type: EventType.Started, agentId: 'g', parentAgentId: 'c', timestamp: at(3) }),
      );

      advance(10 * CHILD_TTL_MS);
      expect(state.sweep().removed.size).toBe(0);
      expect(agentOf(state, 'c').status).toBe(AgentStatus.Completed);
      expect(agentOf(state, 'g').status).toBe(AgentStatus.Working);
    });

    it('never remove a root, which keeps the longer retention', () => {
      let now = Date.parse(at(0));
      const state = new AgentState({ childPruneAfterMs: CHILD_TTL_MS, now: () => now });
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(
        makeEvent({
          type: EventType.Completed,
          agentId: 'r',
          sessionEnded: true,
          timestamp: at(1),
        }),
      );

      now += 10 * CHILD_TTL_MS;
      state.sweep();
      expect(state.agents.has(droid('r'))).toBe(true);
    });

    it('do not remove a disconnected child, which may still come back', () => {
      let now = Date.parse(at(0));
      const state = new AgentState({
        staleAfterMs: 1000,
        childPruneAfterMs: CHILD_TTL_MS,
        pruneAfterMs: 10_000_000,
        now: () => now,
      });
      state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
      state.apply(
        makeEvent({ type: EventType.Started, agentId: 'c', parentAgentId: 'r', timestamp: at(1) }),
      );

      now += 5 * CHILD_TTL_MS;
      state.sweep();
      expect(agentOf(state, 'c').status).toBe(AgentStatus.Disconnected);
    });
  });

  it('does not mark completed agents disconnected', () => {
    let now = Date.parse(at(0));
    const state = new AgentState({ staleAfterMs: 1000, now: () => now });
    state.apply(makeEvent({ type: EventType.Started, agentId: 'r', timestamp: at(0) }));
    state.apply(
      makeEvent({ type: EventType.Completed, agentId: 'r', sessionEnded: true, timestamp: at(1) }),
    );

    now += 999_999;
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Completed);
  });
});

describe('status semantics', () => {
  function startWithDelegation(state: AgentState, invocationIds: string[]): void {
    start(state, 'r');
    for (const invocationId of invocationIds) {
      state.apply(makeEvent({ type: EventType.Waiting, agentId: 'r', invocationId }));
    }
  }

  function closeDelegation(state: AgentState, invocationId: string): void {
    state.apply(
      makeEvent({ type: EventType.Thinking, agentId: 'r', invocationId, closesInvocation: true }),
    );
  }

  it('is waiting only while a delegation is open and returns to thinking when it closes', () => {
    const state = new AgentState();
    startWithDelegation(state, ['T1']);
    start(state, 'c', 'r');
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);

    state.apply(makeEvent({ type: EventType.Completed, agentId: 'c', parentAgentId: 'r' }));
    closeDelegation(state, 'T1');

    expect(agentOf(state, 'r').status).toBe(AgentStatus.Thinking);
  });

  it('stays waiting until ALL parallel delegations close', () => {
    const state = new AgentState();
    startWithDelegation(state, ['T1', 'T2']);

    closeDelegation(state, 'T1');
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);

    closeDelegation(state, 'T2');
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Thinking);
  });

  it('counts identical concurrent delegations instead of collapsing them', () => {
    const state = new AgentState();
    startWithDelegation(state, ['same', 'same']);

    closeDelegation(state, 'same');

    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);
  });

  it('carries attention kind and message, and clears them when work resumes', () => {
    const state = new AgentState();
    start(state, 'r');
    state.apply(
      makeEvent({
        type: EventType.Attention,
        agentId: 'r',
        attention: { kind: AttentionKind.PermissionPrompt, message: 'Run rm' },
      }),
    );

    const waiting = agentOf(state, 'r');
    expect(waiting.status).toBe(AgentStatus.Attention);
    expect(waiting.attention?.kind).toBe(AttentionKind.PermissionPrompt);
    expect(waiting.currentActivity).toContain('Needs approval');

    state.apply(makeEvent({ type: EventType.Activity, agentId: 'r', activity: 'Running tests' }));

    const resumed = agentOf(state, 'r');
    expect(resumed.status).toBe(AgentStatus.Working);
    expect(resumed.attention).toBeUndefined();
  });

  it('clears a permission prompt when the tool it was raised for finishes, but not when another tool does', () => {
    const state = new AgentState();
    start(state, 'r');
    state.apply(
      makeEvent({
        type: EventType.Activity,
        agentId: 'r',
        invocationId: 'tool-a',
        activity: 'Running a',
      }),
    );
    state.apply(
      makeEvent({
        type: EventType.Attention,
        agentId: 'r',
        attention: { kind: AttentionKind.PermissionPrompt },
      }),
    );
    state.apply(
      makeEvent({
        type: EventType.Thinking,
        agentId: 'r',
        invocationId: 'tool-other',
        activity: 'Reviewing results',
      }),
    );
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Attention);

    state.apply(
      makeEvent({
        type: EventType.Thinking,
        agentId: 'r',
        invocationId: 'tool-a',
        activity: 'Reviewing results',
      }),
    );
    const answered = agentOf(state, 'r');
    expect(answered.status).toBe(AgentStatus.Thinking);
    expect(answered.attention).toBeUndefined();
  });

  it('shows an idle root as waiting while its background children are busy, and idle again once they finish', () => {
    const state = new AgentState();
    start(state, 'r');
    start(state, 'c1', 'r');
    state.apply(makeEvent({ type: EventType.Idle, agentId: 'r' }));
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);

    state.apply(makeEvent({ type: EventType.Completed, agentId: 'c1' }));
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Idle);
  });

  it('clears a pending prompt when the agent then delegates to subagents', () => {
    const state = new AgentState();
    start(state, 'r');
    state.apply(
      makeEvent({
        type: EventType.Attention,
        agentId: 'r',
        attention: { kind: AttentionKind.PermissionPrompt },
      }),
    );
    state.apply(makeEvent({ type: EventType.Waiting, agentId: 'r', invocationId: 'task-1' }));
    const delegating = agentOf(state, 'r');
    expect(delegating.status).toBe(AgentStatus.Waiting);
    expect(delegating.attention).toBeUndefined();
  });

  it('keeps status and attention consistent when a parallel tool finishes during a pending prompt', () => {
    const state = new AgentState();
    start(state, 'r');
    state.apply(
      makeEvent({
        type: EventType.Attention,
        agentId: 'r',
        attention: { kind: AttentionKind.PermissionPrompt },
      }),
    );
    state.apply(
      makeEvent({ type: EventType.Thinking, agentId: 'r', activity: 'Reviewing results' }),
    );

    const stillWaiting = agentOf(state, 'r');
    expect(stillWaiting.status).toBe(AgentStatus.Attention);
    expect(stillWaiting.attention?.kind).toBe(AttentionKind.PermissionPrompt);

    state.apply(
      makeEvent({ type: EventType.Thinking, agentId: 'r', activity: 'Reading your prompt' }),
    );
    const answered = agentOf(state, 'r');
    expect(answered.status).toBe(AgentStatus.Thinking);
    expect(answered.attention).toBeUndefined();
  });

  it('shows attention on the child that needs input, not on its parent', () => {
    const state = new AgentState();
    start(state, 'r');
    start(state, 'c', 'r');
    state.apply(
      makeEvent({
        type: EventType.Attention,
        agentId: 'c',
        parentAgentId: 'r',
        attention: { kind: AttentionKind.ElicitationDialog },
      }),
    );

    expect(agentOf(state, 'c').status).toBe(AgentStatus.Attention);
    expect(agentOf(state, 'r').attention).toBeUndefined();
  });
});

describe('waiting parents and silence', () => {
  const STALE = 60_000;
  const setup = (): { state: AgentState; tick: (ms: number) => void; clock: () => number } => {
    let now = Date.parse(at(0));
    const state = new AgentState({
      staleAfterMs: STALE,
      quietChildAfterMs: 20_000,
      pruneAfterMs: 10_000_000,
      now: () => now,
    });
    return {
      state,
      tick: (ms) => {
        now += ms;
      },
      clock: () => now,
    };
  };
  const ev = (
    type: EventType,
    agentId: string,
    seconds: number,
    extra: Partial<AgentEvent> = {},
  ): AgentEvent => makeEvent({ type, agentId, timestamp: at(seconds), ...extra });
  const delegate = (state: AgentState): void => {
    state.apply(ev(EventType.Started, 'r', 0));
    state.apply(ev(EventType.Waiting, 'r', 1, { invocationId: 'task-1' }));
    state.apply(ev(EventType.Started, 'c', 2, { parentAgentId: 'r' }));
    state.apply(
      ev(EventType.Activity, 'c', 3, { parentAgentId: 'r', activity: 'Running a command' }),
    );
  };

  it('stays Waiting past the stale window while a child keeps reporting', () => {
    const { state, tick } = setup();
    delegate(state);
    tick(50_000);
    state.apply(
      ev(EventType.Activity, 'c', 50, { parentAgentId: 'r', activity: 'Running a command' }),
    );
    tick(30_000); // 80s since parent's own event, 30s since child's
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);
    expect(agentOf(state, 'c').status).toBe(AgentStatus.Working);
    expect(agentOf(state, 'r').lastSignalAt).toBe(at(50));
  });

  it('greys the whole tree when everything is silent, and the parent recovers on a child event', () => {
    const { state, tick } = setup();
    delegate(state);
    tick(120_000);
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);
    expect(agentOf(state, 'c').status).toBe(AgentStatus.Disconnected);

    state.apply(
      ev(EventType.Activity, 'c', 121, { parentAgentId: 'r', activity: 'Running a command' }),
    );
    expect(agentOf(state, 'c').status).toBe(AgentStatus.Working);
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);
    expect(agentOf(state, 'r').currentActivity).toBe('Waiting on 1 sub-agent');
  });

  it('recovers a grey background-waiting parent too', () => {
    const { state, tick } = setup();
    state.apply(ev(EventType.Started, 'r', 0));
    state.apply(ev(EventType.Started, 'c', 1, { parentAgentId: 'r' }));
    state.apply(ev(EventType.Activity, 'c', 2, { parentAgentId: 'r', activity: 'Working' }));
    state.apply(ev(EventType.Idle, 'r', 3));
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);
    tick(120_000);
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);
    state.apply(ev(EventType.Activity, 'c', 130, { parentAgentId: 'r', activity: 'Working' }));
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Waiting);
  });

  it('leaves parents without live children unchanged', () => {
    const { state, tick } = setup();
    state.apply(ev(EventType.Started, 'r', 0));
    state.apply(ev(EventType.Waiting, 'r', 1, { invocationId: 'task-1' }));
    tick(62_000);
    state.sweep();
    expect(agentOf(state, 'r').status).toBe(AgentStatus.Disconnected);
  });

  it('reports counts and quiet time as facts', () => {
    let now = Date.parse(at(0));
    const state = new AgentState({
      staleAfterMs: 3_600_000,
      quietChildAfterMs: 20_000,
      now: () => now,
    });
    const tick = (ms: number): void => {
      now += ms;
    };
    delegate(state);
    state.apply(ev(EventType.Started, 'd', 3, { parentAgentId: 'r' }));
    state.apply(ev(EventType.Activity, 'd', 4, { parentAgentId: 'r', activity: 'Working' }));
    expect(agentOf(state, 'r').currentActivity).toBe('Waiting on 2 sub-agents');

    state.apply(ev(EventType.Completed, 'd', 5, { parentAgentId: 'r' }));
    expect(agentOf(state, 'r').currentActivity).toBe('Waiting on 1 sub-agent');

    tick(5 * 60_000 + 4000);
    state.sweep();
    expect(agentOf(state, 'r').currentActivity).toBe(
      'Waiting on 1 sub-agent · no events from it for 5m',
    );
  });

  it('keeps lastSignalAt monotonic across out-of-order events', () => {
    const { state } = setup();
    delegate(state);
    state.apply(
      ev(EventType.Activity, 'c', 30, { parentAgentId: 'r', activity: 'Running a command' }),
    );
    expect(agentOf(state, 'r').lastSignalAt).toBe(at(30));
    state.apply(ev(EventType.Activity, 'c', 10, { parentAgentId: 'r', activity: 'Late' }));
    state.apply(ev(EventType.Activity, 'r', 5, { activity: 'Late' }));
    expect(agentOf(state, 'r').lastSignalAt).toBe(at(30));
    expect(agentOf(state, 'c').lastSignalAt).toBe(at(30));
  });

  it('does not fold children into lastSignalAt when the parent is not waiting', () => {
    const { state } = setup();
    start(state, 'p');
    state.apply(ev(EventType.Started, 'k', 5, { parentAgentId: 'p' }));
    state.apply(ev(EventType.Activity, 'k', 40, { parentAgentId: 'p', activity: 'Working' }));
    expect(agentOf(state, 'p').lastSignalAt).not.toBe(at(40));
    expect(agentOf(state, 'k').lastSignalAt).toBe(at(40));
  });
});
