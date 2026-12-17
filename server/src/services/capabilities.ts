import { Provider, type Capabilities } from '@office/shared';

/** Per-provider capability notes shown in the UI; `installed` reflects providers that have sent hooks. */
export function buildCapabilities(seen: ReadonlySet<Provider>): Capabilities {
  return {
    [Provider.Copilot]: {
      installed: seen.has(Provider.Copilot),
      attention: true,
      notes: [
        'Attention comes from the notification hook (permission_prompt, elicitation_dialog) and the ask_user tool.',
        'The built-in general-purpose agent emits no subagent events, so it cannot appear as a child.',
      ],
    },
    [Provider.Droid]: {
      installed: seen.has(Provider.Droid),
      attention: true,
      notes: [
        'Attention comes from the Notification hook (permission_prompt, elicitation_dialog, idle_prompt).',
        'Droid Task calls carry no id, so delegations are paired by a hash of their input.',
      ],
    },
    [Provider.Gemini]: {
      installed: seen.has(Provider.Gemini),
      attention: true,
      notes: [
        'Hook payload shapes are UNVERIFIED (built from the Gemini CLI docs, no live capture yet).',
        'Attention comes from the Notification hook (tool permission requests).',
        'Gemini hooks carry no parent id, so only root sessions are shown.',
      ],
    },
    [Provider.Codex]: {
      installed: seen.has(Provider.Codex),
      attention: false,
      notes: [
        'Hook payload shape is UNVERIFIED (built from the Codex docs, no live capture yet).',
        'Codex notify fires only when a turn completes, so there is no live activity, attention or subagent data.',
      ],
    },
    [Provider.Agy]: {
      installed: seen.has(Provider.Agy),
      attention: false,
      notes: [
        'Hooks come from ~/.gemini/config/hooks.json (SessionStart, PreInvocation, PreToolUse, PostToolUse, Stop).',
        'Antigravity has no permission-prompt hook, so there is no attention state.',
        'A conversation whose id differs from rootConversationId is shown as a child (sub-agent payloads not yet captured).',
      ],
    },
  };
}
