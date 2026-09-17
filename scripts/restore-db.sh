#!/usr/bin/env bash
# Restores the dicesms Postgres database from a dump made by backup-db.sh.
#
# DESTRUCTIVE: drops and recreates every object in the target database
# before restoring. Never run this against a database you haven't
# confirmed is safe to overwrite — see docs/08-devops/backup-recovery.md's
# recommendation #2 (test this against a non-production database first).
#
# Usage: scripts/restore-db.sh path/to/dicesms_20260101T000000Z.sql.gz
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

DUMP_FILE="${1:?Usage: scripts/restore-db.sh path/to/dump.sql.gz}"
[ -f "$DUMP_FILE" ] || { echo "No such file: $DUMP_FILE" >&2; exit 1; }

POSTGRES_USER="${POSTGRES_USER:-dicesms}"
POSTGRES_DB="${POSTGRES_DB:-dicesms}"

echo "About to DROP and restore '$POSTGRES_DB' from $DUMP_FILE"
read -r -p "Type the database name ($POSTGRES_DB) to confirm: " CONFIRM
[ "$CONFIRM" = "$POSTGRES_DB" ] || { echo "Confirmation did not match — aborted."; exit 1; }

docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
gunzip -c "$DUMP_FILE" | docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1

echo "Restore complete."
