import { AgentStatus, ProviderFilter } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { Sidebar } from './Sidebar';
import { makeAgent, makeSession } from './fixtures';

function seed(): void {
  const r = makeAgent('proj', { children: ['k1'] });
  const k = makeAgent('k1', { parentId: 'proj', isRoot: false });
  useStore.setState({
    agents: { proj: r, k1: k },
    sessions: [makeSession(r)],
    dismissed: {},
    sessionFilter: undefined,
    selectedId: undefined,
    providerFilter: ProviderFilter.All,
  });
}

describe('Sidebar', () => {
  beforeEach(() => {
    useStore.setState({
      agents: {},
      sessions: [],
      dismissed: {},
      sessionFilter: undefined,
      selectedId: undefined,
      providerFilter: ProviderFilter.All,
    });
  });

  it('shows the empty hint with no sessions', () => {
    render(<Sidebar />);
    expect(screen.getByText(/No sessions yet/)).toBeTruthy();
    expect(screen.getByText('0 live agents')).toBeTruthy();
  });

  it('renders a grouped session with live count and child count', () => {
    seed();
    render(<Sidebar />);
    expect(screen.getByRole('region', { name: 'Factory Droid' })).toBeTruthy();
    expect(screen.getByText('1 live')).toBeTruthy();
    expect(screen.getByText('2 live agents')).toBeTruthy();
    expect(screen.getByText(/1 child ·/)).toBeTruthy();
  });

  it('click focuses the session and a second click clears the filter', () => {
    seed();
    render(<Sidebar />);
    const row = screen.getByRole('button', { pressed: false, name: /proj/ });
    fireEvent.click(row);
    expect(useStore.getState().sessionFilter).toBe('proj');
    expect(useStore.getState().selectedId).toBe('proj');
    fireEvent.click(screen.getByRole('button', { pressed: true, name: /proj/ }));
    expect(useStore.getState().sessionFilter).toBeUndefined();
  });

  it('clear button dismisses the session', () => {
    seed();
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear session proj' }));
    expect(useStore.getState().dismissed).toEqual({ proj: true });
  });

  it('flags placeholder and unlinked roots', () => {
    const p = makeAgent('p', { placeholder: true, status: AgentStatus.Idle });
    const u = makeAgent('u', { unlinked: true });
    useStore.setState({ agents: { p, u }, sessions: [makeSession(p), makeSession(u)] });
    render(<Sidebar />);
    expect(screen.getByText('NOT SEEN')).toBeTruthy();
    expect(screen.getByText('UNLINKED')).toBeTruthy();
  });
});
