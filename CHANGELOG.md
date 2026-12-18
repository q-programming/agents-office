# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 1.0.1

### Changed

- Smaller robots in office nodes (single size for root and child agents) so they fit the boxes better; refreshed README state screenshots.
- Dependencies: `concurrently` 10, `lucide-react` 1.x, `motion` 15.
- CI: updated GitHub Actions (docker actions, `actions/checkout` v7, CodeQL v4, `action-gh-release` v3).
- CI: collector tests on all three OSes now run only on `master` or when `collector/` changes; workflow-only edits no longer wait for macOS runners.

## 1.0.0

### Added

- Live miniature-office dashboard for agent hierarchies of GitHub Copilot CLI, Factory Droid, Gemini CLI, Codex and Antigravity CLI.
- Hook collector and installer CLI (`install`, `uninstall`, `status`).
- Docker setup, token-authenticated ingest and Host allow-list.
- The server serves the collector at `GET /collector/cli.mjs` and `GET /collector/agents-office-hook.mjs` (allow-listed, Host-checked, `no-store`); the Docker image bundles both under `/app/collector` (`OFFICE_COLLECTOR_DIR` overrides).
- `collector/cli.mjs install` works standalone from a downloaded file: it fetches the hook from `--url` when no sibling exists and always installs it to `~/.agents-office/agents-office-hook.mjs`, pinning launchers there. `uninstall` removes that copy.
- `/api/health` reports `version` (`OFFICE_VERSION`, else the package version). The hook sends `X-Agents-Office-Collector`; the server logs a warning on mismatch and never rejects.

### Public interface (semantic versioning surface)

Breaking changes to any of the following require a major version bump:

- **Hook payload:** the JSON the collector forwards to `POST /ingest` and the per-provider payload shapes the adapters accept.
- **Environment variables:** all `OFFICE_*` variables documented in the README (`OFFICE_PORT`, `OFFICE_HOST`, `OFFICE_DATA_DIR`, `OFFICE_TOKEN`, `OFFICE_ALLOW_REMOTE`, `OFFICE_ALLOWED_HOSTS`, `OFFICE_STALE_MS`, `OFFICE_PRUNE_MS`, `OFFICE_CHILD_PRUNE_MS`, `OFFICE_TRANSCRIPT_ROOTS`, `OFFICE_WEB_DIR`, `OFFICE_DEBUG`, `OFFICE_URL`, `OFFICE_HOOK_TIMEOUT_MS`).
- **HTTP API:** `POST /ingest`, `GET /events` (SSE), `GET /api/state`, `GET /api/health`.
- **CLI flags:** `collector/cli.mjs <install|uninstall|status> [--only copilot|droid|gemini|codex] [--url URL] [--token T]`.
