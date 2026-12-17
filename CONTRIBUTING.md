# Contributing

## Development setup

Requires Node.js >= 22.12.

```bash
npm ci
npm run dev      # server and web with reload
```

Before opening a pull request, all of these must pass:

```bash
npm run lint
npm run typecheck
npm run test
npm run format:check   # fix with: npm run format
```

## Adding a provider adapter

1. Add the provider to the `Provider` (and `ProviderFilter`) enum in `shared/src/index.ts`.
2. Create `server/src/adapters/<provider>.ts` exporting an `adapt<Provider>(raw: RawHook): AgentEvent[]` function. Use the helpers in `adapters/util.ts`, emit facts only (no guessed parent links) and never keep prompts or tool output.
3. Register it in the `switch` in `server/src/adapters/normalize.ts`.
4. Add the installer target and its `--only` value in `collector/cli.mjs`.
5. Add adapter tests with payloads captured from the real CLI, and document the evidence in `docs/INTEGRATION.md`.
6. Update the README (supported CLIs, Limitations) and the CHANGELOG.

## Pull requests

Keep changes focused, add tests for new behavior, and describe user-visible changes in `CHANGELOG.md`.
By contributing you agree your work is licensed under GPL-3.0-or-later.
