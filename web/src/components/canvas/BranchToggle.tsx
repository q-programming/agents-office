import type { Agent } from '@office/shared';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ReactElement } from 'react';
import { useStore } from '../../store';

/** Expand/collapse control under a node that has children. */
export const BranchToggle = ({
  agent,
  hiddenDescendants,
}: {
  agent: Agent;
  hiddenDescendants: number;
}): ReactElement | null => {
  const toggleCollapse = useStore((state) => state.toggleCollapse);
  if (agent.children.length === 0) {
    return null;
  }
  const isCollapsed = hiddenDescendants > 0;
  const Icon = isCollapsed ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      title={isCollapsed ? 'Expand children' : 'Collapse children'}
      aria-label={isCollapsed ? 'Expand children' : 'Collapse children'}
      onClick={(event) => {
        event.stopPropagation();
        toggleCollapse(agent.id);
      }}
      className="nodrag nopan absolute -bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-ink-700"
    >
      <Icon size={11} />
      {isCollapsed ? `+${hiddenDescendants}` : agent.children.length}
    </button>
  );
};
