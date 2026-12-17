import { Clock3 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useClock } from '../hooks/useClock';
import { formatClock } from '../lib/format';

/** Header wall clock showing local time. */
export const Clock = (): ReactElement => {
  const now = useClock();
  return (
    <div
      className="flex items-center gap-1.5 text-slate-100"
      data-testid="header-clock"
      title="Local time"
    >
      <Clock3 size={16} className="text-sky-400" aria-hidden="true" />
      <time
        dateTime={now.toISOString()}
        className="text-lg font-semibold tabular-nums tracking-tight"
      >
        {formatClock(now)}
      </time>
    </div>
  );
};
