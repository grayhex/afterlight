#!/usr/bin/env bash
# Standalone fresh-volume test. Does not use or tear down the local beta project.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="afterlight-browser-$(node -p "require('node:crypto').randomBytes(6).toString('hex')")"
export COMPOSE_FILE="$PWD/compose.yaml"
export BETA_DATABASE=afterlight_browser_test
export BETA_PORT="${BROWSER_PORT:-18090}" BETA_INBOX_PORT="${BROWSER_INBOX_PORT:-18026}"
export CHROMIUM_PATH="${CHROMIUM_PATH:-$(command -v google-chrome || command -v chromium || true)}"
if [[ ! -x "$CHROMIUM_PATH" ]]; then
  echo 'Set CHROMIUM_PATH to a Chrome or Chromium executable' >&2
  exit 1
fi
cleanup() {
  local status=$?
  if (( status )); then docker compose ps -a; fi
  docker compose down --volumes --rmi local
  exit "$status"
}
trap cleanup EXIT
docker compose up --build --wait --wait-timeout 210 -d
curl -fsS "http://localhost:$BETA_PORT/api/readyz" | grep -q ready
# Check the second startup against an existing database before using the browser.
docker compose restart api
docker compose up --wait --wait-timeout 120 -d
(cd apps/web && npm run test:browser)
