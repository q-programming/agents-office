import { AgentStatus, AttentionKind, EventType, Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { normalize } from '../../src/adapters/normalize.js';
import { AgentState } from '../../src/domain/agent-state.js';
import { loadFixture, mustGet, replay, toEvents } from '../helpers.js';

// Fixtures are synthetic, built from the CLI docs: payload shapes are UNVERIFIED against live CLIs.

describe('Gemini adapter (unverified payload shape)', () => {
  const hooks = loadFixture('gemini1');
  const events = toEvents(Provider.Gemini, hooks);

  it('maps each hook to one event with provider:sessionId identity and no parent', () => {
    expect(events.map((event) => event.type)).toEqual([
      EventType.Started,
      EventType.Thinking,
      EventType.Activity,
      EventType.Thinking,
      EventType.Attention,
      EventType.Idle,
      EventType.Completed,
    ]);
    for (const event of events) {
      expect(event.provider).toBe(Provider.Gemini);
      expect(event.agentId).toBe('g-1');
      expect(event.parentAgentId).toBeUndefined();
      expect(event.linkUnknown).toBeUndefined();
    }
    expect(events[4]?.attention?.kind).toBe(AttentionKind.PermissionPrompt);
    expect(events[6]?.sessionEnded).toBe(true);
  });

  it('never stores prompts, replies or tool output', () => {
    expect(JSON.stringify(events)).not.toMatch(/SECRET/);
  });

  it('ids are deterministic and unique per hook', () => {
    expect(toEvents(Provider.Gemini, hooks).map((e) => e.eventId)).toEqual(
      events.map((e) => e.eventId),
    );
    expect(new Set(events.map((e) => e.eventId)).size).toBe(events.length);
  });

  it('replays to one completed root agent', () => {
    const agents = [...replay(events).agents.values()];
    expect(agents).toHaveLength(1);
    expect(mustGet(agents[0], 'agent').isRoot).toBe(true);
    expect(mustGet(agents[0], 'agent').status).toBe(AgentStatus.Completed);
  });

  it('ignores invalid payloads, unknown hooks and other notification types', () => {
    const raw = { provider: Provider.Gemini, event: 'X', receivedAt: 1 };
    expect(normalize({ ...raw, payload: 'nope' })).toEqual([]);
    expect(normalize({ ...raw, payload: { hook_event_name: 'BeforeAgent' } })).toEqual([]);
    expect(
      normalize({ ...raw, payload: { session_id: 's', hook_event_name: 'BeforeModel' } }),
    ).toEqual([]);
    expect(
      normalize({
        ...raw,
        payload: { session_id: 's', hook_event_name: 'Notification', notification_type: 'Other' },
      }),
    ).toEqual([]);
  });
});

describe('Codex adapter (unverified payload shape)', () => {
  const hooks = loadFixture('codex1');
  const events = toEvents(Provider.Codex, hooks);

  it('maps agent-turn-complete to an idle root keyed by thread-id, one id per turn', () => {
    expect(events).toHaveLength(2);
    expect(
      events.every(
        (event) =>
          event.type === EventType.Idle &&
          event.agentId === 'th-1' &&
          !event.parentAgentId &&
          !event.linkUnknown,
      ),
    ).toBe(true);
    expect(events[0]?.eventId).not.toBe(events[1]?.eventId);
    expect(toEvents(Provider.Codex, hooks)[0]?.eventId).toBe(events[0]?.eventId);
    expect(replay(events).agents.size).toBe(1);
  });

  it('never stores input messages or the assistant message', () => {
    expect(JSON.stringify(events)).not.toMatch(/SECRET/);
  });

  it('ignores other event types and payloads without a thread id', () => {
    const raw = { provider: Provider.Codex, event: 'x', receivedAt: 1 };
    expect(normalize({ ...raw, payload: { type: 'other', 'thread-id': 't' } })).toEqual([]);
    expect(normalize({ ...raw, payload: { type: 'agent-turn-complete' } })).toEqual([]);
    expect(normalize({ ...raw, payload: [] })).toEqual([]);
  });
});

describe('Antigravity adapter (payloads captured from a live agy)', () => {
  const hooks = loadFixture('agy1');
  const events = toEvents(Provider.Agy, hooks);

  it('maps a turn to started, thinking, tool activity and idle on one root agent', () => {
    expect(events.map((event) => event.type)).toEqual([
      EventType.Started,
      EventType.Thinking,
      EventType.Activity,
      EventType.Thinking,
      EventType.Thinking,
      EventType.Activity,
      EventType.Thinking,
      EventType.Thinking,
      EventType.Idle,
    ]);
    for (const event of events) {
      expect(event.provider).toBe(Provider.Agy);
      expect(event.agentId).toBe('agy-1');
      expect(event.parentAgentId).toBeUndefined();
    }
    expect(events[2]?.activity).toBe('Running echo');
    expect(events[5]?.activity).toBe('Reading cap.mjs');
  });

  it('never stores prompts or tool results', () => {
    expect(JSON.stringify(events)).not.toMatch(/SECRET/);
  });

  it('links a conversation with a different root as a child of that root', () => {
    const child = normalize({
      provider: Provider.Agy,
      event: 'PreInvocation',
      receivedAt: 1,
      payload: {
        conversationId: 'c-2',
        rootConversationId: 'agy-1',
        hookEventName: 'PreInvocation',
      },
    });
    expect(child[0]?.sessionId).toBe('agy-1');
    expect(child[0]?.agentId).toBe('c-2');
    expect(child[0]?.parentAgentId).toBe('agy-1');
  });

  it('shows a permission prompt from the collector watcher and clears it when the tool finishes', () => {
    const state = new AgentState();
    replay(events.slice(0, 3), state);
    const prompt = normalize({
      provider: Provider.Agy,
      event: 'PermissionPrompt',
      receivedAt: Date.parse(mustGet(events[2], 'tool event').timestamp) + 500,
      payload: {
        conversationId: 'agy-1',
        hookEventName: 'PermissionPrompt',
        toolCall: { id: mustGet(events[2]?.invocationId, 'tool call id'), name: 'run_command' },
      },
    });
    replay(prompt, state);
    const agent = mustGet(state.agents.get('agy:agy-1'), 'agy agent');
    expect(agent.status).toBe(AgentStatus.Attention);
    expect(agent.attention?.kind).toBe(AttentionKind.PermissionPrompt);
    replay(events.slice(3, 4), state);
    expect(agent.status).toBe(AgentStatus.Thinking);
    expect(agent.attention).toBeUndefined();
  });

  it('ignores invalid payloads and unknown hooks', () => {
    const raw = { provider: Provider.Agy, event: 'X', receivedAt: 1 };
    expect(normalize({ ...raw, payload: 'nope' })).toEqual([]);
    expect(normalize({ ...raw, payload: { hookEventName: 'Stop' } })).toEqual([]);
    expect(
      normalize({ ...raw, payload: { conversationId: 'a', hookEventName: 'PostInvocation' } }),
    ).toEqual([]);
  });
});

describe('pipeline dispatch', () => {
  it('returns [] for an unknown provider instead of falling through to Copilot', () => {
    const payload = { sessionId: 's', hook_event_name: 'SessionStart', session_id: 's' };
    expect(
      normalize({ provider: 'bogus' as Provider, event: 'sessionStart', receivedAt: 1, payload }),
    ).toEqual([]);
  });
});
