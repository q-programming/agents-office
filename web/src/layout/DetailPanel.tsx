import { AgentStatus, Provider, isLive } from '@office/shared';
import { Clock, FolderOpen, GitBranch, X } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import type { ReactElement } from 'react';
import { DismissAgentButton } from '../components/DismissAgentButton';
import { StatusBadge } from '../components/StatusBadge';
import { useStore } from '../store';
import { providerStyle, SILENCE_COLOR } from '../theme';
import { folderName, formatTime, shortId, timeAgo } from '../lib/format';
import { disconnectedNote, silenceLabel } from '../lib/silence';
import { AgentLink } from './detail/AgentLink';
import { AttentionPanel } from './detail/AttentionPanel';
import { Field } from './detail/Field';
import { RecentEvents } from './detail/RecentEvents';
import { Relationship } from './detail/Relationship';

export const DetailPanel = (): ReactElement | null => {
  const selectedId = useStore((state) => state.selectedId);
  const agent = useStore((state) =>
    state.selectedId ? state.agents[state.selectedId] : undefined,
  );
  const select = useStore((state) => state.select);
  const now = useNow();
  if (!selectedId || !agent) {
    return null;
  }
  const silence = isLive(agent.status) ? silenceLabel(agent.lastSignalAt, now) : undefined;
  const provider = providerStyle(agent.provider);

  return (
    <aside
      className="absolute inset-y-0 right-0 z-20 flex w-80 max-w-full flex-col border-l border-ink-700 bg-ink-900 shadow-2xl lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
      aria-label="Agent details"
    >
      <div className="flex items-start justify-between gap-2 border-b border-ink-700 px-3 py-2.5">
        <div className="min-w-0">
          <div
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: provider.color }}
          >
            {provider.name}
          </div>
          <h2 className="break-words text-sm font-bold text-slate-100">
            {agent.title ?? agent.task}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close details"
          onClick={() => select(undefined)}
          className="rounded p-1 text-slate-400 hover:bg-ink-800 hover:text-slate-200"
        >
          <X size={16} />
        </button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <StatusBadge agent={agent} />
        <AttentionPanel agent={agent} />
        <DismissAgentButton
          agentId={agent.id}
          showLabel
          className="inline-flex items-center gap-1 border border-ink-600 !p-1.5 text-xs text-slate-200 hover:!bg-ink-800"
        />
        <dl className="space-y-2.5">
          <Field label="Current activity">{agent.currentActivity || 'No activity reported'}</Field>
          <Field label="Parent">
            <Relationship agent={agent} />
          </Field>
          <Field label={`Children (${agent.children.length})`}>
            {agent.children.length === 0 ? (
              <span className="text-slate-500">None</span>
            ) : (
              agent.children.map((childId) => <AgentLink key={childId} agentId={childId} />)
            )}
          </Field>
          {silence && (
            <Field label="Activity">
              <span
                style={{ color: SILENCE_COLOR }}
                data-testid="detail-silence"
                aria-label={silence}
              >
                {silence}
              </span>
            </Field>
          )}
          <Field label="Started">
            <span className="inline-flex items-center gap-1">
              <Clock size={12} /> {formatTime(agent.startedAt)} ({timeAgo(agent.startedAt)})
            </span>
          </Field>
          {agent.endedAt && <Field label="Ended">{formatTime(agent.endedAt)}</Field>}
          <Field label="Working folder">
            <span className="inline-flex items-center gap-1">
              <FolderOpen size={12} />{' '}
              <span title={agent.cwd}>{folderName(agent.cwd) || 'unknown'}</span>
            </span>
            {agent.cwd && (
              <span className="mt-0.5 block break-all font-mono text-[10px] text-slate-500">
                {agent.cwd}
              </span>
            )}
          </Field>
          <Field label="Identifiers">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
              <GitBranch size={12} /> session {shortId(agent.sessionId)} · agent{' '}
              {shortId(agent.rawId)}
            </span>
          </Field>
        </dl>
        <section>
          <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Recent events
          </h3>
          <RecentEvents agent={agent} />
        </section>
        {agent.status === AgentStatus.Disconnected && (
          <p className="rounded-md border border-ink-600 bg-ink-800 p-2 text-[11px] text-slate-400">
            {disconnectedNote(
              agent.lastSignalAt,
              now,
              agent.provider === Provider.Copilot,
              agent.currentActivity,
            )}
          </p>
        )}
      </div>
    </aside>
  );
};
