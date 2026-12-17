import { AgentStatus, AttentionKind } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../store';
import { Header } from './Header';
import { makeAgent, makeSession } from './fixtures';

describe('Header', () => {
  beforeEach(() => {
    useStore.setState({ agents: {}, sessions: [], selectedId: undefined });
  });

  it('shows zero stats and no attention tray when empty', () => {
    render(<Header />);
    expect(screen.getByTestId('stat-active-sessions').textContent).toBe('0');
    expect(screen.getByTestId('stat-needs-attention').textContent).toBe('0');
    expect(screen.queryByTestId('attention-tray')).toBeNull();
  });

  it('counts sessions and agents, ignoring ended sessions', () => {
    const a = makeAgent('a');
    const b = makeAgent('b');
    useStore.setState({
      agents: { a, b: makeAgent('b', { status: AgentStatus.Thinking }) },
      sessions: [makeSession(a), makeSession(b, { ended: true })],
    });
    render(<Header />);
    expect(screen.getByTestId('stat-active-sessions').textContent).toBe('1');
    expect(screen.getByTestId('stat-active-agents').textContent).toBe('2');
  });

  it('lists attention agents and selects one on click', () => {
    const a = makeAgent('a', {
      status: AgentStatus.Attention,
      currentActivity: 'Approve rm',
      attention: { kind: AttentionKind.PermissionPrompt, since: '2026-01-01T00:00:00Z' } as never,
    });
    useStore.setState({ agents: { a } });
    render(<Header />);
    expect(screen.getByTestId('stat-needs-attention').textContent).toBe('1');
    expect(screen.getByTestId('attention-tray')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Approve rm/ }));
    expect(useStore.getState().selectedId).toBe('a');
  });

  it('shows a Connect a CLI button only when a handler is given', () => {
    const onConnect = vi.fn();
    const { rerender } = render(<Header />);
    expect(screen.queryByRole('button', { name: 'Connect a CLI' })).toBeNull();
    rerender(<Header onConnect={onConnect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect a CLI' }));
    expect(onConnect).toHaveBeenCalled();
  });
});
