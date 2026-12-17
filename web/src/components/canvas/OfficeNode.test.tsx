import { AgentStatus } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import type { NodeProps } from '@xyflow/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../../store';
import { makeAgent } from '../testAgent';
import type { AgentFlowNode } from './nodeData';
import { OfficeNode } from './OfficeNode';

vi.mock('@xyflow/react', () => ({
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom' },
  BaseEdge: ({ path }: { path: string }) => <path data-testid="base-edge" d={path} />,
}));

const select = vi.fn();

function renderNode(
  agent = makeAgent(),
  extra: Partial<AgentFlowNode['data']> = {},
): ReturnType<typeof render> {
  const data = {
    agent,
    hiddenDescendants: 0,
    depth: 0,
    accent: '#123456',
    selected: false,
    ...extra,
  };
  return render(<OfficeNode {...({ data } as unknown as NodeProps<AgentFlowNode>)} />);
}

describe('OfficeNode', () => {
  beforeEach(() => {
    select.mockReset();
    useStore.setState({ agents: {}, select });
  });

  it('exposes an accessible button with name, status and task', () => {
    renderNode(makeAgent({ status: AgentStatus.Working }));
    const node = screen.getByRole('button', { name: /^Agent One: .*Fix bug/ });
    expect(node.getAttribute('tabindex')).toBe('0');
  });

  it('selects on click, Enter and Space but not other keys', () => {
    renderNode();
    const node = screen.getByRole('button', { name: /Agent One/ });
    fireEvent.click(node);
    fireEvent.keyDown(node, { key: 'Enter' });
    fireEvent.keyDown(node, { key: ' ' });
    expect(select).toHaveBeenCalledTimes(3);
    fireEvent.keyDown(node, { key: 'a' });
    expect(select).toHaveBeenCalledTimes(3);
    expect(select).toHaveBeenCalledWith('copilot:a1');
  });

  it('shows current activity, falling back to the status label', () => {
    const { unmount } = renderNode(makeAgent({ currentActivity: 'Running tests' }));
    expect(screen.getByText('Running tests')).toBeTruthy();
    unmount();
    renderNode(makeAgent({ currentActivity: '', status: AgentStatus.Thinking }));
    expect(screen.getAllByText(/thinking/i).length).toBeGreaterThan(0);
  });

  it('prefers the session title for roots and labels sub-agent depth', () => {
    const { unmount } = renderNode(makeAgent({ title: 'My Session' }));
    expect(screen.getByText('My Session')).toBeTruthy();
    unmount();
    renderNode(makeAgent({ isRoot: false }), { depth: 2 });
    expect(screen.getByText('Sub-agent L2')).toBeTruthy();
  });

  it('flags attention and unlinked agents', () => {
    const { container } = renderNode(makeAgent({ status: AgentStatus.Attention, unlinked: true }));
    expect(container.querySelector('svg[aria-label="Needs attention"]')).toBeTruthy();
    expect(container.querySelector('svg[aria-label="Parent unknown"]')).toBeTruthy();
  });

  it('shows neither marker for a normal agent', () => {
    const { container } = renderNode();
    expect(container.querySelector('svg[aria-label="Needs attention"]')).toBeNull();
    expect(container.querySelector('svg[aria-label="Parent unknown"]')).toBeNull();
    expect(screen.queryByTestId('dismiss-agent')).toBeNull();
  });

  it('shows a silence hint for a live agent that has gone quiet', () => {
    renderNode(makeAgent({ lastSignalAt: new Date(Date.now() - 10 * 60_000).toISOString() }));
    expect(screen.getByTestId('silence-hint')).toBeTruthy();
  });

  it('omits the silence hint for finished agents', () => {
    renderNode(
      makeAgent({
        status: AgentStatus.Completed,
        lastSignalAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      }),
    );
    expect(screen.queryByTestId('silence-hint')).toBeNull();
  });

  it('renders the branch toggle only when the agent has children', () => {
    const { unmount } = renderNode(makeAgent({ children: ['c'] }), { hiddenDescendants: 3 });
    expect(screen.getByRole('button', { name: 'Expand children' })).toBeTruthy();
    unmount();
    renderNode();
    expect(screen.queryByRole('button', { name: /children/ })).toBeNull();
  });
});
