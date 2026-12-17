import { Provider, type Agent, type SessionInfo } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { groupSessions, presentProviders } from './providerGroups';
import { providerStyle } from '../theme';

const session = (id: string, provider: string): SessionInfo =>
  ({ rootAgentId: id, provider }) as unknown as SessionInfo;
const agent = (id: string): Agent => ({ id }) as unknown as Agent;

const sessions = [
  session('z1', 'zeta'),
  session('d1', Provider.Droid),
  session('c1', Provider.Copilot),
  session('a1', 'alpha'),
];
const agents = { z1: agent('z1'), d1: agent('d1'), c1: agent('c1'), a1: agent('a1') };

describe('groupSessions', () => {
  it('orders Copilot, Droid, then unknown alphabetically', () => {
    expect(groupSessions(sessions, agents, {}).map((g) => g.provider)).toEqual([
      Provider.Copilot,
      Provider.Droid,
      'alpha',
      'zeta',
    ]);
  });
  it('omits dismissed and rootless sessions', () => {
    const groups = groupSessions(sessions, { c1: agents.c1, d1: agents.d1 }, { d1: true });
    expect(groups.map((g) => g.provider)).toEqual([Provider.Copilot]);
  });
  it('respects the provider filter', () => {
    expect(groupSessions(sessions, agents, {}, 'droid').map((g) => g.provider)).toEqual([
      Provider.Droid,
    ]);
  });
  it('returns nothing when there are no sessions', () => {
    expect(groupSessions([], {}, {})).toEqual([]);
  });
  it('presentProviders lists only visible providers', () => {
    expect(presentProviders(sessions, agents, { c1: true })).toEqual([
      Provider.Droid,
      'alpha',
      'zeta',
    ]);
  });
});

describe('providerStyle', () => {
  it('falls back neutrally for unknown providers', () => {
    expect(providerStyle('foo')).toEqual({ name: 'foo', short: 'foo', color: '#64748b' });
    expect(providerStyle(Provider.Droid).short).toBe('Droid');
  });
});
