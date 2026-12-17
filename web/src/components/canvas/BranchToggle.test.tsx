import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../../store';
import { makeAgent } from '../testAgent';
import { BranchToggle } from './BranchToggle';

const toggleCollapse = vi.fn();

describe('BranchToggle', () => {
  beforeEach(() => {
    toggleCollapse.mockReset();
    useStore.setState({ toggleCollapse });
  });

  it('renders nothing for a leaf', () => {
    const { container } = render(<BranchToggle agent={makeAgent()} hiddenDescendants={0} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows collapse control with child count when expanded', () => {
    render(<BranchToggle agent={makeAgent({ children: ['x', 'y'] })} hiddenDescendants={0} />);
    const button = screen.getByRole('button', { name: 'Collapse children' });
    expect(button.textContent).toBe('2');
  });

  it('shows expand control with hidden count when collapsed', () => {
    render(<BranchToggle agent={makeAgent({ children: ['x'] })} hiddenDescendants={4} />);
    expect(screen.getByRole('button', { name: 'Expand children' }).textContent).toBe('+4');
  });

  it('toggles the agent and does not bubble the click', () => {
    const parent = vi.fn();
    render(
      <div onClick={parent}>
        <BranchToggle agent={makeAgent({ children: ['x'] })} hiddenDescendants={0} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(toggleCollapse).toHaveBeenCalledWith('copilot:a1');
    expect(parent).not.toHaveBeenCalled();
  });
});
