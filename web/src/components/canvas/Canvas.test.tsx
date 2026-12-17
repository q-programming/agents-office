import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Canvas } from './Canvas';

vi.mock('@xyflow/react/dist/style.css', () => ({}));
vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="provider">{children}</div>
  ),
}));
vi.mock('./FlowCanvas', () => ({ FlowCanvas: () => <div data-testid="flow-canvas" /> }));

describe('Canvas', () => {
  it('wraps FlowCanvas in a ReactFlowProvider', () => {
    render(<Canvas />);
    expect(screen.getByTestId('provider').contains(screen.getByTestId('flow-canvas'))).toBe(true);
  });
});
