import { ProviderFilter } from '@office/shared';
import { ChevronsDownUp, ChevronsUpDown, EyeOff, Maximize, Pause, Play } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { rootsOf } from '../lib/officeLayout';
import { compareProviders, presentProviders } from '../lib/providerGroups';
import { useStore } from '../store';
import { providerStyle } from '../theme';
import { ToolButton } from './toolbar/ToolButton';

export const Toolbar = (): ReactElement => {
  const paused = useStore((state) => state.paused);
  const setPaused = useStore((state) => state.setPaused);
  const buffered = useStore((state) => state.bufferedWhilePaused.length);
  const hideCompleted = useStore((state) => state.hideCompleted);
  const setHideCompleted = useStore((state) => state.setHideCompleted);
  const providerFilter = useStore((state) => state.providerFilter);
  const sessions = useStore((state) => state.sessions);
  const agents = useStore((state) => state.agents);
  const dismissed = useStore((state) => state.dismissed);
  const providerOptions = useMemo(() => {
    const present = presentProviders(sessions, agents, dismissed);
    if (providerFilter !== ProviderFilter.All && !present.includes(providerFilter))
      present.push(providerFilter);
    return present.sort(compareProviders);
  }, [sessions, agents, dismissed, providerFilter]);
  const setProviderFilter = useStore((state) => state.setProviderFilter);
  const sessionFilter = useStore((state) => state.sessionFilter);
  const setSessionFilter = useStore((state) => state.setSessionFilter);
  const expandAll = useStore((state) => state.expandAll);
  const collapseAll = useStore((state) => state.collapseAll);
  const requestFit = useStore((state) => state.requestFit);

  const branchIds = Object.values(agents)
    .filter((agent) => agent.children.length > 0)
    .map((agent) => agent.id);
  const roots = rootsOf(agents);

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-900/70 px-3 py-2">
      <ToolButton
        label={paused ? `Resume${buffered ? ` (${buffered})` : ''}` : 'Pause updates'}
        active={paused}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </ToolButton>
      <ToolButton label="Fit to screen" onClick={requestFit}>
        <Maximize size={14} />
      </ToolButton>
      <ToolButton label="Expand all" onClick={expandAll}>
        <ChevronsUpDown size={14} />
      </ToolButton>
      <ToolButton label="Collapse all" onClick={() => collapseAll(branchIds)}>
        <ChevronsDownUp size={14} />
      </ToolButton>
      <ToolButton
        label="Hide completed"
        active={hideCompleted}
        onClick={() => setHideCompleted(!hideCompleted)}
      >
        <EyeOff size={14} />
      </ToolButton>
      <label className="flex items-center gap-1.5 text-xs text-slate-400">
        Provider
        <select
          value={providerFilter}
          onChange={(event) => setProviderFilter(event.target.value as ProviderFilter)}
          className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1.5 text-xs text-slate-200"
        >
          <option value={ProviderFilter.All}>All</option>
          {providerOptions.map((provider) => (
            <option key={provider} value={provider}>
              {providerStyle(provider).name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1.5 text-xs text-slate-400">
        Session
        <select
          value={sessionFilter ?? ''}
          onChange={(event) => setSessionFilter(event.target.value || undefined)}
          className="max-w-44 rounded-md border border-ink-700 bg-ink-900 px-2 py-1.5 text-xs text-slate-200"
        >
          <option value="">All sessions</option>
          {roots.map((root) => (
            <option key={root.id} value={root.id}>
              {root.provider} · {root.cwd?.split('/').pop() || root.rawId.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};
