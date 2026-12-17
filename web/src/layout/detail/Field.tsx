import type { ReactElement, ReactNode } from 'react';

export const Field = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}): ReactElement => {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-xs text-slate-200">{children}</dd>
    </div>
  );
};
