# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |
| < 1.0   | No        |

## Reporting a vulnerability

Please do not open a public issue. Use GitHub private vulnerability reporting:
<https://github.com/q-programming/agents-office/security/advisories/new>

Include the affected version, reproduction steps and the impact. You can expect an acknowledgement within a few days.

## Threat model

Agents Office is a local, read-only dashboard.

- **Loopback only by default.** The server binds to `127.0.0.1`. Binding to another address requires `OFFICE_ALLOW_REMOTE=1`; otherwise it refuses to start.
- **Ingest token.** `POST /ingest` requires `Authorization: Bearer <token>` (`OFFICE_TOKEN` or a generated token in `OFFICE_DATA_DIR`), compared in constant time, with a 512 KB body limit.
- **Host allow-list.** Every endpoint answers only for `localhost`, `127.0.0.1`, `[::1]` and names in `OFFICE_ALLOWED_HOSTS`, which blocks DNS rebinding.
- **Remote exposure is not protected.** When bound beyond loopback, `/api/state` and `/events` are readable by anyone who can reach the port. Use trusted networks only; there is no TLS.
- **Installer served by the dashboard.** `GET /collector/cli.mjs` and `/collector/agents-office-hook.mjs` serve static files from the image, behind the same Host check. The "Connect a CLI" commands download and run that code locally, so install only from a dashboard you trust, over loopback or a network you control (there is no TLS). The UI never shows the ingest token.
- **No stored content.** Prompts, responses and tool output are never stored; transcripts are read only for their first line, inside allowed roots.

Out of scope: attackers with local code execution as the same user, and deployments exposed to untrusted networks.
