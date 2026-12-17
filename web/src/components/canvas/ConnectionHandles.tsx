import { Handle, Position } from '@xyflow/react';
import type { ReactElement } from 'react';

export const ConnectionHandles = (): ReactElement => {
  return (
    <>
      <Handle
        type="target"
        position={Position.Top}
        className="!h-1.5 !w-1.5 !border-0 !bg-slate-500"
        isConnectable={false}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-1.5 !w-1.5 !border-0 !bg-slate-500"
        isConnectable={false}
      />
    </>
  );
};
