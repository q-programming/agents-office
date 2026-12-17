import { AgentStatus } from '@office/shared';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useStore } from '../store';

/** Visually hidden polite live region that announces agents when they start needing attention. */
export const AttentionAnnouncer = (): ReactElement => {
  const agents = useStore((state) => state.agents);
  const previous = useRef<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState('');

  useEffect(() => {
    const current = new Set<string>();
    const fresh: string[] = [];
    for (const agent of Object.values(agents)) {
      if (agent.status === AgentStatus.Attention) {
        current.add(agent.id);
        if (!previous.current.has(agent.id)) {
          fresh.push(agent.name);
        }
      }
    }
    previous.current = current;
    if (fresh.length > 0) {
      setMessage(`${fresh.join(', ')} ${fresh.length === 1 ? 'needs' : 'need'} attention`);
    } else if (current.size === 0) {
      setMessage('');
    }
  }, [agents]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
      data-testid="attention-announcer"
    >
      {message}
    </div>
  );
};
