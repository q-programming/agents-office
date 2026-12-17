import { isLive } from '@office/shared';
import { Info } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { useStore } from '../store';
import { groupSessions } from '../lib/providerGroups';
import { ProviderGroup } from './sidebar/ProviderGroup';

export const Sidebar = (): ReactElement => {
  const sessions = useStore((state) => state.sessions);
  const agents = useStore((state) => state.agents);
  const providerFilter = useStore((state) => state.providerFilter);
  const dismissed = useStore((state) => state.dismissed);
  const groups = useMemo(
    () => groupSessions(sessions, agents, dismissed, providerFilter),
    [sessions, agents, dismissed, providerFilter],
  );
  const liveAgents = Object.values(agents).filter((agent) => isLive(agent.status)).length;

  return (
    <aside
      className="flex w-64 shrink-0 flex-col border-r border-ink-700 bg-ink-900/60"
      aria-label="Sessions"
    >
      <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Sessions</h2>
        <span className="text-[10px] text-slate-500">{liveAgents} live agents</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {groups.length === 0 ? (
          <p className="px-1 text-[11px] leading-snug text-slate-500">
            No sessions yet. Click <strong>Connect a CLI</strong> to install the hooks, then start a
            CLI session.
          </p>
        ) : (
          groups.map((group) => (
            <ProviderGroup key={group.provider} provider={group.provider} rows={group.rows} />
          ))
        )}
      </div>
      <div className="flex items-start gap-1.5 border-t border-ink-700 px-3 py-2 text-[10px] leading-snug text-slate-500">
        <Info size={12} className="mt-px shrink-0" />
        Click a session to focus its tree. A broken-link icon means the CLI did not say who started
        that agent.
      </div>
    </aside>
  );
};
