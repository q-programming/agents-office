import { X } from 'lucide-react';
import type { ReactElement } from 'react';
import { canDismissAgent } from '../lib/officeLayout';
import { useStore } from '../store';

interface DismissAgentButtonProps {
  agentId: string;
  className?: string;
  showLabel?: boolean;
}

/** Clears a finished or disconnected agent from the office. Renders nothing unless the agent may be dismissed. */
export const DismissAgentButton = ({
  agentId,
  className = '',
  showLabel = false,
}: DismissAgentButtonProps): ReactElement | null => {
  const allowed = useStore((state) => canDismissAgent(state.agents, agentId));
  const dismissAgent = useStore((state) => state.dismissAgent);
  const name = useStore((state) => state.agents[agentId]?.name ?? agentId);
  if (!allowed) {
    return null;
  }
  return (
    <button
      type="button"
      data-testid="dismiss-agent"
      aria-label={`Dismiss agent ${name}`}
      title="Dismiss from the office. The CLI session is untouched; the agent reappears if it reports again."
      onClick={(event) => {
        event.stopPropagation();
        dismissAgent(agentId);
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className={`nodrag rounded p-0.5 text-white/80 hover:bg-black/30 hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400 ${className}`}
    >
      <X size={12} />
      {showLabel && <span>Dismiss from office</span>}
    </button>
  );
};
