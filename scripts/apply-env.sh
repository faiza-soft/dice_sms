#!/usr/bin/env bash
# Recreates the backend and frontend containers so they pick up the current
# .env values. Needed after any .env change: `docker compose restart` reuses
# the old container and its baked-in environment, so a changed DATABASE_URL
# silently does nothing until the container is recreated.
#
# Usage: scripts/apply-env.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

docker compose up -d --force-recreate backend frontend

echo "Waiting for backend health..."
until curl -s --max-time 5 http://localhost:3000/health | grep -q '"status":"ok"'; do
  sleep 3
done

echo "Backend is running against:"
docker inspect odosms-backend-1 --format '{{range .Config.Env}}{{println .}}{{end}}' \
  | grep '^DATABASE_URL=' \
  | sed -E 's#(postgresql://[^:]+:)[^@]*@#\1****@#'
