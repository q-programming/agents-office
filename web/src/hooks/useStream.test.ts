import { ConnectionState, ServerMessageKind } from '@office/shared';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../store';
import { useStream } from './useStream';

class FakeEventSource {
  static CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED;
  });
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }
}

const frame = (data: string): MessageEvent<string> => ({ data }) as MessageEvent<string>;

describe('useStream', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeEventSource.instances = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    useStore.setState({ agents: {}, connection: ConnectionState.Connecting, paused: false });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens /events and goes live on open', () => {
    renderHook(() => useStream());
    const es = FakeEventSource.instances[0]!;
    expect(es.url).toBe('/events');
    es.onopen?.();
    expect(useStore.getState().connection).toBe(ConnectionState.Live);
  });

  it('feeds parsed messages into the store', () => {
    renderHook(() => useStream());
    const msg = {
      kind: ServerMessageKind.Snapshot,
      seq: 0,
      data: { agents: [], sessions: [], capabilities: { x: true }, serverTime: 't' },
    };
    FakeEventSource.instances[0]!.onmessage?.(frame(JSON.stringify(msg)));
    expect(useStore.getState().capabilities).toEqual({ x: true });
    expect(useStore.getState().connection).toBe(ConnectionState.Live);
  });

  it('ignores malformed frames', () => {
    renderHook(() => useStream());
    expect(() => FakeEventSource.instances[0]!.onmessage?.(frame('{nope'))).not.toThrow();
    expect(useStore.getState().connection).toBe(ConnectionState.Connecting);
  });

  it('marks reconnecting on error without reopening while the browser retries', () => {
    renderHook(() => useStream());
    FakeEventSource.instances[0]!.onerror?.();
    vi.advanceTimersByTime(10_000);
    expect(useStore.getState().connection).toBe(ConnectionState.Reconnecting);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it('reopens after 2s when the source is closed', () => {
    renderHook(() => useStream());
    const es = FakeEventSource.instances[0]!;
    es.readyState = FakeEventSource.CLOSED;
    es.onerror?.();
    vi.advanceTimersByTime(1999);
    expect(FakeEventSource.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it('closes and cancels a pending reopen on unmount', () => {
    const { unmount } = renderHook(() => useStream());
    const es = FakeEventSource.instances[0]!;
    es.readyState = FakeEventSource.CLOSED;
    es.onerror?.();
    unmount();
    vi.advanceTimersByTime(5000);
    expect(es.close).toHaveBeenCalled();
    expect(FakeEventSource.instances).toHaveLength(1);
  });
});
