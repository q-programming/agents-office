import { AgentStatus, EventType, Provider, type Agent, type AgentEvent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { recordRecent } from '../../src/domain/recent-events.js';

const agent = { recent: [], status: AgentStatus.Idle } as unknown as Agent;

function event(activity: string, timestamp: string, detail?: string): AgentEvent {
  return {
    eventId: timestamp,
    provider: Provider.Droid,
    agentId: 'a',
    sessionId: 's',
    type: EventType.Activity,
    timestamp,
    activity,
    activityDetail: detail,
  };
}

describe('recordRecent', () => {
  it('collapses identical consecutive entries and keeps the latest time', () => {
    const a = { recent: [] } as unknown as Agent;
    recordRecent(a, event('Editing', '1'));
    recordRecent(a, event('Editing', '2'));
    recordRecent(a, event('Editing', '3', 'other'));
    expect(a.recent.map((r) => [r.at, r.detail])).toEqual([
      ['2', undefined],
      ['3', 'other'],
    ]);
  });

  it('caps history at 25 entries', () => {
    const a = { ...agent, recent: [] } as unknown as Agent;
    for (let i = 0; i < 40; i++) {
      recordRecent(a, event(`step ${i}`, String(i)));
    }
    expect(a.recent).toHaveLength(25);
    expect(a.recent[0]?.text).toBe('step 15');
  });
});
