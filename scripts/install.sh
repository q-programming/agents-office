#!/usr/bin/env sh
# Installs dependencies, builds agents-office, and registers the (additive, reversible) CLI hooks.
# Usage: scripts/install.sh [--only copilot|droid|gemini|codex] [--url http://host:3333] [--token T] [--no-hooks]
set -eu
cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  echo "error: Node.js 22.12 or newer is required." >&2
  exit 1
fi
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "error: Node.js 22.12 or newer is required (found $(node -v))." >&2
  exit 1
fi

HOOKS=1
ARGS=""
for arg in "$@"; do
  if [ "$arg" = "--no-hooks" ]; then
    HOOKS=0
  else
    ARGS="$ARGS $arg"
  fi
done

npm ci
npm run build

if [ "$HOOKS" -eq 1 ]; then
  # shellcheck disable=SC2086
  node collector/cli.mjs install $ARGS
fi

echo
echo "Done. Start the dashboard with:  npm start"
echo "Then open http://localhost:3333 and start a Copilot CLI, Droid, Gemini CLI or Codex session."
