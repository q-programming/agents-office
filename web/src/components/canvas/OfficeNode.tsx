import type { NodeProps } from '@xyflow/react';
import { AgentStatus, isLive } from '@office/shared';
import { Bell } from 'lucide-react';
import { motion } from 'motion/react';
import { memo, type KeyboardEvent, type ReactElement } from 'react';
import { useNow } from '../../hooks/useNow';
import { childTitle, restingOpacity, seedOf } from '../../lib/agentDisplay';
import { folderName } from '../../lib/format';
import { NODE_WIDTH, OFFICE_NODE_HEIGHT } from '../../lib/officeLayout';
import { silenceLabel } from '../../lib/silence';
import { useStore } from '../../store';
import { providerStyle, SILENCE_COLOR, STATUS_STYLE } from '../../theme';
import { DismissAgentButton } from '../DismissAgentButton';
import { Robot } from '../robot/Robot';
import { BranchToggle } from './BranchToggle';
import { ConnectionHandles } from './ConnectionHandles';
import type { AgentFlowNode } from './nodeData';
import { UnlinkedMarker } from './UnlinkedMarker';

// Calm wall with a plain floor strip behind the desk. Deliberately no pattern, so the robot is the only detail.
const ROOM_BACKGROUND =
  'linear-gradient(180deg, #1a2540 0%, #1a2540 62%, #243252 62%, #243252 100%)';
const ROOT_ROBOT_SIZE = 104;
const CHILD_ROBOT_SIZE = 94;

function activateOnKey(select: () => void): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select();
    }
  };
}

/** A small room with the robot at its desk. Child rooms nest below their parent. */
export const OfficeNode = memo(({ data }: NodeProps<AgentFlowNode>): ReactElement => {
  const { agent, hiddenDescendants, selected, depth, accent } = data;
  const style = STATUS_STYLE[agent.status];
  const provider = providerStyle(agent.provider);
  const select = useStore((state) => state.select);
  const now = useNow();
  const silence = isLive(agent.status) ? silenceLabel(agent.lastSignalAt, now) : undefined;
  const needsAttention = agent.status === AgentStatus.Attention;
  const title = agent.isRoot
    ? (agent.title ?? `${provider.short} · ${folderName(agent.cwd) || 'session'}`)
    : childTitle(agent);
  const borderColor = selected ? '#ffffff' : needsAttention ? '#fb923c' : `${style.ring}88`;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.82, y: -14 }}
      animate={{ opacity: restingOpacity(agent), scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      onClick={() => select(agent.id)}
      onKeyDown={activateOnKey(() => select(agent.id))}
      role="button"
      tabIndex={0}
      aria-label={`${agent.name}: ${style.label}. ${agent.task}${silence ? `. ${silence}` : ''}`}
      className={`relative cursor-pointer overflow-visible rounded-2xl border-2 shadow-xl outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${needsAttention ? 'animate-pulseRing' : ''}`}
      style={{
        width: NODE_WIDTH,
        height: OFFICE_NODE_HEIGHT,
        borderColor,
        borderStyle: agent.placeholder ? 'dashed' : 'solid',
        background: ROOM_BACKGROUND,
      }}
    >
      <ConnectionHandles />
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between rounded-t-[13px] px-2 py-1 text-[10px] font-bold text-white"
        style={{ background: accent }}
      >
        <span className="truncate">{title}</span>
        <span className="ml-2 flex shrink-0 items-center gap-1">
          <span className="opacity-80">
            {depth === 0 ? provider.short : `Sub-agent${depth > 1 ? ` L${depth}` : ''}`}
          </span>
          <DismissAgentButton agentId={agent.id} />
        </span>
      </div>
      <div className="absolute left-1/2 top-4 -translate-x-1/2">
        <Robot
          status={agent.status}
          provider={agent.provider}
          accent={accent}
          size={depth === 0 ? ROOT_ROBOT_SIZE : CHILD_ROBOT_SIZE}
          seed={seedOf(agent.id)}
        />
      </div>
      <div
        className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-ink-900/90 px-2 py-1"
        style={{ boxShadow: `inset 0 0 0 1px ${style.ring}40` }}
      >
        <div className="flex items-center justify-between gap-1">
          <div
            className="min-w-0 flex-1 truncate text-[11px] text-slate-300"
            title={agent.currentActivity}
          >
            {agent.currentActivity || style.label}
          </div>
          {agent.unlinked && <UnlinkedMarker />}
          {needsAttention && (
            <Bell size={12} className="shrink-0 text-orange-400" aria-label="Needs attention" />
          )}
        </div>
        {silence && (
          <div
            className="truncate text-[10px] font-medium"
            style={{ color: SILENCE_COLOR }}
            data-testid="silence-hint"
          >
            {silence}
          </div>
        )}
      </div>
      <BranchToggle agent={agent} hiddenDescendants={hiddenDescendants} />
    </motion.div>
  );
});
OfficeNode.displayName = 'OfficeNode';
