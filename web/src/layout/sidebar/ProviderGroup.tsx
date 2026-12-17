import type { ReactElement } from 'react';
import type { ProviderGroupData } from '../../lib/providerGroups';
import { useStore } from '../../store';
import { providerStyle } from '../../theme';
import { SessionRow } from './SessionRow';

export const ProviderGroup = ({
  provider,
  rows,
}: {
  provider: string;
  rows: ProviderGroupData['rows'];
}): ReactElement => {
  const sessionFilter = useStore((state) => state.sessionFilter);
  const style = providerStyle(provider);
  const liveCount = rows.filter(({ session }) => !session.ended).length;

  return (
    <section className="mb-4" aria-label={style.name}>
      <div className="mb-1 flex items-center justify-between px-1">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <span className="h-2 w-2 rounded-sm" style={{ background: style.color }} />
          {style.name}
        </h3>
        <span className="text-[10px] text-slate-500">{liveCount} live</span>
      </div>
      {
        <div className="space-y-0.5">
          {rows.map(({ session, root }) => (
            <SessionRow
              key={session.rootAgentId}
              session={session}
              root={root}
              selected={sessionFilter === session.rootAgentId}
            />
          ))}
        </div>
      }
    </section>
  );
};
