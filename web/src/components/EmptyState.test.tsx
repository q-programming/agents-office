import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('explains the office is empty and how to install hooks', () => {
    render(<EmptyState />);
    expect(screen.getByTestId('empty-state')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The office is empty' })).toBeTruthy();
    expect(screen.getByText(/To install the hooks, click/)).toBeTruthy();
  });

  it('does not intercept pointer events on the canvas', () => {
    render(<EmptyState />);
    expect(screen.getByTestId('empty-state').className).toContain('pointer-events-none');
  });

  it('offers a Connect a CLI button when a handler is given', () => {
    const onConnect = vi.fn();
    render(<EmptyState onConnect={onConnect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect a CLI' }));
    expect(onConnect).toHaveBeenCalled();
  });
});
