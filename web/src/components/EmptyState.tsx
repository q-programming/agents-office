import { Bot } from 'lucide-react';
import type { ReactElement } from 'react';

/** Overlay shown over the canvas while no agent has reported in. */
export const EmptyState = ({ onConnect }: { onConnect?: () => void }): ReactElement => {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 grid place-items-center"
      data-testid="empty-state"
    >
      <div className="max-w-sm rounded-2xl border border-ink-700 bg-ink-900/90 p-6 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-sky-500/15 text-sky-400">
          <Bot size={26} />
        </div>
        <h2 className="text-sm font-bold text-slate-100">The office is empty</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Start a supported CLI agent in any terminal. Agents appear here as their hooks report in.
          To install the hooks, click <strong>Connect a CLI</strong> and run the command it shows.
        </p>
        {onConnect && (
          <button
            type="button"
            onClick={onConnect}
            className="pointer-events-auto mt-3 rounded-md bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            Connect a CLI
          </button>
        )}
      </div>
    </div>
  );
};
