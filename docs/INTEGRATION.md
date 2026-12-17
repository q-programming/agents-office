# Integration findings (verified against real CLIs)

Captured on Dec 2026 with **GitHub Copilot CLI 1.0.128** and **Factory Droid 1.35.0** using a passive
capture hook. Redacted captures are replayed by `server/test/adapters/real-fixtures.test.ts`.
Official docs:

- https://docs.github.com/en/copilot/reference/hooks-reference
- https://docs.factory.com/harness/hooks

## Factory Droid

Test: parent `droid exec` launched two parallel `Task` subagents.

| Question                      | Answer (observed)                                                                                                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does a child get its own ID?  | Yes. Each subagent is a separate session with its own `session_id`.                                                                                                                                                                       |
| Explicit parent link?         | Yes. Child `SessionStart` and `SubagentStop` carry `calling_session_id` = parent `session_id`.                                                                                                                                            |
| Child task text?              | Not in hook payloads. The first line of the child transcript (`transcript_path`, a `session_start` record) has `title` (e.g. "Worker: Run alpha-task"), `callingSessionId`, `callingToolUseId`. The collector reads only that first line. |
| Child tool activity?          | Yes. Child `PreToolUse`/`PostToolUse` arrive under the child's own `session_id`.                                                                                                                                                          |
| Completion?                   | Child: `SubagentStop` then `SessionEnd`. Parent: `Stop`, `SessionEnd`.                                                                                                                                                                    |
| Parent "waiting on children"? | Derived: parent has a `Task` `PreToolUse` without a matching `PostToolUse` and at least one live child.                                                                                                                                   |
| Attention?                    | `Notification` with `notification_type`: `permission_prompt`, `elicitation_dialog`, `idle_prompt` (docs; fires only when a prompt appears, not reproducible in headless `droid exec`).                                                    |
| Nested (grandchild)?          | Same mechanism: the grandchild's `calling_session_id` is the child's session.                                                                                                                                                             |

Limits: `Task` `PreToolUse` has no child ID, so the Task call is never matched to a child by timing; the
transcript `callingToolUseId` is used for the label only. If a subagent process dies before its turn
ends, no `SubagentStop` fires; we mark such children disconnected after a heartbeat timeout. A parent that is Waiting is only timed out when it and all its live descendants are silent; a child event revives a grey waiting parent.
`UserPromptSubmit` does not run inside subagents.

## GitHub Copilot CLI

Test: parent `copilot -p` launched two parallel `explore` subagents.

| Question                     | Answer (observed)                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does a child get its own ID? | Yes. `agentId` on `subagentStart`/`subagentStop` and on every hook fired inside the child. Hooks inside the child also use a child `sessionId` equal to `agentId`.                                                                                      |
| Explicit parent link?        | Yes. `parentAgentId` on child hooks; for a first-level child it equals the root `sessionId`. Nested depth uses the parent child's `agentId` (per docs; same field).                                                                                     |
| Child task text?             | Not in hook payloads. The session's `events.jsonl` (`transcriptPath`) has `subagent.started` with the same `agentId` plus `agentDisplayName` and `agentDescription`. The parent `preToolUse` for `task` carries the full args, linked via `toolCallId`. |
| Completion?                  | `subagentStop` (has `response`; we never store it). Child also fires `agentStop`.                                                                                                                                                                       |
| Attention?                   | `notification` with `permission_prompt` / `elicitation_dialog`; `preToolUse` for `ask_user`. `agent_idle` / `agent_completed` are informational (not attention).                                                                                        |
| Root end?                    | `sessionEnd` with `reason`.                                                                                                                                                                                                                             |

Limits: the built-in `general-purpose` agent emits no `subagentStart`/`subagentStop` (docs), so such children
are invisible except through their parent's `task` tool call. Event timestamps are epoch ms in camelCase
payloads. Background subagents may still run after the root `agentStop`/`sessionEnd` of a `-p` run
(observed: `sessionEnd` fired while child hooks were still arriving), so the collector never infers a child
status from the root's end alone.

## Decisions that follow

- Parent/child edges are created **only** from `calling_session_id` (Droid) or `parentAgentId` (Copilot). Anything
  without one is shown as an _unlinked_ root with an explicit badge.
- Agent identity is `provider:sessionId` (Droid) and `provider:agentId` (Copilot); the root Copilot agent is
  `copilot:<sessionId>`.
- Hooks are installed **additively** with a marker so uninstall removes only our entries. Existing hooks
  (e.g. the Cubicle hooks on this machine) are untouched.

## End-to-end verification log (Phase 4)

Everything in this table was run against the **real** CLIs (Copilot CLI 1.0.128, Droid 1.35.0) with the installed
hooks reporting to a running server. Synthetic fixtures are used only in unit tests and for UI layout checks, and are
never counted as proof here.

| Scenario                                                     | Outcome                       | Evidence                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Droid, root + 2 parallel subagents, completion               | Verified                      | Root `waiting`, two children linked via `calling_session_id`, labelled from transcript ("Worker: Create alpha.txt"), all `completed`, root `completed`.                                                                                                                                                                                     |
| Copilot, root + 2 parallel subagents (`explore`), completion | Verified                      | Children linked via `parentAgentId`, labelled from `events.jsonl` (`list-files`, `print-cwd`), all `completed`.                                                                                                                                                                                                                             |
| Simultaneous sessions (Copilot + Droid at once)              | Verified                      | Separate trees, no cross-linking, each completed independently.                                                                                                                                                                                                                                                                             |
| Attention, Copilot                                           | Verified (headless only)      | `copilot -p` without `--allow-all` emitted a `permission_prompt` ("Run command: touch ..."); dashboard showed `attention` with kind and message. Headless mode then auto-denied it. Background subagents also raise `permission_prompt` ("Permission requested for bash") even with `--allow-all`, attributed to the child, not the parent. |
| Attention, Droid                                             | **Not reproduced**            | `droid exec` has no interactive prompt. The `Notification` mapping follows the documented payloads and is covered by unit tests only.                                                                                                                                                                                                       |
| Crash of a real Copilot process (`kill -9`)                  | Verified                      | Neither CLI sends a hook on a hard crash. Children that were in `attention` became `disconnected` once `OFFICE_STALE_MS` (45 s in the test, 15 min by default) elapsed, and the pending attention was dropped. Detection is time-based, never instant.                                                                                      |
| Server restart with the dashboard open                       | Verified                      | Browser pill went Live, Reconnecting, Live with no reload, and new events appeared. State is in memory, so a restart starts empty and refills as sessions report.                                                                                                                                                                           |
| Nested delegation (grandchildren), Droid                     | **Not possible to test live** | The real Droid worker subagent has no `Task` tool (it reported so itself, twice). Depth is covered by synthetic reducer tests only.                                                                                                                                                                                                         |
| Nested delegation, Copilot                                   | **Not tested live**           | Documented by Copilot (`parentAgentId` chain); not captured.                                                                                                                                                                                                                                                                                |

### Operational notes found during e2e

- A Droid session that spawns subagents is itself visible to the dashboard: the session running this project
  appeared as its own root while it worked.
- The Copilot built-in `general-purpose` agent emits no subagent events, so it cannot be shown.
- On WSL2 with `networkingMode=nat`, a server bound to `127.0.0.1` is **not** reachable from a Windows browser.
  Bind with `OFFICE_HOST=0.0.0.0 OFFICE_ALLOW_REMOTE=1` (the token still protects `/ingest`; the dashboard itself is read-only) or use
  mirrored networking. The default stays `127.0.0.1`.

## Gemini CLI and Codex (UNVERIFIED)

Neither CLI was installed on the machine that added these providers, so **nothing below was captured live**. The shapes
come from the vendors' documentation and are covered only by synthetic fixtures (`server/test/fixtures/gemini1.json`,
`codex1.json`). Capture real payloads from the CLIs before trusting them.

Rules applied to both (same as the other providers): the parent id is used only when the payload carries one explicitly,
otherwise `linkUnknown`; identity is `provider:rawId`; `eventId` is a deterministic hash of the payload; prompts,
responses and tool output are never stored.

|                      | Gemini CLI                                                                                                                                                             | Codex                                                                                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Config               | `~/.gemini/settings.json` `hooks.<Event>[{hooks:[{type:'command',command,timeout(ms)}]}]`                                                                              | `notify = [cmd, args...]` in `~/.codex/config.toml` (single program)                                                               |
| Payload              | stdin JSON: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp`, per event `tool_name`/`tool_input`/`notification_type`/`message`/`reason`/`source` | last argv JSON: `type: agent-turn-complete`, `thread-id`, `turn-id`, `cwd` (+ `input-messages`, `last-assistant-message`, ignored) |
| Events used          | SessionStart, BeforeAgent, BeforeTool, AfterTool, Notification (`ToolPermission` only), AfterAgent, SessionEnd                                                         | `agent-turn-complete` only                                                                                                         |
| Identity             | agentId = sessionId                                                                                                                                                    | agentId = sessionId = `thread-id`                                                                                                  |
| Parent               | none exists in the payload: always a root                                                                                                                              | none: always a root                                                                                                                |
| Event id             | hash(provider, hook, session, receivedAt, tool)                                                                                                                        | hash(provider, type, thread-id, turn-id) (receivedAt if no turn-id)                                                                |
| Ignored (never read) | `prompt`, `prompt_response`, `tool_response`                                                                                                                           | `input-messages`, `last-assistant-message`                                                                                         |
| Titles/transcripts   | not read                                                                                                                                                               | not read                                                                                                                           |

Open questions to verify: Gemini timeout unit and whether empty stdout is accepted from a hook; whether Gemini exposes
subagents or a parent id; Codex notify argv position on Windows (`.cmd` launcher quoting of JSON) and any newer notify
event types (`approval-requested` etc.).

## Antigravity CLI (`agy`)

Verified against a live `agy` (payloads captured on Windows; fixture `server/test/fixtures/agy1.json`, sanitized).

- Config: a named `agents-office` entry in `~/.gemini/config/hooks.json` (`$GEMINI_HOME/config/hooks.json`). Tool events
  use `[{matcher:'*', hooks:[{type:'command', command, timeout}]}]`; `SessionStart`, `PreInvocation` and `Stop` are flat
  handler lists. Uninstall removes only that entry.
- Payload (stdin, camelCase): `conversationId`, `rootConversationId`, `cwd`, `transcriptPath`, `hookEventName`, plus
  `toolCall {id, name, args}` on tool events and `terminationReason` on `Stop`.
- Mapping: SessionStart → started; PreInvocation → thinking; PreToolUse → activity (tool names such as `run_command` and
  args such as `CommandLine` are mapped to the shared vocabulary); PostToolUse → thinking; Stop → idle.
- Identity: agentId = `conversationId`, sessionId = `rootConversationId`. If they differ the conversation is a child of the
  root (inferred; sub-agent payloads not yet captured).
- `ask_question` (a documented tool) is mapped to the ask-user attention on `PreToolUse` and cleared on `PostToolUse`.
- There is no session-end event, so ended sessions go Disconnected via the sweeper.
- Never read: `lastUserInput`, `result` (tool output), model output.
- Hook stdout is parsed strictly as JSON by agy; the forwarder prints nothing and agy accepts that.

### Permission prompts (log-based, undocumented)

Antigravity documents six hook events (`SessionStart`, `PreInvocation`, `PostInvocation`, `PreToolUse`, `PostToolUse`,
`Stop`) and none fires when it asks the user to approve a tool, so attention cannot come from hooks. Detection relies on
agy's own log instead, which is **not a documented interface and may change in any agy release**.

How it works (`collector/agents-office-hook.mjs`):

1. On every agy `PreToolUse` the forwarder posts the event as usual, then spawns a detached copy of itself
   (`--agy-watch`) and exits. The hook never waits, so agy is not slowed down.
2. The watcher polls (250 ms, for 6 s) the newest `~/.gemini/antigravity-cli/log/cli-*.log`
   (`$GEMINI_HOME` honoured; `OFFICE_AGY_LOG_DIR` overrides the directory, used by tests).
3. It looks in the last 64 KB for a line containing `Surfacing tool confirmation`, e.g.
   `I1217 19:03:39.753612 ... tool_confirmation_manager.go:299] Surfacing tool confirmation: "ReadFile" at step 21`.
4. If the line's timestamp (glog format, local time) is no older than 1.5 s before the hook started, it posts a synthetic
   `PermissionPrompt` event (tool call id only, no arguments). The server maps it to an `Attention` event of kind
   `PermissionPrompt`.
5. The tool's `PostToolUse` carries the same tool call id and clears the attention, as for other providers.

Design notes:

- Lines are matched by timestamp, not file offset. agy logs the prompt about 30 ms after the hook fires, which is
  usually before the watcher process has started, so an offset taken at watcher start misses it.
- Only the newest log file is read, so two concurrent agy sessions could in theory be confused. The 1.5 s window and the
  tool call id on the event keep that unlikely.
- If the log format, location or marker text changes, the only effect is that permission prompts no longer show as
  attention; everything else keeps working. Fix by updating `AGY_PROMPT_MARKER` and `glogTimeMs` in the forwarder.
- An earlier "tool running for more than N seconds" guess was rejected: slow tools (builds, tests) are
  indistinguishable from a permission wait and produced false positives.
- Covered by `collector/test/hook.test.mjs` (log line written before the hook runs) and the Antigravity block in
  `server/test/adapters/providers.test.ts`.

## Server-served collector

The server exposes exactly two static files, subject to the normal Host allow-list: `GET /collector/cli.mjs` and `GET /collector/agents-office-hook.mjs` (`text/javascript; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Agents-Office-Version`). Any other name returns 404. The files come from `OFFICE_COLLECTOR_DIR` (default: `collector/` next to the server bundle, `/app/collector` in the image).

Install without a checkout: `curl -fsSL <origin>/collector/cli.mjs -o /tmp/agents-office-cli.mjs && node /tmp/agents-office-cli.mjs install --url <origin> --token <token>`. The installer downloads the hook to `~/.agents-office/agents-office-hook.mjs` and pins hook launchers to it; `uninstall` removes it.

Version handshake: the hook sends `X-Agents-Office-Collector: <version>` with each `/ingest`. The server logs a warning once per differing version (compared with `/api/health` `version`) and never rejects; the header is optional.
