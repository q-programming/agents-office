import { OFFICE_NODE_TYPE } from './nodeData';
import { OfficeNode } from './OfficeNode';

/** React Flow node renderer registry. */
export const nodeTypes = { [OFFICE_NODE_TYPE]: OfficeNode };
