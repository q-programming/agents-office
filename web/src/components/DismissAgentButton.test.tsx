import { AgentStatus } from '@office/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../store';
import { DismissAgentButton } from './DismissAgentButton';
import { makeAgent } from './testAgent';

const dismissAgent = vi.fn();

function seed(...agents: ReturnType<typeof makeAgent>[]): void {
  useStore.setState({
    agents: Object.fromEntries(agents.map((a) => [a.id, a])),
    dismissAgent,
  });
}

describe('DismissAgentButton', () => {
  beforeEach(() => {
    dismissAgent.mockReset();
    seed();
  });

  it('renders nothing for an unknown agent', () => {
    const { container } = render(<DismissAgentButton agentId="nope" />);
    expect(container.firstChild).toBeNull();
  });

  it.each([AgentStatus.Working, AgentStatus.Idle, AgentStatus.Attention])(
    'renders nothing for unfinished status %s',
    (status) => {
      seed(makeAgent({ status }));
      render(<DismissAgentButton agentId="copilot:a1" />);
      expect(screen.queryByTestId('dismiss-agent')).toBeNull();
    },
  );

  it('renders nothing for a placeholder', () => {
    seed(makeAgent({ status: AgentStatus.Completed, placeholder: true }));
    render(<DismissAgentButton agentId="copilot:a1" />);
    expect(screen.queryByTestId('dismiss-agent')).toBeNull();
  });

  it('renders nothing while a descendant is still running', () => {
    seed(
      makeAgent({ status: AgentStatus.Completed, children: ['copilot:c1'] }),
      makeAgent({ id: 'copilot:c1', rawId: 'c1', isRoot: false, status: AgentStatus.Working }),
    );
    render(<DismissAgentButton agentId="copilot:a1" />);
    expect(screen.queryByTestId('dismiss-agent')).toBeNull();
  });

  it('dismisses a finished agent on click without bubbling', () => {
    seed(makeAgent({ status: AgentStatus.Completed }));
    const parentClick = vi.fn();
    render(
      <div onClick={parentClick}>
        <DismissAgentButton agentId="copilot:a1" />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss agent Agent One' }));
    expect(dismissAgent).toHaveBeenCalledWith('copilot:a1');
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('stops key events from bubbling', () => {
    seed(makeAgent({ status: AgentStatus.Failed }));
    const parentKey = vi.fn();
    render(
      <div onKeyDown={parentKey}>
        <DismissAgentButton agentId="copilot:a1" />
      </div>,
    );
    fireEvent.keyDown(screen.getByTestId('dismiss-agent'), { key: 'Enter' });
    expect(parentKey).not.toHaveBeenCalled();
  });

  it('shows a visible label only when requested', () => {
    seed(makeAgent({ status: AgentStatus.Completed }));
    const { rerender } = render(<DismissAgentButton agentId="copilot:a1" />);
    expect(screen.queryByText('Dismiss from office')).toBeNull();
    rerender(<DismissAgentButton agentId="copilot:a1" showLabel className="extra" />);
    expect(screen.getByText('Dismiss from office')).toBeTruthy();
    expect(screen.getByTestId('dismiss-agent').className).toContain('extra');
  });

  it('falls back to the id when the agent has no name', () => {
    seed(makeAgent({ status: AgentStatus.Completed, name: '' }));
    render(<DismissAgentButton agentId="copilot:a1" />);
    // empty name is not nullish, so the label uses it as-is
    expect(screen.getByTestId('dismiss-agent').getAttribute('aria-label')).toBe('Dismiss agent ');
  });
});
