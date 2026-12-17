import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Edge,
} from '@xyflow/react';
import { useEffect, useMemo, type ReactElement } from 'react';
import { edgeTypes } from './BranchEdge';
import { buildEdges } from '../../lib/edges';
import {
  computeLayout,
  NODE_WIDTH,
  OFFICE_NODE_HEIGHT,
  type Filters,
} from '../../lib/officeLayout';
import { OFFICE_NODE_TYPE, type AgentFlowNode } from './nodeData';
import { nodeTypes } from './nodeTypes';
import { useStore } from '../../store';
import { treeAccent } from '../../theme';

const FIT_PADDING = 0.18;
const FIT_DURATION_MS = 350;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 1.6;

const useFilters = (): Filters => {
  const hideCompleted = useStore((state) => state.hideCompleted);
  const provider = useStore((state) => state.providerFilter);
  const collapsed = useStore((state) => state.collapsed);
  const sessionFilter = useStore((state) => state.sessionFilter);
  const dismissed = useStore((state) => state.dismissed);
  return useMemo(
    () => ({ hideCompleted, provider, collapsed, dismissed, rootId: sessionFilter }),
    [hideCompleted, provider, collapsed, dismissed, sessionFilter],
  );
};

const RESIZE_DEBOUNCE_MS = 150;

/** Keeps the whole office in view when the canvas is resized (window change, detail panel opening on small screens). */
const useRefitOnResize = (
  fitView: (options: { padding: number; duration: number; maxZoom: number }) => unknown,
): void => {
  useEffect(() => {
    const pane = document.querySelector('.react-flow');
    if (!pane) {
      return undefined;
    }
    let timer: number | undefined;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void fitView({ padding: FIT_PADDING, duration: FIT_DURATION_MS, maxZoom: 1 });
      }, RESIZE_DEBOUNCE_MS);
    });
    observer.observe(pane);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [fitView]);
};

export const FlowCanvas = (): ReactElement => {
  const agents = useStore((state) => state.agents);
  const selectedId = useStore((state) => state.selectedId);
  const fitRequest = useStore((state) => state.fitRequest);
  const select = useStore((state) => state.select);
  const filters = useFilters();
  const { fitView } = useReactFlow();

  const layout = useMemo(() => computeLayout(agents, filters), [agents, filters]);

  const nodes = useMemo<AgentFlowNode[]>(
    () =>
      layout.nodes.flatMap((placed) => {
        const agent = agents[placed.id];
        if (!agent) {
          return [];
        }
        return [
          {
            id: placed.id,
            type: OFFICE_NODE_TYPE,
            position: { x: placed.x, y: placed.y },
            draggable: false,
            width: NODE_WIDTH,
            height: OFFICE_NODE_HEIGHT,
            data: {
              agent,
              hiddenDescendants: placed.hiddenDescendants,
              depth: placed.depth,
              accent: treeAccent(agents, placed.id),
              selected: placed.id === selectedId,
            },
          },
        ];
      }),
    [layout.nodes, agents, selectedId],
  );

  const edges = useMemo<Edge[]>(
    () =>
      buildEdges(layout.edges, (id) => {
        const n = layout.nodes.find((node) => node.id === id);
        return n ? n.x + NODE_WIDTH / 2 : undefined;
      }),
    [layout.edges, layout.nodes],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: FIT_PADDING, duration: FIT_DURATION_MS, maxZoom: 1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [fitRequest, fitView, layout.nodes.length]);

  useRefitOnResize(fitView);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      selectNodesOnDrag={false}
      onPaneClick={() => select(undefined)}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="#243049" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        pannable
        zoomable
        position="bottom-right"
        nodeColor={(node) => (node.data as AgentFlowNode['data']).accent}
        maskColor="rgba(11,16,32,.7)"
      />
    </ReactFlow>
  );
};
