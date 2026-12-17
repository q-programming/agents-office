import { AgentStatus } from '@office/shared';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { AttentionAnnouncer } from './AttentionAnnouncer';
import { makeAgent } from './testAgent';

const setAgents = (...agents: ReturnType<typeof makeAgent>[]): void => {
  act(() => {
    useStore.setState({ agents: Object.fromEntries(agents.map((a) => [a.id, a])) });
  });
};

describe('AttentionAnnouncer', () => {
  beforeEach(() => {
    useStore.setState({ agents: {} });
  });

  it('is a polite, atomic live region and empty by default', () => {
    render(<AttentionAnnouncer />);
    const region = screen.getByRole('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toBe('');
  });

  it('announces an agent that starts needing attention', () => {
    render(<AttentionAnnouncer />);
    setAgents(makeAgent({ status: AgentStatus.Attention, name: 'Ada' }));
    expect(screen.getByRole('status').textContent).toBe('Ada needs attention');
  });

  it('pluralises and does not re-announce unchanged agents', () => {
    render(<AttentionAnnouncer />);
    const a = makeAgent({ id: 'a', name: 'Ada', status: AgentStatus.Attention });
    setAgents(a);
    setAgents(a, makeAgent({ id: 'b', name: 'Bob', status: AgentStatus.Attention }));
    expect(screen.getByRole('status').textContent).toBe('Bob needs attention');
  });

  it('clears once nothing needs attention', () => {
    render(<AttentionAnnouncer />);
    setAgents(makeAgent({ status: AgentStatus.Attention }));
    setAgents(makeAgent({ status: AgentStatus.Working }));
    expect(screen.getByRole('status').textContent).toBe('');
  });
});
