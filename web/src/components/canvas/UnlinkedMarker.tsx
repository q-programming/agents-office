import { Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';

export const UnlinkedMarker = (): ReactElement => {
  return (
    <span
      title="Parent unknown: the CLI did not report who started this agent"
      className="shrink-0 text-amber-400"
    >
      <Link2Off size={12} aria-label="Parent unknown" />
    </span>
  );
};
