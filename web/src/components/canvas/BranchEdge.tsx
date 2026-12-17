import { BaseEdge, type EdgeProps } from '@xyflow/react';
import type { ReactElement } from 'react';
import { branchPath, type BranchEdgeData } from '../../lib/edges';

/** Finished edge that skips the trunk shared with live siblings (so dashes aren't backed by grey). */
export const BranchEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  data,
}: EdgeProps): ReactElement => {
  const xs = (data as BranchEdgeData | undefined)?.liveTargetXs ?? [];
  return (
    <BaseEdge id={id} path={branchPath(sourceX, sourceY, targetX, targetY, xs)} style={style} />
  );
};

export const edgeTypes = { branch: BranchEdge };
