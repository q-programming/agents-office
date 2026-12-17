import { AgentStatus, AttentionKind, EventType } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { DetailPanel } from './DetailPanel';
import { makeAgent } from './fixtures';

describe('DetailPanel', () => {
  beforeEach(() => {
    useStore.setState({ agents: {}, selectedId: undefined, dismissed: {} });
  });

  it('renders nothing when nothing or an unknown agent is selected', () => {
    const { container, rerender } = render(<DetailPanel />);
    expect(container.firstChild).toBeNull();
    useStore.setState({ selectedId: 'ghost' });
    rerender(<DetailPanel />);
    expect(container.firstChild).toBeNull();
  });

  it('shows details, no-children and no-parent states, and closes', () => {
    useStore.setState({ agents: { a: makeAgent('a') }, selectedId: 'a' });
    render(<DetailPanel />);
    expect(screen.getByRole('complementary', { name: 'Agent details' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'task a' })).toBeTruthy();
    expect(screen.getByText('doing a')).toBeTruthy();
    expect(screen.getByText('None (top-level session agent)')).toBeTruthy();
    expect(screen.getByText('Children (0)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(useStore.getState().selectedId).toBeUndefined();
  });

  it('prefers title and shows fallback activity text', () => {
    useStore.setState({
      agents: { a: makeAgent('a', { title: 'Nice title', currentActivity: '' }) },
      selectedId: 'a',
    });
    render(<DetailPanel />);
    expect(screen.getByRole('heading', { name: 'Nice title' })).toBeTruthy();
    expect(screen.getByText('No activity reported')).toBeTruthy();
  });

  it('navigates to parent and child via links', () => {
    const p = makeAgent('p', { children: ['c'] });
    const c = makeAgent('c', { parentId: 'p', isRoot: false });
    useStore.setState({ agents: { p, c }, selectedId: 'c' });
    render(<DetailPanel />);
    fireEvent.click(screen.getByRole('button', { name: /task p/ }));
    expect(useStore.getState().selectedId).toBe('p');
    fireEvent.click(screen.getByRole('button', { name: /task c/ }));
    expect(useStore.getState().selectedId).toBe('c');
  });

  it('explains placeholder and unlinked agents', () => {
    useStore.setState({ agents: { a: makeAgent('a', { placeholder: true }) }, selectedId: 'a' });
    const { unmount } = render(<DetailPanel />);
    expect(screen.getByText(/no events from it have arrived/)).toBeTruthy();
    unmount();
    useStore.setState({ agents: { a: makeAgent('a', { unlinked: true }) } });
    render(<DetailPanel />);
    expect(screen.getByText(/did not report a parent/)).toBeTruthy();
  });

  it('shows the attention alert', () => {
    useStore.setState({
      agents: {
        a: makeAgent('a', {
          status: AgentStatus.Attention,
          attention: {
            kind: AttentionKind.AskUser,
            message: 'Pick one',
            since: '2026-01-01T00:00:00Z',
          } as never,
        }),
      },
      selectedId: 'a',
    });
    render(<DetailPanel />);
    expect(screen.getByText('The agent asked you a question')).toBeTruthy();
    expect(screen.getByText('Pick one')).toBeTruthy();
  });

  it('shows ended time and disconnected note', () => {
    useStore.setState({
      agents: {
        a: makeAgent('a', { status: AgentStatus.Disconnected, endedAt: '2026-01-01T01:00:00Z' }),
      },
      selectedId: 'a',
    });
    render(<DetailPanel />);
    expect(screen.getByText('Ended')).toBeTruthy();
  });

  it('expands recent events that carry detail, newest first', () => {
    useStore.setState({
      agents: {
        a: makeAgent('a', {
          recent: [
            { at: '2026-01-01T00:00:00Z', type: EventType.Activity, text: 'older' },
            {
              at: '2026-01-01T00:01:00Z',
              type: EventType.Activity,
              text: 'newer',
              detail: 'ls -la',
            },
          ],
        }),
      },
      selectedId: 'a',
    });
    render(<DetailPanel />);
    const items = screen.getByRole('list', { name: 'Recent events' }).querySelectorAll('li');
    expect(items[0]!.textContent).toContain('newer');
    expect(screen.queryByLabelText('Event detail')).toBeNull();
    const toggle = screen.getByRole('button', { name: /newer/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('Event detail').textContent).toBe('ls -la');
    fireEvent.click(toggle);
    expect(screen.queryByLabelText('Event detail')).toBeNull();
  });
});
