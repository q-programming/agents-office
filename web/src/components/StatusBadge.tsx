import { AgentStatus, type Agent } from '@office/shared';
import type { ReactElement } from 'react';
import { STATUS_STYLE } from '../theme';

/** Colored status pill, or a dashed "Not yet seen" pill for placeholder agents. */
export const StatusBadge = ({ agent }: { agent: Agent }): ReactElement => {
  if (agent.placeholder) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Not yet seen
      </span>
    );
  }
  const style = STATUS_STYLE[agent.status];
  const pulse = agent.status === AgentStatus.Attention ? 'animate-pulseRing' : '';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${pulse}`}
      style={{
        color: style.color,
        background: style.background,
        border: `1px solid ${style.ring}55`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: style.color }} />
      {style.label}
    </span>
  );
};
