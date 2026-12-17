import { ConnectionState } from '@office/shared';
import { Wifi, WifiOff } from 'lucide-react';
import type { ReactElement } from 'react';
import { useStore } from '../store';

const LABELS: Record<ConnectionState, string> = {
  [ConnectionState.Live]: 'Live',
  [ConnectionState.Connecting]: 'Connecting',
  [ConnectionState.Reconnecting]: 'Reconnecting',
};

export const ConnectionPill = (): ReactElement => {
  const connection = useStore((state) => state.connection);
  const live = connection === ConnectionState.Live;
  const Icon = live ? Wifi : WifiOff;
  const tone = live ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300';
  return (
    <span
      className={`ml-auto flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${tone}`}
      data-testid="connection-pill"
    >
      <Icon size={12} /> {LABELS[connection]}
    </span>
  );
};
