import { AgentStatus } from '@office/shared';
import { Activity, Bell, Bot, Cpu, Radio } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { Clock } from '../components/Clock';
import { ConnectionPill } from './ConnectionPill';
import { countAgents } from '../lib/officeLayout';
import { useStore } from '../store';
import { AttentionItem } from './header/AttentionItem';
import { Stat } from './header/Stat';

export const Header = ({ onConnect }: { onConnect?: () => void }): ReactElement => {
  const agents = useStore((state) => state.agents);
  const sessions = useStore((state) => state.sessions);
  const counts = useMemo(() => countAgents(agents), [agents]);
  const waiting = useMemo(
    () => Object.values(agents).filter((agent) => agent.status === AgentStatus.Attention),
    [agents],
  );
  const activeSessions = sessions.filter((session) => !session.ended).length;

  return (
    <header className="relative z-20 flex shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-4 py-2.5">
      <div className="mr-2 flex items-center gap-2">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-sky-500/15 text-sky-400">
          <Bot size={18} />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-tight text-slate-100">Agents Office</div>
          <div className="text-[10px] text-slate-500">Copilot CLI · Factory Droid</div>
        </div>
      </div>
      <Stat icon={<Radio size={16} />} label="Active sessions" value={activeSessions} />
      <Stat icon={<Cpu size={16} />} label="Active agents" value={counts.agents} />
      <Stat icon={<Activity size={16} />} label="Working agents" value={counts.working} />
      <Stat
        icon={<Bell size={16} />}
        label="Needs attention"
        value={waiting.length}
        highlight={waiting.length > 0}
      />
      {waiting.length > 0 && (
        <div
          className="ml-2 flex max-h-14 min-w-0 flex-1 flex-col gap-1 overflow-y-auto"
          role="alert"
          aria-live="polite"
          data-testid="attention-tray"
        >
          {waiting.slice(0, 3).map((agent) => (
            <AttentionItem key={agent.id} agent={agent} />
          ))}
        </div>
      )}
      <div className="ml-auto flex items-center gap-3">
        {onConnect && (
          <button
            type="button"
            onClick={onConnect}
            className="rounded-md border border-ink-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            Connect a CLI
          </button>
        )}
        <Clock />
        <ConnectionPill />
      </div>
    </header>
  );
};
