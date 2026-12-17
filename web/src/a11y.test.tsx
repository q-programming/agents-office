import { AgentStatus, ProviderFilter } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmptyState } from './components/EmptyState';
import { AttentionAnnouncer } from './components/AttentionAnnouncer';
import { OfficeNode } from './components/canvas/OfficeNode';
import { DetailPanel } from './layout/DetailPanel';
import { makeAgent, makeSession } from './layout/fixtures';
import { Header } from './layout/Header';
import { Sidebar } from './layout/Sidebar';
import { Toolbar } from './layout/Toolbar';
import { useStore } from './store';

vi.mock('@xyflow/react', () => ({
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom' },
}));

async function violations(container: HTMLElement): Promise<string[]> {
  const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

describe('accessibility (axe)', () => {
  beforeEach(() => {
    const root = makeAgent('proj', { children: ['k1'], status: AgentStatus.Attention });
    const kid = makeAgent('k1', { parentId: 'proj', isRoot: false });
    useStore.setState({
      agents: { proj: root, k1: kid },
      sessions: [makeSession(root)],
      dismissed: {},
      sessionFilter: undefined,
      selectedId: 'proj',
      providerFilter: ProviderFilter.All,
    });
  });

  it('Header, Toolbar, Sidebar and live region have no violations', async () => {
    const { container } = render(
      <>
        <AttentionAnnouncer />
        <Header />
        <Toolbar />
        <Sidebar />
      </>,
    );
    expect(await violations(container)).toEqual([]);
  });

  it('DetailPanel has no violations', async () => {
    const { container } = render(<DetailPanel />);
    expect(await violations(container)).toEqual([]);
  });

  it('EmptyState has no violations', async () => {
    const { container } = render(<EmptyState />);
    expect(await violations(container)).toEqual([]);
  });
});

describe('keyboard operability of agent selection', () => {
  const nodeProps = (id: string) =>
    ({
      data: {
        agent: makeAgent(id, { name: `Agent ${id}` }),
        hiddenDescendants: 0,
        depth: 0,
        accent: '#38bdf8',
        selected: false,
      },
    }) as unknown as Parameters<typeof OfficeNode>[0];

  beforeEach(() => useStore.setState({ selectedId: undefined }));

  it.each(['Enter', ' '])('selects the agent with the %j key', (key) => {
    render(<OfficeNode {...nodeProps('a')} />);
    const node = screen.getByRole('button', { name: /Agent a/ });
    expect(node.tabIndex).toBe(0);
    fireEvent.keyDown(node, { key });
    expect(useStore.getState().selectedId).toBe('a');
  });

  it('ignores other keys', () => {
    render(<OfficeNode {...nodeProps('a')} />);
    fireEvent.keyDown(screen.getByRole('button', { name: /Agent a/ }), { key: 'x' });
    expect(useStore.getState().selectedId).toBeUndefined();
  });
});
