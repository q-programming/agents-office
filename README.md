# Agents Office

[![CI](https://github.com/q-programming/agents-office/actions/workflows/ci.yml/badge.svg)](https://github.com/q-programming/agents-office/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)

A self-hosted, local dashboard that visualizes the live agent hierarchy of your AI coding CLIs as a miniature animated office.

Supported CLIs: **GitHub Copilot CLI**, **Factory Droid**, **Antigravity CLI** (`agy`; verified), **Gemini CLI** and **Codex** (unverified, see [Limitations](#limitations)).

## Features

- **Office view.** Each agent is a room with a robot at a desk. Sub-agent rooms hang under the agent that started them.
- **Facts only.** A parent/child link is drawn only when the CLI reports it. Otherwise the agent is shown as _unlinked_;
  a parent named by a child but not yet reporting is shown dashed as _not yet seen_.
- **Read-only.** When an agent needs approval or input, it pulses orange and the header names the session and the request.
  You answer in the terminal; the dashboard cannot approve, deny, or type anything.
- **Private.** No LLM calls, no telemetry, no external services. State is held in memory, and prompts and tool output are never stored.

## Screenshots

![Agents Office dashboard with five sessions and nested sub-agents](docs/screenshots/dashboard.webp)

_Five Copilot CLI sessions (simulated data): sub-agents running tests and searching code, a nested level, a permission
prompt, a question for the user, a finished sub-agent, a timed-out one, and an idle session.
Click any agent to open its panel: current activity, parent and children, working folder, and recent events, where tool
events expand to show the command or file involved. Static version with the panel open: [`dashboard.png`](docs/screenshots/dashboard.png)._

### Key states

|                                                                                                                                                   |                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| ![Needs attention](docs/screenshots/state-needs-attention.png)<br>**Needs attention**: waiting for permission approval or an answer to a question | ![Waiting for children](docs/screenshots/state-waiting-for-children.png)<br>**Waiting for children**: open delegation to sub-agents |
| ![Working](docs/screenshots/state-working.png)<br>**Working**: running tools                                                                      | ![Thinking](docs/screenshots/state-thinking.png)<br>**Thinking**: reasoning or reading results                                      |
| ![Idle](docs/screenshots/state-idle.png)<br>**Idle**: finished a turn, waiting for you                                                            | ![Completed](docs/screenshots/state-completed.png)<br>**Completed**: sub-agent finished                                             |
| ![Disconnected](docs/screenshots/state-disconnected.png)<br>**Disconnected**: stopped reporting                                                   |                                                                                                                                     |

### Agent statuses

| Status               | Meaning                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------- |
| Working              | Running tools                                                                                 |
| Thinking             | Model is reasoning or reading results                                                         |
| Waiting for children | Has an open delegation to sub-agents                                                          |
| Needs attention      | A permission prompt or question is pending                                                    |
| Idle                 | Finished a turn, waiting for you                                                              |
| Completed / Failed   | Finished (green check / red)                                                                  |
| Disconnected         | Stopped reporting (grey). A waiting parent returns to _Waiting_ if any live sub-agent reports |

## Architecture

```
CLI hook → collector/agents-office-hook.mjs → POST /ingest → adapter → AgentState reducer → SSE → web UI
```

| Path                  | Responsibility                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `collector/`          | Hook forwarder (`agents-office-hook.mjs`) and installer CLI (`cli.mjs`)                                                        |
| `server/src/adapters` | Translate each CLI's hook payload into provider-neutral events                                                                 |
| `server/src/domain`   | Reducer: de-duplicates events, tolerates out-of-order delivery, rejects cycles, marks silent agents disconnected, prunes trees |
| `server/src/http`     | Router, authentication, static files                                                                                           |
| `server/src/services` | Ingest, SSE hub, transcript enrichment                                                                                         |
| `shared/`             | Types shared by server and web                                                                                                 |
| `web/`                | React, TypeScript, Vite, Tailwind, `@xyflow/react`, dagre, Motion, Zustand                                                     |
| `docs/`               | [`ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`INTEGRATION.md`](docs/INTEGRATION.md) (evidence for each integration claim)       |

## Requirements

- **Docker** (recommended way to run the dashboard): Linux, macOS or Windows with Docker Desktop. The image is published for amd64 and arm64.
- **Node.js 22.12 or newer** on the machine where your CLIs run. The hook installer and the tiny forwarder every hook
  calls are Node scripts, even when the dashboard runs in Docker. Copilot CLI and Gemini CLI users usually have Node
  already (`node -v`); install it first if you only have Droid or Codex.
- At least one supported CLI.
- npm and a clone of this repository are needed only for [running from source](#from-source-no-docker) or development.

## Getting started

Three steps: start the dashboard, connect your CLIs, and optionally enable nicer labels.

### 1. Start the dashboard

Run it with a fixed ingest token so the hooks you install next can authenticate:

```sh
# Linux, macOS, WSL
export OFFICE_TOKEN=$(openssl rand -hex 24)
docker run -d --name agents-office --restart unless-stopped \
  -p 127.0.0.1:3333:3333 -e OFFICE_HOST=0.0.0.0 -e OFFICE_ALLOW_REMOTE=1 -e OFFICE_TOKEN \
  ghcr.io/q-programming/agents-office:latest
echo "$OFFICE_TOKEN"
```

```powershell
# Windows PowerShell
$env:OFFICE_TOKEN = -join ((48..57 + 97..102) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
docker run -d --name agents-office --restart unless-stopped `
  -p 127.0.0.1:3333:3333 -e OFFICE_HOST=0.0.0.0 -e OFFICE_ALLOW_REMOTE=1 -e OFFICE_TOKEN `
  ghcr.io/q-programming/agents-office:latest
$env:OFFICE_TOKEN
```

The container runs the server on its own; it is not allowed to touch your files unless you opt in to
[step 3](#3-optional-show-real-session-titles-and-sub-agent-names). The port is published on `127.0.0.1` only.

### 2. Connect your CLIs

Open <http://localhost:3333>, click **Connect a CLI**, and copy the command for your OS. It downloads the installer from
the dashboard itself and registers hooks for the CLIs it finds (Copilot CLI, Droid, Gemini CLI, Codex, Antigravity CLI). The command is
self-contained: it reads the token from `~/.agents-office/token`, prints it, and passes it to the
installer. If the dashboard runs elsewhere (for example in Docker), put the token in place of the `cat`. Run it on the machine
where the CLI runs (Windows, WSL and macOS can all point at the same dashboard).

```sh
# macOS / Linux / WSL
T=$(cat ~/.agents-office/token); echo "Office token: $T"
curl -fsSL http://localhost:3333/collector/cli.mjs -o /tmp/agents-office-cli.mjs && node /tmp/agents-office-cli.mjs install --url http://localhost:3333 --token "$T"
```

The Windows PowerShell variant is shown in the panel too (same flow, reading `$HOME\.agents-office\token`).

Prefer to inspect first? Open the same URL in a browser or `curl` it without running it; it is a single readable file.
Only install from a dashboard you trust. Start a CLI session afterwards; sessions already running must be restarted.
Remove the hooks later with the same file: `node /tmp/agents-office-cli.mjs uninstall`.

That is all you need. Agents appear on the dashboard as soon as a CLI session starts.

### 3. (Optional) Show real session titles and sub-agent names

By default the dashboard only knows what the hooks tell it, so sub-agents get a generic label such as "Sub-agent". To
show the real task name and session title, the container can read the CLIs' session transcripts, **read-only**, and only
their first line. This is optional and needs you to mount the transcript folders of the CLIs you use:

| CLI         | Folder to mount (read-only) | Titles read from transcripts?                                               |
| ----------- | --------------------------- | --------------------------------------------------------------------------- |
| Copilot CLI | `~/.copilot/session-state`  | Yes                                                                         |
| Gemini CLI  | `~/.gemini/tmp`             | No: transcripts hold prompts and replies, so they are deliberately not read |
| Codex       | `~/.codex/sessions`         | No: same reason, and `notify` carries no transcript path                    |
| Droid       | `~/.factory/sessions`       | Yes                                                                         |

Only Copilot CLI and Droid transcripts are parsed today, so Gemini CLI and Codex need no mount. OpenCode has no hook
integration yet.

Mount each folder at the same path inside the container (the hook payload contains the host path) and list them in
`OFFICE_TRANSCRIPT_ROOTS`. The container must also run as your user, because the CLIs keep these files private:

```sh
# Linux, macOS, WSL: the same command as step 1 plus these options
docker run -d --name agents-office --restart unless-stopped \
  -p 127.0.0.1:3333:3333 -e OFFICE_HOST=0.0.0.0 -e OFFICE_ALLOW_REMOTE=1 -e OFFICE_TOKEN \
  --user "$(id -u):$(id -g)" --tmpfs "/data:uid=$(id -u),gid=$(id -g),mode=700" \
  -v "$HOME/.copilot/session-state:$HOME/.copilot/session-state:ro" \
  -v "$HOME/.factory/sessions:$HOME/.factory/sessions:ro" \
  -e OFFICE_TRANSCRIPT_ROOTS="$HOME/.copilot/session-state:$HOME/.factory/sessions" \
  ghcr.io/q-programming/agents-office:latest
```

Drop the line for a CLI you do not use. Docker Compose users get the same result with `npm run docker:up` (see
[Docker Compose](#docker-compose)). Windows-native CLIs cannot use this (their `C:\...` paths do not exist inside the
Linux container); agents still appear and update normally, only with generic labels. Run the server natively on Windows
(`npm start`) if you want labels there.

### Docker Compose

If you cloned the repository, compose does steps 1 and 3 for you, including the hardened container settings (read-only
filesystem, no capabilities, non-root user):

```sh
npm run docker:up       # Linux, macOS, WSL, Windows (PowerShell or cmd)
```

It reads your token from `$OFFICE_TOKEN` or `~/.agents-office/token` (`%USERPROFILE%\.agents-office\token` on Windows),
builds the image and, on Linux, macOS and WSL, adds the optional transcript mounts from `docker-compose.transcripts.yml`.
A bare `docker compose up` makes the server generate its own token, and hooks then fail with `401`. To use plain
`docker compose`, put the token in `.env` (git-ignored):

```sh
# Linux, macOS, WSL
echo "OFFICE_TOKEN=$(cat ~/.agents-office/token 2>/dev/null || openssl rand -hex 24)" > .env
docker compose -f docker-compose.yml -f docker-compose.transcripts.yml up -d   # drop the 2nd -f to skip step 3
```

```powershell
# Windows PowerShell
"OFFICE_TOKEN=$((Get-Content $HOME\.agents-office\token).Trim())" | Set-Content -Encoding ascii .env
docker compose up -d
```

The container's `/data` is in-memory, so the fixed token is what keeps hooks working across restarts. With Docker Desktop
on Windows the published port is also reachable as `http://localhost:3333` from Windows and from WSL.

### From source (no Docker)

```sh
git clone <repository-url> agents-office && cd agents-office
npm run setup           # install dependencies, build, install hooks into your CLIs
npm start               # http://localhost:3333
```

Start a CLI session in another terminal. Sessions already running must be restarted to load the new hooks.

To remove the hooks again: `npm run hooks:uninstall`. To check them: `npm run hooks:status`.

`scripts/install.sh` and `scripts\install.ps1` do the same as `npm run setup` and also accept options such as
`--only copilot`, `--url` and `--token`.

## Development

```sh
npm run dev             # server (tsx watch) + Vite dev server with hot reload
npm run typecheck       # server and web
npm test                # server, web and collector tests
npm run lint            # ESLint (lint:fix to autofix)
npm run format:check    # Prettier (format to write)
npm run build           # web bundle, then single-file server bundle (server/dist/index.js)
```

Synthetic events are used only in reducer and UI tests. `server/test/adapters/real-fixtures.test.ts` replays redacted captures from real CLI runs.

## Hook installation

`node collector/cli.mjs install` is additive and reversible; it does not wrap or replace the CLIs.

| CLI         | Change                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Copilot CLI | Creates `~/.copilot/hooks/agents-office.json`. Other files are untouched.                                                                    |
| Droid       | Merges entries into `~/.factory/settings.json`, keeping existing hooks, after writing a timestamped backup. Files with comments are refused. |
| Gemini CLI  | Merges `hooks` into `~/.gemini/settings.json` (or `$GEMINI_HOME`), same rules as Droid.                                                      |
| Codex       | Sets `notify = [...]` in `~/.codex/config.toml` (or `$CODEX_HOME`) after a backup. Refuses if a `notify` program already exists.             |
| Antigravity | Adds one `agents-office` entry to `~/.gemini/config/hooks.json` (or `$GEMINI_HOME/config`), leaving other hooks untouched.                   |

The installer also creates `~/.agents-office/` containing the ingest token, the forwarder config (`collector.json`), both
mode `0600`, and a launcher (`agents-office-hook`, or `.cmd` on Windows). The token is never written into hook commands.

The installer copies the forwarder to `~/.agents-office/agents-office-hook.mjs` and the launcher pins that copy plus the
absolute path of the `node` used at install time, so the hooks keep working if the checkout moves. After switching Node
versions or upgrading the dashboard, re-run the install command to refresh them.

The forwarder reads the hook payload, POSTs it to the dashboard, prints nothing, and always exits 0. It cannot approve,
deny, or alter tool calls, and gives up after 1.5 s if the dashboard is down.

```sh
npm run hooks:status
npm run hooks:uninstall               # removes only agents-office entries
scripts/uninstall.sh --purge          # also deletes ~/.agents-office, including the token
```

Add `--only copilot|droid|gemini|codex` to install or uninstall a single CLI.

**Codex:** only one `notify` program is allowed. If you already use one, chain the launcher from it
(`<launcher> codex agent-turn-complete '<json>'`).

### WSL and Windows

Run the hook installer in the same OS as the CLI. One dashboard can serve CLIs from several OSes at once: every installer
just has to point at the same URL with the same token.

| CLI runs in         | Dashboard runs in          | Action                                                                                                                                          |
| ------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| WSL / Linux / macOS | Same OS                    | `scripts/install.sh` (or `npm run setup`) and open the dashboard in a browser there.                                                            |
| Windows             | Windows                    | `scripts\install.ps1`.                                                                                                                          |
| Windows             | Docker Desktop, or WSL     | `node collector/cli.mjs install --url http://localhost:3333 --token <token>` in PowerShell.                                                     |
| WSL                 | Docker Desktop, or Windows | `node collector/cli.mjs install --url http://localhost:3333 --token <token>` in WSL (mirrored networking, or Docker Desktop's WSL integration). |

`<token>` is the contents of the dashboard host's `~/.agents-office/token`. For a Dockerized dashboard that is the file
`docker:up` read, or the `OFFICE_TOKEN` you put in `.env`. Windows PowerShell example, with the checkout reachable from
Windows (a clone on the Windows side, or `\\wsl.localhost\<distro>\...`):

```powershell
node collector\cli.mjs install --only copilot --url http://localhost:3333 --token (wsl cat ~/.agents-office/token)
```

With a Dockerized dashboard you do not need the checkout at all: use the PowerShell command from **Connect a CLI**
(see [Getting started](#getting-started)). Use `node collector/cli.mjs uninstall` (or the downloaded `cli.mjs uninstall`)
on each OS to remove the hooks again.

With WSL2 `networkingMode=nat`, a server running in WSL and bound to `127.0.0.1` is unreachable from a Windows browser.
Start it with `OFFICE_HOST=0.0.0.0 OFFICE_ALLOW_REMOTE=1 npm start` (see [Security](#security)) or switch WSL to mirrored networking.

## Using the dashboard

- **Header:** active sessions, active agents, working agents, and items needing attention (with CLI, folder and session).
- **Sidebar:** sessions grouped by provider. Click to focus a session's tree; click again to clear. The × hides a session
  in your browser only; the CLI session is unaffected.
- **Agent panel:** click an agent for status, task, parent, children, folder, ids and recent events.
- **Toolbar:** pause updates (events are buffered), fit to screen, expand/collapse all, hide completed, provider and session filters.
  The chevron under a room collapses its subtree.

Finished sessions are removed by the server after `OFFICE_PRUNE_MS`, and finished sub-agents after `OFFICE_CHILD_PRUNE_MS`.

## Configuration

| Variable                  | Default            | Description                                                                                  |
| ------------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| `OFFICE_PORT`             | `3333`             | HTTP port                                                                                    |
| `OFFICE_HOST`             | `127.0.0.1`        | Bind address                                                                                 |
| `OFFICE_DATA_DIR`         | `~/.agents-office` | Token and forwarder config location                                                          |
| `OFFICE_TOKEN`            | generated          | Fixed ingest token (at least 16 characters, otherwise startup fails)                         |
| `OFFICE_ALLOW_REMOTE`     | off                | Must be `1` to bind a non-loopback `OFFICE_HOST`; the server refuses to start otherwise      |
| `OFFICE_STALE_MS`         | `900000`           | Silence after which a live agent becomes _disconnected_ (15 min)                             |
| `OFFICE_PRUNE_MS`         | `1800000`          | How long a finished session stays visible (30 min)                                           |
| `OFFICE_CHILD_PRUNE_MS`   | `120000`           | How long a finished sub-agent stays under its parent (2 min)                                 |
| `OFFICE_TRANSCRIPT_ROOTS` | none               | Extra roots (separated by `:`, or `;` on Windows) allowed for reading transcript first lines |
| `OFFICE_ALLOWED_HOSTS`    | none               | Comma-separated extra `Host` names accepted for the dashboard (see below)                    |
| `OFFICE_WEB_DIR`          | `web/dist`         | Built UI location                                                                            |
| `OFFICE_DEBUG`            | off                | `1` logs redacted hook payloads                                                              |

The dashboard (`/events`, `/api/state`, the UI) only answers requests whose `Host` is `localhost`, `127.0.0.1` or `[::1]`,
to block DNS rebinding. To open it by another name (a LAN hostname, `host.docker.internal`, a reverse proxy), list that name
in `OFFICE_ALLOWED_HOSTS`. The check applies to every endpoint, including `POST /ingest` and `/api/health`, so a hook
reaching the server as `host.docker.internal` needs that name listed too. Entries must be plain host names (no `*`, `/`
or spaces). Numeric variables must be valid non-negative numbers, or the server refuses to start.

The forwarder also reads `OFFICE_URL`, `OFFICE_TOKEN` and `OFFICE_HOOK_TIMEOUT_MS`, which override `collector.json`.

## Security

- Binds to `127.0.0.1` by default. `POST /ingest` requires `Authorization: Bearer <token>` (constant-time comparison, 512 KB body limit).
- No CORS headers; the page is served with a Content-Security-Policy.
- Binding beyond loopback (`OFFICE_HOST=0.0.0.0`) requires `OFFICE_ALLOW_REMOTE=1` and protects only `/ingest`. `/api/state` and `/events` become readable by
  anyone who can reach the port, exposing agent names, folders and activity. Use only on trusted networks.
- Responses carry `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff` and `no-referrer`; source maps are not served.
  At most 100 concurrent `/events` streams are accepted (503 beyond that).
- `collector/cli.mjs install --url http://<non-loopback>` warns that the token travels unencrypted.
- Prompts, responses and tool output are never stored. Activity text is a short fixed description derived from the tool
  name (for example "Editing cart.ts"), and debug logs are redacted.
- Transcripts are read only for their first line, and only when their resolved real path (symlinks followed) is under `~/.factory`, `~/.copilot` and `OFFICE_TRANSCRIPT_ROOTS`.

## Limitations

Verified against Copilot CLI 1.0.128 and Droid 1.35.0.

- **No crash signal.** A killed CLI sends no hook; the agent becomes _disconnected_ only after `OFFICE_STALE_MS`. Lowering
  it speeds detection but may mark long silent tool runs as disconnected until they report again. Droid sends no
  `SessionEnd` on a double Ctrl+C (`/exit` does), so an idle agent that goes silent shows `Session closed (no end signal)`
  after `OFFICE_STALE_MS`; it is still _disconnected_ and revives on its next event.
- **Waiting parents.** Silence is measured from the newest event of the parent or any live descendant. A quiet sub-agent
  is indistinguishable from a long silent tool run, so the card states facts only (for example `Waiting on 1 sub-agent · no events from it for 5m`).
- **Copilot `general-purpose` agent is invisible.** It emits no sub-agent events.
- **Droid delegations have no ids.** `Task` hooks carry no tool-use id, so open delegations are counted rather than
  matched; the child is linked through its own `calling_session_id`.
- **Attention coverage.** Copilot `permission_prompt` was observed only in headless runs. Droid `Notification` attention
  was not reproduced and is covered by unit tests built from the documented payload.
- **Nested depth was not observed live.** Deeper trees are supported by the reducer and tested with synthetic events only.
- **Root exit does not end children.** Copilot background sub-agents keep reporting after the root session ends.
- **State is in memory.** Restarting the server clears the view; live sessions repopulate it as they report.
- **Single instance.** State is not shared or persisted, so run one server only; several instances would each show a partial view.
- **Hook changes need a new Copilot session.** Droid reloads settings itself.
- **Gemini CLI and Codex are unverified.** Their payload shapes come from documentation, not captures. Gemini hooks carry
  no parent id, so only root sessions show. Codex `notify` fires only on turn completion: expect an idle agent per
  thread, with no live activity or attention. The Codex hook never reads or stores `input-messages` or `last-assistant-message`.
- **Antigravity CLI permission prompts are detected from agy's log, which may break.** `agy` has no permission hook, so
  a short-lived watcher started by the hook looks for `Surfacing tool confirmation` in `~/.gemini/antigravity-cli/log`.
  That log line is undocumented and could change in any `agy` update; if it does, approval prompts silently stop
  showing as attention and everything else keeps working. Details in
  [docs/INTEGRATION.md](docs/INTEGRATION.md#permission-prompts-log-based-undocumented). `ask_question` is detected through
  its documented `PreToolUse`. Conversations whose id differs from `rootConversationId` are drawn as children;
  that sub-agent payload has not been captured yet. Prompts and tool results are never read or stored.

## License

Copyright (C) 2026 Q-Programming

Agents Office is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later
version. It is distributed in the hope that it will be useful, but **without any warranty**; see [`LICENSE`](LICENSE)
for details.

The web UI bundles open-source libraries, notably [React Flow](https://reactflow.dev), React, Dagre, Zustand, Motion and
Lucide. They are all permissively licensed (MIT, ISC, BSD-3-Clause, 0BSD) and compatible with the GPL. See
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the full list.
