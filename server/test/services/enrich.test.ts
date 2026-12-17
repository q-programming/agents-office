import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import {
  copilotTaskLabel,
  droidTaskLabel,
  isAllowedTranscript,
  lookupSessionTitle,
} from '../../src/services/enrich.js';
import { loadFixture } from '../helpers.js';

interface DroidStartPayload {
  calling_session_id?: string;
  transcript_path: string;
}

interface CopilotStartPayload {
  transcriptPath: string;
  agentId: string;
}

describe('transcript path allow-list', () => {
  const base = mkdtempSync(join(tmpdir(), 'office-allow-'));
  const root = join(base, 'root');
  const outside = join(base, 'outside');
  mkdirSync(join(root, 'sessions'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, 'sessions', 'x.jsonl'), '{}');
  writeFileSync(join(root, 'sessions', 'x.txt'), '{}');
  writeFileSync(join(outside, 'secret.jsonl'), '{}');
  symlinkSync(join(outside, 'secret.jsonl'), join(root, 'sessions', 'link.jsonl'));
  symlinkSync(outside, join(root, 'dirlink'));

  it('refuses paths outside the CLI state directories and non-jsonl files', async () => {
    expect(await isAllowedTranscript('/etc/passwd')).toBe(false);
    expect(await isAllowedTranscript(join(root, '..', 'outside', 'secret.jsonl'), [root])).toBe(
      false,
    );
    expect(await isAllowedTranscript(join(root, 'sessions', 'x.txt'), [root])).toBe(false);
    expect(await isAllowedTranscript(join(root, 'dirlink', 'new.jsonl'), [root])).toBe(false);
  });

  it('accepts real and not-yet-written transcripts under a root', async () => {
    expect(await isAllowedTranscript(join(root, 'sessions', 'later.jsonl'), [root])).toBe(true);
    expect(await isAllowedTranscript(join(root, 'sessions', 'x.jsonl'), [root])).toBe(true);
  });

  it('refuses symlinks that resolve outside the roots', async () => {
    expect(await isAllowedTranscript(join(root, 'sessions', 'link.jsonl'), [root])).toBe(false);
    expect(await isAllowedTranscript(join(root, 'dirlink', 'secret.jsonl'), [root])).toBe(false);
  });
});

// These read transcripts written by the research captures on the machine that recorded the fixtures.
describe('task labels from real transcripts', () => {
  const droidChildren = loadFixture('droid1')
    .filter((hook) => hook.label === 'SessionStart')
    .map((hook) => hook.payload as DroidStartPayload)
    .filter((payload) => payload.calling_session_id !== undefined);
  const copilotChildren = loadFixture('copilot1')
    .filter((hook) => hook.label === 'subagentStart')
    .map((hook) => hook.payload as CopilotStartPayload);

  it.skipIf(!droidChildren.every((payload) => existsSync(payload.transcript_path)))(
    'droid: child title comes from the first transcript line',
    async () => {
      const labels = await Promise.all(
        droidChildren.map((payload) => droidTaskLabel(payload.transcript_path)),
      );
      expect([...labels].sort()).toEqual(['Worker: Run alpha-task', 'Worker: Run beta-task']);
    },
  );

  it.skipIf(!copilotChildren.every((payload) => existsSync(payload.transcriptPath)))(
    'copilot: display name comes from events.jsonl by agentId',
    async () => {
      const labels = await Promise.all(
        copilotChildren.map((payload) => copilotTaskLabel(payload.transcriptPath, payload.agentId)),
      );
      expect(labels.every((label) => typeof label === 'string' && label.length > 0)).toBe(true);
      expect(labels.some((label) => label?.includes('list-files'))).toBe(true);
      expect(labels.some((label) => label?.includes('report-cwd'))).toBe(true);
    },
  );
});

describe('session title', () => {
  it('reads the Copilot session name from workspace.yaml next to the transcript', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'office-title-'));
    writeFileSync(
      join(dir, 'workspace.yaml'),
      'id: abc\nname: Verify Agent Visibility in CLI\nuser_named: false\n',
    );
    const title = await lookupSessionTitle(Provider.Copilot, 'abc', join(dir, 'events.jsonl'), [
      dir,
    ]);
    expect(title).toBe('Verify Agent Visibility in CLI');
  });

  it('finds the Copilot title from the session id when the hook carries no transcript path', async () => {
    const root = mkdtempSync(join(tmpdir(), 'office-title-'));
    mkdirSync(join(root, 'sess-1'));
    writeFileSync(join(root, 'sess-1', 'workspace.yaml'), 'name: From session folder\n');
    expect(await lookupSessionTitle(Provider.Copilot, 'sess-1', undefined, [root])).toBe(
      'From session folder',
    );
    expect(
      await lookupSessionTitle(Provider.Copilot, '../sess-1', undefined, [root]),
    ).toBeUndefined();
  });

  it('refuses transcripts outside the allowed roots', async () => {
    expect(await lookupSessionTitle(Provider.Copilot, 'abc', '/etc/events.jsonl')).toBeUndefined();
  });
});
