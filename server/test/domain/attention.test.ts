import { AttentionKind } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { describeAttention } from '../../src/domain/attention.js';

describe('describeAttention', () => {
  it('describes each kind with and without a message', () => {
    expect(describeAttention(AttentionKind.PermissionPrompt)).toBe(
      'Needs approval for a tool call',
    );
    expect(describeAttention(AttentionKind.PermissionPrompt, 'run ls')).toBe(
      'Needs approval: run ls',
    );
    expect(describeAttention(AttentionKind.ElicitationDialog)).toBe('Needs your input');
    expect(describeAttention(AttentionKind.ElicitationDialog, 'name?')).toBe(
      'Needs your input: name?',
    );
    expect(describeAttention(AttentionKind.AskUser, 'ignored')).toBe('Asking you a question');
    expect(describeAttention()).toBe('Needs attention');
    expect(describeAttention(undefined, 'hi')).toBe('Needs attention: hi');
  });

  it('clips long messages to 80 characters', () => {
    const out = describeAttention(AttentionKind.PermissionPrompt, 'x'.repeat(300));
    expect(out).toHaveLength(80);
    expect(out.endsWith('…')).toBe(true);
  });
});
