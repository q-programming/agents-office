import type { ReactElement, ReactNode } from 'react';

interface ToolButtonProps {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}

export const ToolButton = ({
  label,
  active = false,
  onClick,
  children,
}: ToolButtonProps): ReactElement => {
  const tone = active
    ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
    : 'border-ink-700 bg-ink-900 text-slate-300 hover:bg-ink-800';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${tone}`}
    >
      {children}
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
};
