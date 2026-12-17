import type { Edge } from '@xyflow/react';

export const EDGE_WIDTH = 2.5;
export const FINISHED_EDGE_COLOR = '#475569';
export const LIVE_EDGE_COLOR = '#38bdf8';
export const FINISHED_EDGE_Z = 0;
export const LIVE_EDGE_Z = 10;
export const BRANCH_EDGE_TYPE = 'branch';
const CORNER_RADIUS = 5;

export interface LayoutEdgeLike {
  id: string;
  source: string;
  target: string;
  live: boolean;
}

/** Data carried by finished edges that share a trunk with live siblings. */
export interface BranchEdgeData extends Record<string, unknown> {
  /** Centre X (flow coordinates) of live sibling targets. */
  liveTargetXs: number[];
}

/**
 * Path for a finished edge that omits every segment already covered by a live (dashed) sibling,
 * so no grey shows through the dashes. Mirrors smoothstep geometry: down to mid Y, across, down.
 * Only the part of the horizontal run beyond the farthest live sibling on the same side, plus the
 * final vertical drop, is drawn.
 */
export function branchPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  liveTargetXs: readonly number[],
): string {
  const midY = (sy + ty) / 2;
  const dx = tx - sx;
  if (dx === 0) {
    return `M ${tx} ${midY} V ${ty}`;
  }
  const dir = Math.sign(dx);
  const sharedReach = liveTargetXs.reduce(
    (max, x) => ((x - sx) * dir > 0 ? Math.max(max, Math.abs(x - sx)) : max),
    0,
  );
  if (sharedReach >= Math.abs(dx)) {
    return `M ${tx} ${midY} V ${ty}`;
  }
  const startX = sx + dir * sharedReach;
  const r = Math.min(CORNER_RADIUS, Math.abs(dx) - sharedReach, Math.abs(ty - sy) / 2);
  return `M ${startX} ${midY} H ${tx - dir * r} Q ${tx} ${midY} ${tx} ${midY + r} V ${ty}`;
}

/**
 * Builds React Flow edges. Sibling smoothstep edges share a trunk, so live (dashed) edges get a
 * higher zIndex and are emitted last, and finished siblings of a live edge use the `branch` type,
 * which draws only their own (non-shared) segments.
 * @param centerX centre X of a node by id (flow coordinates)
 */
export function buildEdges(
  layoutEdges: readonly LayoutEdgeLike[],
  centerX: (id: string) => number | undefined = () => undefined,
): Edge[] {
  const liveBySource = new Map<string, number[]>();
  for (const e of layoutEdges) {
    const x = centerX(e.target);
    if (e.live && x !== undefined) {
      liveBySource.set(e.source, [...(liveBySource.get(e.source) ?? []), x]);
    }
  }
  const edges = layoutEdges.map<Edge>((edge) => {
    const liveTargetXs = edge.live ? undefined : liveBySource.get(edge.source);
    const branch = liveTargetXs !== undefined;
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: branch ? BRANCH_EDGE_TYPE : 'smoothstep',
      className: edge.live ? 'edge-live' : undefined,
      zIndex: edge.live ? LIVE_EDGE_Z : FINISHED_EDGE_Z,
      data: branch ? ({ liveTargetXs } satisfies BranchEdgeData) : undefined,
      style: { stroke: edge.live ? LIVE_EDGE_COLOR : FINISHED_EDGE_COLOR, strokeWidth: EDGE_WIDTH },
    };
  });
  return [
    ...edges.filter((e) => e.zIndex === FINISHED_EDGE_Z),
    ...edges.filter((e) => e.zIndex === LIVE_EDGE_Z),
  ];
}
