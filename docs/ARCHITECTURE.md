# Architecture

```
CLI hook → collector/agents-office-hook.mjs → POST /ingest → adapter → AgentState reducer → SSE → web UI
```

## Components

- **Collector** (`collector/`): `agents-office-hook.mjs` is invoked by each CLI's hook mechanism and forwards the raw payload with the bearer token to the server; `cli.mjs` installs, removes and reports hook configuration for Copilot CLI, Droid, Gemini CLI, Codex and Antigravity CLI.
- **HTTP layer** (`server/src/http`): router (`/ingest`, `/events`, `/api/state`, `/api/health`), Host allow-list and token checks, security headers, static UI.
- **Adapters** (`server/src/adapters`): one per provider; `normalize.ts` dispatches on `raw.provider` and returns provider-neutral `AgentEvent`s. Unknown providers yield nothing.
- **Domain** (`server/src/domain`): the reducer. It de-duplicates events, tolerates out-of-order delivery, rejects parent cycles, derives attention and waiting states, marks silent agents disconnected (sweeper) and prunes finished trees.
- **Services** (`server/src/services`): ingest pipeline, SSE hub that broadcasts state changes, transcript enrichment (first line only, restricted roots).
- **Shared** (`shared/`): enums and types used by server and web.
- **Web** (`web/`): React UI that loads `/api/state`, then follows `/events`; the tree is laid out with dagre and rendered with `@xyflow/react`.

## Design rules

- Facts only: parent/child links are drawn only when the CLI reports them.
- Read-only: the dashboard cannot answer prompts or approvals.
- No content storage: prompts and tool output are dropped in the adapters.
- State lives in memory in a single server process.

See [INTEGRATION.md](INTEGRATION.md) for per-CLI evidence.
