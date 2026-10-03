#!/usr/bin/env bash
# Recreates the backend and frontend containers so they pick up the current
# .env values, then syncs their dependencies to the repo's lock file.
#
# Why both steps: `docker compose restart` reuses the old container and its
# baked-in environment, so a .env change (e.g. DATABASE_URL) silently does
# nothing until the container is recreated. And a recreated container's root
# node_modules comes from the image, not the repo, so any package added or
# upgraded since the image was built is missing until we install it again.
#
# Backend goes first: the frontend waits on backend health, which can't pass
# until the backend's dependencies are in place.
#
# Usage: scripts/apply-env.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export MSYS_NO_PATHCONV=1

sync_deps() {
  local svc="$1" container="odosms-$1-1"
  docker cp package.json "${container}:/app/package.json"
  docker cp package-lock.json "${container}:/app/package-lock.json"
  docker cp "apps/${svc}/package.json" "${container}:/app/apps/${svc}/package.json"
  docker exec "$container" sh -c "cd /app && npm install --no-audit --no-fund >/tmp/npm-sync.log 2>&1"
}

docker compose up -d --force-recreate --no-deps backend
sync_deps backend
docker compose restart backend >/dev/null

echo "Waiting for backend health..."
until curl -s --max-time 5 http://localhost:3000/health | grep -q '"status":"ok"'; do
  sleep 3
done

docker compose up -d --force-recreate --no-deps frontend
sync_deps frontend
docker compose restart frontend >/dev/null

echo "Backend is running against:"
docker inspect odosms-backend-1 --format '{{range .Config.Env}}{{println .}}{{end}}' \
  | grep '^DATABASE_URL=' \
  | sed -E 's#(postgresql://[^:]+:)[^@]*@#\1****@#'
