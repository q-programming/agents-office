#!/usr/bin/env sh
# Removes only the agents-office hook entries. Other hooks are left exactly as they were.
# Usage: scripts/uninstall.sh [--only copilot|droid|gemini|codex] [--purge]   (--purge also deletes ~/.agents-office, including the token)
set -eu
cd "$(dirname "$0")/.."

PURGE=0
ARGS=""
for arg in "$@"; do
  if [ "$arg" = "--purge" ]; then
    PURGE=1
  else
    ARGS="$ARGS $arg"
  fi
done

# shellcheck disable=SC2086
node collector/cli.mjs uninstall $ARGS

if [ "$PURGE" -eq 1 ]; then
  DATA_DIR="${OFFICE_DATA_DIR:-$HOME/.agents-office}"
  rm -rf "$DATA_DIR"
  echo "Removed $DATA_DIR"
fi
