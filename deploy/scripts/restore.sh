#!/usr/bin/env bash
# Restore a Postgres backup taken by deploy/postgres/backup.sh.
# Usage: ./restore.sh /srv/psyber/app/deploy/postgres/backups/psyber-YYYYMMDDTHHMMSSZ.sql.gz
set -euo pipefail

FILE="${1:?path to .sql.gz backup required}"
[ -f "$FILE" ] || { echo "not found: $FILE"; exit 1; }

echo "!! Restoring $FILE — will DROP existing database"
read -rp "type 'yes' to continue: " ANS
[ "$ANS" = "yes" ] || exit 1

gunzip -c "$FILE" > /tmp/restore.pgdump

docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore --clean --if-exists --no-owner \
    -h localhost -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  < /tmp/restore.pgdump

rm /tmp/restore.pgdump
echo "restore complete"
