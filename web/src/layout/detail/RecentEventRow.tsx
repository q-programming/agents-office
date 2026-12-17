import type { RecentEvent } from '@office/shared';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { formatTime } from '../../lib/format';

/** An event with specifics (the command, file or URL) opens on click; one without is plain text. */
export const RecentEventRow = ({ entry }: { entry: RecentEvent }): ReactElement => {
  const [open, setOpen] = useState(false);
  const time = <span className="shrink-0 tabular-nums text-slate-500">{formatTime(entry.at)}</span>;
  if (!entry.detail) {
    return (
      <li className="flex gap-2 px-1 text-[11px]">
        {time}
        <span className="min-w-0 break-words text-slate-300">{entry.text}</span>
      </li>
    );
  }
  return (
    <li className="text-[11px]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-start gap-2 rounded border border-transparent px-1 py-0.5 text-left hover:border-ink-700 hover:bg-ink-800 focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {time}
        <span className="min-w-0 flex-1 break-words text-slate-300">{entry.text}</span>
        <span
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded bg-sky-500/15 text-sky-300 transition-transform ${open ? 'rotate-90' : ''}`}
          aria-hidden
        >
          <ChevronRight size={14} strokeWidth={3} />
        </span>
      </button>
      {open && (
        <pre
          className="ml-12 mt-1 whitespace-pre-wrap break-all rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-[10px] text-sky-200"
          aria-label="Event detail"
        >
          {entry.detail}
        </pre>
      )}
    </li>
  );
};
