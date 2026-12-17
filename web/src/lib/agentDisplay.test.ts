import { AgentStatus, type Agent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { childTitle, restingOpacity, seedOf } from './agentDisplay';

const agent = (overrides: Partial<Agent>): Agent =>
  ({ name: 'Agent', task: 'Fix bug', status: AgentStatus.Working, ...overrides }) as Agent;

describe('childTitle', () => {
  it('uses the task for generic names', () => {
    expect(childTitle(agent({ name: 'Subagent', task: 'Write tests' }))).toBe('Write tests');
  });
  it('keeps the name when the task is uninformative', () => {
    expect(childTitle(agent({ name: 'Subagent', task: 'Delegated task' }))).toBe('Subagent');
  });
  it('keeps specific names', () => {
    expect(childTitle(agent({ name: 'reviewer', task: 'Write tests' }))).toBe('reviewer');
  });
});

describe('restingOpacity', () => {
  it('dims placeholders and disconnected agents', () => {
    expect(restingOpacity(agent({ placeholder: true }))).toBe(0.6);
    expect(restingOpacity(agent({ status: AgentStatus.Disconnected }))).toBe(0.7);
  });
  it('is opaque otherwise', () => {
    expect(restingOpacity(agent({}))).toBe(1);
  });
});

describe('seedOf', () => {
  it('is deterministic and non-negative', () => {
    expect(seedOf('abc')).toBe(seedOf('abc'));
    expect(seedOf('some-long-agent-id-0123456789')).toBeGreaterThanOrEqual(0);
  });
  it('is zero for an empty id', () => {
    expect(seedOf('')).toBe(0);
  });
});
