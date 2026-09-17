#!/usr/bin/env bash
# Dumps the dicesms Postgres database to a timestamped, gzip-compressed file.
#
# This is the "run a real pg_dump" half of docs/08-devops/backup-recovery.md's
# recommendation #1 — it is NOT the whole recommendation. Two things it
# deliberately does not do, because they depend on a hosting decision that
# hasn't been made yet (see that doc):
#   - Schedule itself. Wire this into cron/systemd-timer on whatever host
#     ends up running Postgres in production.
#   - Copy the dump off that host. A backup that lives on the same disk as
#     the database it backs up isn't a real backup — once a target exists
#     (S3, another VPS, etc.), add an upload step after this script runs.
#
# Usage: scripts/backup-db.sh [output-dir]   (default: ./backups)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="$OUT_DIR/dicesms_${TIMESTAMP}.sql.gz"

# Matches docker-compose.yml's postgres service — POSTGRES_USER/POSTGRES_DB
# below are its dev defaults; override via env if a deployment changes them.
POSTGRES_USER="${POSTGRES_USER:-dicesms}"
POSTGRES_DB="${POSTGRES_DB:-dicesms}"

echo "Dumping $POSTGRES_DB (as $POSTGRES_USER) -> $OUT_FILE"
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$OUT_FILE"

echo "Done: $(du -h "$OUT_FILE" | cut -f1) written."
