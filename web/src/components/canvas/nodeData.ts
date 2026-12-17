import type { Node } from '@xyflow/react';
import type { Agent } from '@office/shared';

export interface AgentNodeData extends Record<string, unknown> {
  agent: Agent;
  hiddenDescendants: number;
  depth: number;
  /** Shared by every agent in one process tree. */
  accent: string;
  selected: boolean;
}

export const OFFICE_NODE_TYPE = 'office';

export type AgentFlowNode = Node<AgentNodeData, typeof OFFICE_NODE_TYPE>;
