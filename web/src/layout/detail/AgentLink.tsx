import type { ReactElement } from 'react';
import { useStore } from '../../store';

export const AgentLink = ({ agentId }: { agentId: string }): ReactElement => {
  const agent = useStore((state) => state.agents[agentId]);
  const select = useStore((state) => state.select);
  return (
    <button
      type="button"
      onClick={() => select(agentId)}
      className="block w-full truncate rounded px-1.5 py-0.5 text-left text-xs text-sky-300 hover:bg-ink-800"
    >
      {agent ? `${agent.task} · ${agent.status}` : agentId}
    </button>
  );
};
