#!/bin/sh
# Postgres nightly logical backup with 14-day rotation.
# Runs inside the `backup` container. Optional S3 upload if BACKUP_S3_BUCKET is set.
set -eu

TS="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="/backups/psyber-${TS}.sql.gz"
LOG="/backups/backup.log"

echo "[$TS] starting pg_dump" >> "$LOG"

PGPASSWORD="${POSTGRES_PASSWORD}" pg_dump \
  -h postgres \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --no-owner \
  --format=custom \
  --compress=9 \
  --file="/tmp/dump.pgdump"

gzip -c /tmp/dump.pgdump > "$OUT"
rm /tmp/dump.pgdump

SIZE="$(stat -c%s "$OUT")"
echo "[$TS] wrote $OUT ($SIZE bytes)" >> "$LOG"

# Rotate: keep last 14 backups.
ls -1t /backups/psyber-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm --

# Optional S3 offsite copy (requires aws CLI available in image; enable with volume mount).
if [ -n "${BACKUP_S3_BUCKET:-}" ] && command -v aws >/dev/null 2>&1; then
  aws s3 cp "$OUT" "s3://${BACKUP_S3_BUCKET}/postgres/psyber-${TS}.sql.gz" >> "$LOG" 2>&1 || true
fi

echo "[$TS] done" >> "$LOG"
