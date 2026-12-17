import { AttentionKind } from '@office/shared';

const MAX_ATTENTION_LENGTH = 80;

function clip(text: string): string {
  return text.length > MAX_ATTENTION_LENGTH ? `${text.slice(0, MAX_ATTENTION_LENGTH - 1)}…` : text;
}

/** One-line, user-facing description of what the CLI is asking for. */
export function describeAttention(kind?: AttentionKind, message?: string): string {
  switch (kind) {
    case AttentionKind.PermissionPrompt: {
      return message ? clip(`Needs approval: ${message}`) : 'Needs approval for a tool call';
    }
    case AttentionKind.ElicitationDialog: {
      return message ? clip(`Needs your input: ${message}`) : 'Needs your input';
    }
    case AttentionKind.AskUser: {
      return 'Asking you a question';
    }
    default: {
      return message ? clip(`Needs attention: ${message}`) : 'Needs attention';
    }
  }
}
