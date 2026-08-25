#!/usr/bin/env bash
set -e

# Resolve absolute path of script even when run via symlink
REAL_SCRIPT="$(readlink -f "${BASH_SOURCE[0]}")"
PROJECT_DIR="$(cd "$(dirname "$REAL_SCRIPT")/.." && pwd)"
cd "$PROJECT_DIR"

# Ensure static web assets exist in dist/
if [ ! -f "$PROJECT_DIR/dist/index.html" ]; then
  echo "Building KeepMyTrack Web Assets..."
  npx expo export --platform web
fi

# Run Electron passing the main process script explicitly
MAIN_SCRIPT="$PROJECT_DIR/electron/main.js"

if [ -x "$PROJECT_DIR/node_modules/.bin/electron" ]; then
  exec "$PROJECT_DIR/node_modules/.bin/electron" "$MAIN_SCRIPT" "$@"
else
  exec npx electron "$MAIN_SCRIPT" "$@"
fi
