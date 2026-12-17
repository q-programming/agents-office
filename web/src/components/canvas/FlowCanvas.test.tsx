import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../../store';
import { makeAgent } from '../testAgent';
import { FlowCanvas } from './FlowCanvas';

const fitView = vi.fn();

interface MockProps {
  nodes: { id: string; data: { selected: boolean } }[];
  edges: unknown[];
  onPaneClick: () => void;
  children?: ReactNode;
}

vi.mock('@xyflow/react', () => ({
  ReactFlow: ({ nodes, edges, onPaneClick, children }: MockProps) => (
    <div className="react-flow" data-testid="flow" data-edges={edges.length}>
      <button type="button" data-testid="pane" onClick={onPaneClick} />
      {nodes.map((n) => (
        <div key={n.id} data-testid={`node-${n.id}`} data-selected={String(n.data.selected)} />
      ))}
      {children}
    </div>
  ),
  Background: () => null,
  Controls: () => <div data-testid="controls" />,
  MiniMap: () => <div data-testid="minimap" />,
  BackgroundVariant: { Dots: 'dots' },
  useReactFlow: () => ({ fitView }),
}));

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  disconnected = false;
  constructor(readonly callback: () => void) {
    FakeResizeObserver.instances.push(this);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
}

const reset = (): void => {
  useStore.setState({
    agents: {},
    selectedId: undefined,
    dismissed: {},
    sessionFilter: undefined,
    hideCompleted: false,
  });
};

describe('FlowCanvas', () => {
  beforeEach(() => {
    fitView.mockReset();
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    reset();
  });

  it('renders no nodes for an empty office', () => {
    render(<FlowCanvas />);
    expect(screen.getByTestId('flow').getAttribute('data-edges')).toBe('0');
    expect(screen.queryByTestId(/^node-/)).toBeNull();
    expect(screen.getByTestId('minimap')).toBeTruthy();
    expect(screen.getByTestId('controls')).toBeTruthy();
  });

  it('renders a node per agent, an edge per child and marks the selection', () => {
    const root = makeAgent({ id: 'r', children: ['c'] });
    const child = makeAgent({ id: 'c', parentId: 'r', isRoot: false });
    useStore.setState({ agents: { r: root, c: child }, selectedId: 'c' });
    render(<FlowCanvas />);
    expect(screen.getByTestId('node-r').getAttribute('data-selected')).toBe('false');
    expect(screen.getByTestId('node-c').getAttribute('data-selected')).toBe('true');
    expect(screen.getByTestId('flow').getAttribute('data-edges')).not.toBe('0');
  });

  it('omits dismissed agents', () => {
    useStore.setState({
      agents: { r: makeAgent({ id: 'r' }), s: makeAgent({ id: 's' }) },
      dismissed: { s: true },
    });
    render(<FlowCanvas />);
    expect(screen.queryByTestId('node-s')).toBeNull();
    expect(screen.getByTestId('node-r')).toBeTruthy();
  });

  it('fits the view on mount and clears the selection on pane click', async () => {
    useStore.setState({ agents: { r: makeAgent({ id: 'r' }) }, selectedId: 'r' });
    render(<FlowCanvas />);
    await waitFor(() => expect(fitView).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('pane'));
    expect(useStore.getState().selectedId).toBeUndefined();
  });

  it('refits (debounced) on resize and disconnects on unmount', () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<FlowCanvas />);
      vi.advanceTimersByTime(50);
      fitView.mockReset();
      FakeResizeObserver.instances[0]?.callback();
      expect(fitView).not.toHaveBeenCalled();
      vi.advanceTimersByTime(200);
      expect(fitView).toHaveBeenCalledTimes(1);
      unmount();
      expect(FakeResizeObserver.instances[0]?.disconnected).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
