import { Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { describeToolDetail } from '../../src/utils/activity.js';
import { normalize } from '../../src/adapters/normalize.js';
import { AgentState } from '../../src/domain/agent-state.js';
import { mustGet } from '../helpers.js';

describe('describeToolDetail', () => {
  it('shows the shell command, redacted', () => {
    expect(describeToolDetail('Execute', { command: 'npm test -w server' })).toBe(
      'npm test -w server',
    );
    expect(
      describeToolDetail('bash', {
        command: 'curl -H "Authorization: Bearer abcdefgh12345678" https://x.io',
      }),
    ).not.toContain('abcdefgh12345678');
  });

  it('shows only the path for file tools, never the content', () => {
    const detail = describeToolDetail('Edit', {
      file_path: '/app/src/state.ts',
      old_str: 'SECRET_OLD',
      new_str: 'SECRET_NEW',
    });
    expect(detail).toBe('/app/src/state.ts');
    expect(describeToolDetail('Create', { file_path: '/app/a.ts', content: 'PRIVATE BODY' })).toBe(
      '/app/a.ts',
    );
  });

  it('shows the search pattern and place', () => {
    expect(describeToolDetail('Grep', { pattern: 'describeTool', path: '/app/server' })).toBe(
      'describeTool in /app/server',
    );
  });

  it('strips the query string from fetched URLs', () => {
    expect(describeToolDetail('FetchUrl', { url: 'https://example.com/a/b?token=abc' })).toBe(
      'https://example.com/a/b?…',
    );
  });

  it('has nothing to say for tools it does not know', () => {
    expect(describeToolDetail('SomeMcpTool', { anything: 'x' })).toBeUndefined();
  });
});

describe('recent events carry the detail from real hook payload shapes', () => {
  function replay(
    provider: Provider,
    hooks: Array<{ event: string; payload: Record<string, unknown> }>,
  ): AgentState {
    const state = new AgentState();
    hooks.forEach((hook, index) => {
      for (const event of normalize({
        provider,
        event: hook.event,
        receivedAt: 1_800_000_000_000 + index * 1000,
        payload: hook.payload,
      })) {
        state.apply(event);
      }
    });
    return state;
  }

  it('droid PreToolUse keeps the command, and two different commands under one label both stay', () => {
    const state = replay(Provider.Droid, [
      {
        event: 'PreToolUse',
        payload: {
          hook_event_name: 'PreToolUse',
          session_id: 'd1',
          tool_name: 'Execute',
          tool_input: { command: 'ls -la src' },
        },
      },
      {
        event: 'PreToolUse',
        payload: {
          hook_event_name: 'PreToolUse',
          session_id: 'd1',
          tool_name: 'Execute',
          tool_input: { command: 'rg -n TODO src' },
        },
      },
    ]);
    const recent = mustGet(state.agents.get('droid:d1'), 'agent').recent;

    expect(recent.map((entry) => entry.detail)).toEqual(['ls -la src', 'rg -n TODO src']);
    expect(new Set(recent.map((entry) => entry.text))).toEqual(new Set(['Inspecting files']));
  });

  it('copilot preToolUse keeps the command from toolArgs', () => {
    const state = replay(Provider.Copilot, [
      {
        event: 'preToolUse',
        payload: {
          hook_event_name: 'preToolUse',
          sessionId: 'c1',
          toolName: 'bash',
          toolArgs: JSON.stringify({ command: 'npm run build' }),
        },
      },
    ]);
    expect(mustGet(state.agents.get('copilot:c1'), 'agent').recent.at(-1)?.detail).toBe(
      'npm run build',
    );
  });

  it('identical repeats still collapse into one row', () => {
    const same = {
      event: 'PreToolUse',
      payload: {
        hook_event_name: 'PreToolUse',
        session_id: 'd2',
        tool_name: 'Execute',
        tool_input: { command: 'ls' },
      },
    };
    const state = replay(Provider.Droid, [same, same]);
    expect(mustGet(state.agents.get('droid:d2'), 'agent').recent).toHaveLength(1);
  });
});
