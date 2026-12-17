import { AttentionKind, type Agent } from '@office/shared';
import { AlertTriangle } from 'lucide-react';
import type { ReactElement } from 'react';
import { shortId } from '../../lib/format';
import { providerStyle } from '../../theme';

const ATTENTION_LABEL: Record<AttentionKind, string> = {
  [AttentionKind.PermissionPrompt]: 'Waiting for your approval of a tool call',
  [AttentionKind.ElicitationDialog]: 'Waiting for your answer to a question',
  [AttentionKind.AskUser]: 'The agent asked you a question',
  [AttentionKind.Other]: 'Waiting for you',
};

export const AttentionPanel = ({ agent }: { agent: Agent }): ReactElement | null => {
  if (!agent.attention) {
    return null;
  }
  return (
    <div className="rounded-lg border border-orange-500/50 bg-orange-500/10 p-2.5" role="alert">
      <div className="flex items-center gap-1.5 text-xs font-bold text-orange-300">
        <AlertTriangle size={14} />
        {ATTENTION_LABEL[agent.attention.kind]}
      </div>
      {agent.attention.message && (
        <p className="mt-1 text-xs text-orange-100/90">{agent.attention.message}</p>
      )}
      <p className="mt-1.5 text-[10px] text-slate-400">
        Answer it in the {providerStyle(agent.provider).name} terminal for session{' '}
        {shortId(agent.sessionId)}. This dashboard never answers or approves for you.
      </p>
    </div>
  );
};
