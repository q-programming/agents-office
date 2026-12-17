import { AgentStatus, Provider } from '@office/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATUS_STYLE } from '../../theme';
import { Robot } from './Robot';

describe('Robot', () => {
  it.each(Object.values(AgentStatus))('renders an accessible svg for %s', (status) => {
    render(<Robot status={status} provider={Provider.Copilot} />);
    expect(screen.getByRole('img', { name: STATUS_STYLE[status].label })).toBeTruthy();
  });

  it('scales height with size', () => {
    render(<Robot status={AgentStatus.Idle} provider={Provider.Droid} size={240} />);
    const svg = screen.getByRole('img');
    expect(svg.getAttribute('width')).toBe('240');
    expect(svg.getAttribute('height')).toBe(String((240 * 112) / 120));
  });
});
