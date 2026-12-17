import type { Agent, SessionInfo } from '@office/shared';
import { FolderGit2, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { folderName, shortId, timeAgo } from '../../lib/format';
import { useStore } from '../../store';
import { STATUS_STYLE } from '../../theme';

export const SessionRow = ({
  session,
  root,
  selected,
}: {
  session: SessionInfo;
  root: Agent;
  selected: boolean;
}): ReactElement => {
  const setSessionFilter = useStore((state) => state.setSessionFilter);
  const select = useStore((state) => state.select);
  const dismissSession = useStore((state) => state.dismissSession);
  const style = STATUS_STYLE[root.status];
  const title = folderName(session.cwd) || 'session';
  return (
    <div
      className={`group flex w-full items-center gap-1 rounded-md border pr-1 text-xs transition-colors ${
        selected ? 'border-sky-500/60 bg-sky-500/10' : 'border-transparent hover:bg-ink-800'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setSessionFilter(selected ? undefined : session.rootAgentId);
          select(session.rootAgentId);
        }}
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
        aria-pressed={selected}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: style.color }}
          title={style.label}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 font-medium text-slate-200">
            <FolderGit2 size={12} className="shrink-0 text-slate-500" />
            <span className="truncate">{title}</span>
            {root.placeholder && (
              <span className="rounded bg-slate-500/20 px-1 text-[9px] font-semibold text-slate-300">
                NOT SEEN
              </span>
            )}
            {root.unlinked && (
              <span className="rounded bg-amber-500/15 px-1 text-[9px] font-semibold text-amber-300">
                UNLINKED
              </span>
            )}
          </span>
          <span className="block truncate text-[10px] text-slate-500">
            {shortId(session.sessionId)} · {root.children.length} child
            {root.children.length === 1 ? '' : 'ren'} · {timeAgo(session.updatedAt)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => dismissSession(session.rootAgentId)}
        title="Clear this session from the view (the CLI session itself is not affected)"
        aria-label={`Clear session ${title}`}
        className="shrink-0 rounded p-1 text-slate-600 hover:bg-ink-700 hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <X size={12} />
      </button>
    </div>
  );
};
