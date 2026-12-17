import { AgentStatus } from '@office/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATUS_STYLE } from '../theme';
import { StatusBadge } from './StatusBadge';
import { makeAgent } from './testAgent';

describe('StatusBadge', () => {
  it.each(Object.values(AgentStatus))('shows the label for %s', (status) => {
    render(<StatusBadge agent={makeAgent({ status })} />);
    expect(screen.getByText(STATUS_STYLE[status].label)).toBeTruthy();
  });

  it('shows "Not yet seen" for placeholders regardless of status', () => {
    render(<StatusBadge agent={makeAgent({ placeholder: true, status: AgentStatus.Failed })} />);
    expect(screen.getByText('Not yet seen')).toBeTruthy();
    expect(screen.queryByText(STATUS_STYLE[AgentStatus.Failed].label)).toBeNull();
  });

  it('pulses only for attention', () => {
    const { container, rerender } = render(
      <StatusBadge agent={makeAgent({ status: AgentStatus.Attention })} />,
    );
    expect(container.firstElementChild?.className).toContain('animate-pulseRing');
    rerender(<StatusBadge agent={makeAgent({ status: AgentStatus.Idle })} />);
    expect(container.firstElementChild?.className).not.toContain('animate-pulseRing');
  });
});
