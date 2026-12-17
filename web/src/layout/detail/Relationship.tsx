import type { Agent } from '@office/shared';
import { Link2Off } from 'lucide-react';
import type { ReactElement } from 'react';
import { AgentLink } from './AgentLink';

export const Relationship = ({ agent }: { agent: Agent }): ReactElement => {
  if (agent.placeholder) {
    return (
      <span className="text-slate-400">
        This agent was named as a parent by a child, but no events from it have arrived yet. Its
        state is unknown.
      </span>
    );
  }
  if (agent.unlinked) {
    return (
      <span className="inline-flex items-center gap-1 text-amber-300">
        <Link2Off size={12} /> Unknown. The CLI did not report a parent for this agent.
      </span>
    );
  }
  if (agent.parentId) {
    return <AgentLink agentId={agent.parentId} />;
  }
  return <span className="text-slate-400">None (top-level session agent)</span>;
};
