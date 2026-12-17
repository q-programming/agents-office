import type { Agent } from '@office/shared';
import { Bell } from 'lucide-react';
import type { ReactElement } from 'react';
import { folderName, shortId, timeAgo } from '../../lib/format';
import { useStore } from '../../store';
import { providerStyle } from '../../theme';

export const AttentionItem = ({ agent }: { agent: Agent }): ReactElement => {
  const select = useStore((state) => state.select);
  const provider = providerStyle(agent.provider);
  const where = folderName(agent.cwd) || 'unknown folder';
  return (
    <button
      type="button"
      onClick={() => select(agent.id)}
      className="flex w-full items-start gap-2 rounded-md border border-orange-500/40 bg-orange-500/10 px-2.5 py-1.5 text-left hover:bg-orange-500/20"
    >
      <Bell size={14} className="mt-0.5 shrink-0 text-orange-400" />
      <span className="min-w-0 text-xs">
        <span className="block truncate font-semibold text-orange-200">
          {agent.currentActivity}
        </span>
        <span className="block truncate text-slate-400">
          {provider.name} · {where} · session {shortId(agent.sessionId)} ·{' '}
          {agent.attention ? timeAgo(agent.attention.since) : ''}
        </span>
      </span>
    </button>
  );
};
