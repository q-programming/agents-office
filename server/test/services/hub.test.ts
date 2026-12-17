import { EventType, Provider, ServerMessageKind } from '@office/shared';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentState } from '../../src/domain/agent-state.js';
import { Hub } from '../../src/services/hub.js';

interface FakeResponse {
  writes: string[];
  writableLength: number;
  handlers: Record<string, () => void>;
  writeHead: ReturnType<typeof vi.fn>;
  write: (chunk: string) => boolean;
  on: (event: string, handler: () => void) => void;
  end: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

function fakeResponse(): FakeResponse {
  const fake: FakeResponse = {
    writes: [],
    writableLength: 0,
    handlers: {},
    writeHead: vi.fn(),
    write: (chunk) => {
      fake.writes.push(chunk);
      return true;
    },
    on: (event, handler) => {
      fake.handlers[event] = handler;
    },
    end: vi.fn(),
    destroy: vi.fn(),
  };
  return fake;
}

const asResponse = (fake: FakeResponse): ServerResponse => fake as unknown as ServerResponse;

function startAgent(state: AgentState, agentId: string) {
  return state.apply({
    eventId: `e-${agentId}`,
    provider: Provider.Droid,
    sessionId: agentId,
    agentId,
    type: EventType.Started,
    timestamp: new Date().toISOString(),
  });
}

describe('Hub', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends a snapshot on add and tracks client count', () => {
    const hub = new Hub(new AgentState());
    const client = fakeResponse();
    hub.add(asResponse(client));
    expect(hub.clientCount).toBe(1);
    expect(client.writes.some((w) => w.includes(ServerMessageKind.Snapshot))).toBe(true);
    client.handlers.close?.();
    expect(hub.clientCount).toBe(0);
  });

  it('coalesces published changes into one patch', () => {
    const state = new AgentState();
    const hub = new Hub(state);
    const client = fakeResponse();
    hub.add(asResponse(client));
    client.writes.length = 0;
    hub.publish(startAgent(state, 'a'));
    hub.publish(startAgent(state, 'b'));
    expect(client.writes).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(client.writes).toHaveLength(1);
    const patch = JSON.parse(client.writes[0]?.replace(/^data: /, '') ?? '{}') as {
      kind: string;
      upsert: unknown[];
    };
    expect(patch.kind).toBe(ServerMessageKind.Patch);
    expect(patch.upsert).toHaveLength(2);
  });

  it('publishes removals and ignores empty changes', () => {
    const hub = new Hub(new AgentState());
    const client = fakeResponse();
    hub.add(asResponse(client));
    client.writes.length = 0;
    hub.publish({ upsert: new Set(), removed: new Set() });
    vi.advanceTimersByTime(200);
    expect(client.writes).toEqual([]);
    hub.publish({ upsert: new Set(), removed: new Set(['gone']) });
    vi.advanceTimersByTime(200);
    expect(client.writes[0]).toContain('"removed":["gone"]');
  });

  it('sends heartbeats and drops clients that fall behind', () => {
    const state = new AgentState();
    const hub = new Hub(state);
    const healthy = fakeResponse();
    const stuck = fakeResponse();
    hub.add(asResponse(healthy));
    hub.add(asResponse(stuck));
    stuck.writableLength = 10 * 1024 * 1024;
    hub.heartbeat();
    expect(healthy.writes.at(-1)).toBe(': ping\n\n');
    expect(stuck.destroy).toHaveBeenCalled();
    expect(hub.clientCount).toBe(1);

    healthy.writableLength = 10 * 1024 * 1024;
    hub.publish(startAgent(state, 'x'));
    vi.advanceTimersByTime(200);
    expect(healthy.destroy).toHaveBeenCalled();
    expect(hub.clientCount).toBe(0);
  });

  it('close ends all clients', () => {
    const hub = new Hub(new AgentState());
    const client = fakeResponse();
    hub.add(asResponse(client));
    hub.close();
    expect(client.end).toHaveBeenCalled();
    expect(hub.clientCount).toBe(0);
  });
});
