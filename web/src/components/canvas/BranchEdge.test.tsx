import { render, screen } from '@testing-library/react';
import type { EdgeProps } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import { branchPath } from '../../lib/edges';
import { BranchEdge, edgeTypes } from './BranchEdge';
import { nodeTypes } from './nodeTypes';
import { OFFICE_NODE_TYPE } from './nodeData';
import { OfficeNode } from './OfficeNode';

vi.mock('@xyflow/react', () => ({
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom' },
  BaseEdge: ({ path, id }: { path: string; id: string }) => (
    <svg>
      <path data-testid="base-edge" id={id} d={path} />
    </svg>
  ),
}));

const base = { id: 'e1', sourceX: 10, sourceY: 0, targetX: 50, targetY: 100 };

function renderEdge(data?: unknown): void {
  render(<BranchEdge {...({ ...base, data } as unknown as EdgeProps)} />);
}

describe('BranchEdge', () => {
  it('draws the branch path with live target xs from data', () => {
    renderEdge({ liveTargetXs: [50] });
    expect(screen.getByTestId('base-edge').getAttribute('d')).toBe(
      branchPath(10, 0, 50, 100, [50]),
    );
  });

  it('tolerates missing data', () => {
    renderEdge(undefined);
    expect(screen.getByTestId('base-edge').getAttribute('d')).toBe(branchPath(10, 0, 50, 100, []));
  });

  it('registers renderers', () => {
    expect(edgeTypes.branch).toBe(BranchEdge);
    expect(nodeTypes[OFFICE_NODE_TYPE]).toBe(OfficeNode);
  });
});
