import { AgentStatus, Provider, type Agent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { DelegationTracker } from '../../src/domain/delegations.js';
import { SignalTracker } from '../../src/domain/signals.js';

describe('DelegationTracker', () => {
  it('counts identical concurrent opens and ends them one by one', () => {
    const tracker = new DelegationTracker();
    tracker.begin('droid:a', 'call');
    tracker.begin('droid:a', 'call');
    expect(tracker.count('droid:a')).toBe(2);
    tracker.end(Provider.Droid, 'a', 'call');
    expect(tracker.hasOpen('droid:a')).toBe(true);
    tracker.end(Provider.Droid, 'a', 'call');
    expect(tracker.hasOpen('droid:a')).toBe(false);
  });

  it('ignores unknown ends and clears', () => {
    const tracker = new DelegationTracker();
    tracker.end(Provider.Droid, 'zzz', 'x');
    tracker.begin('droid:a', 'one');
    tracker.end(Provider.Droid, 'a', 'other');
    expect(tracker.count('droid:a')).toBe(1);
    tracker.end(Provider.Droid, 'a', undefined);
    expect(tracker.count('droid:a')).toBe(1);
    tracker.clear('droid:a');
    expect(tracker.count('droid:a')).toBe(0);
  });
});

function agent(id: string, status: AgentStatus, children: string[] = [], parentId?: string): Agent {
  return {
    id,
    rawId: id,
    sessionId: id,
    provider: Provider.Droid,
    children,
    parentId,
    status,
    startedAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    recent: [],
  } as unknown as Agent;
}

describe('SignalTracker', () => {
  it('never moves backwards and ignores bad timestamps', () => {
    const a = agent('a', AgentStatus.Working);
    const agents = new Map([['a', a]]);
    const tracker = new SignalTracker(agents);
    tracker.note(a, '2026-01-01T00:00:10.000Z');
    tracker.note(a, '2026-01-01T00:00:05.000Z');
    tracker.note(a, 'garbage');
    expect(a.lastSignalAt).toBe('2026-01-01T00:00:10.000Z');
    expect(tracker.refresh(a)).toBe(false);
  });

  it('a waiting parent takes the newest signal of live children', () => {
    const parent = agent('p', AgentStatus.Waiting, ['c']);
    const child = agent('c', AgentStatus.Working, [], 'p');
    const agents = new Map([
      ['p', parent],
      ['c', child],
    ]);
    const tracker = new SignalTracker(agents);
    tracker.note(parent, '2026-01-01T00:00:01.000Z');
    tracker.note(child, '2026-01-01T00:00:09.000Z');
    expect(parent.lastSignalAt).toBe('2026-01-01T00:00:01.000Z');
    tracker.refresh(parent);
    expect(parent.lastSignalAt).toBe('2026-01-01T00:00:09.000Z');
    expect(tracker.treeSignalMs(parent)).toBe(Date.parse('2026-01-01T00:00:09.000Z'));
  });
});
