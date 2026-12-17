import { AgentStatus, Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { PROVIDER_ORDER, STATUS_STYLE, agentAccent, providerStyle, treeAccent } from './index';

describe('providerStyle', () => {
  it('returns known provider styles', () => {
    expect(providerStyle(Provider.Droid).name).toBe('Factory Droid');
  });
  it('falls back for unknown providers', () => {
    expect(providerStyle('mystery')).toEqual({
      name: 'mystery',
      short: 'mystery',
      color: '#64748b',
    });
  });
  it('orders every provider once', () => {
    expect(new Set(PROVIDER_ORDER).size).toBe(PROVIDER_ORDER.length);
  });
});

describe('STATUS_STYLE', () => {
  it('has a label for every status', () => {
    for (const status of Object.values(AgentStatus)) {
      expect(STATUS_STYLE[status].label).toBeTruthy();
    }
  });
});

describe('agentAccent', () => {
  it('is deterministic and a valid hsl string', () => {
    expect(agentAccent('abc')).toBe(agentAccent('abc'));
    expect(agentAccent('abc')).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
  });
  it('differs for similar ids and handles empty string', () => {
    expect(agentAccent('agent-1')).not.toBe(agentAccent('agent-2'));
    expect(agentAccent('')).toMatch(/^hsl\(/);
  });
  it('never lands in the skipped olive band', () => {
    for (let i = 0; i < 300; i++) {
      const hue = Number(/hsl\((\d+)/.exec(agentAccent(`id-${i}`))![1]);
      expect(hue < 45 || hue >= 110 || hue === 360).toBe(true);
    }
  });
});

describe('treeAccent', () => {
  it('shares the root accent across the tree', () => {
    const agents = { r: { id: 'r' }, c: { id: 'c', parentId: 'r' }, g: { id: 'g', parentId: 'c' } };
    expect(treeAccent(agents, 'g')).toBe(agentAccent('r'));
  });
  it('terminates on cycles and unknown ids', () => {
    const agents = { a: { id: 'a', parentId: 'b' }, b: { id: 'b', parentId: 'a' } };
    expect(treeAccent(agents, 'a')).toMatch(/^hsl/);
    expect(treeAccent({}, 'zzz')).toBe(agentAccent('zzz'));
  });
});
