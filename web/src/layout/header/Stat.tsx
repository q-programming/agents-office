import type { ReactElement } from 'react';

interface StatProps {
  icon: ReactElement;
  label: string;
  value: number;
  highlight?: boolean;
}

export const Stat = ({ icon, label, value, highlight = false }: StatProps): ReactElement => {
  const tone = highlight
    ? 'border-orange-500/60 bg-orange-500/10 text-orange-300'
    : 'border-ink-700 bg-ink-900 text-slate-200';
  return (
    <div className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 ${tone}`}>
      <span className="opacity-80">{icon}</span>
      <div className="leading-tight">
        <div
          className="text-base font-bold tabular-nums"
          data-testid={`stat-${label.toLowerCase().replace(/\s+/g, '-')}`}
        >
          {value}
        </div>
        <div className="text-[10px] uppercase tracking-wide opacity-70">{label}</div>
      </div>
    </div>
  );
};
