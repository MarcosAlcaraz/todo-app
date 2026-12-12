#!/usr/bin/env bash
# Encrypted PostgreSQL backup (A-023): pg_dump | gzip | openssl AES-256-CBC (PBKDF2).
# Output: $BACKUP_DIR/$BACKUP_PREFIX-YYYYMMDD-HHMMSS.sql.gz.enc ; only the newest $BACKUP_KEEP of
# that prefix are kept. Prefixes: `todo` (daily and on-demand, 10 kept) and `prerestore` (safety
# copy taken right before a restore, 3 kept). Prints the written file's name as its last line.
# Connection: PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE. Key: BACKUP_ENCRYPTION_KEY
# (read from the environment, never from argv). BACKUP_STAMP overrides the timestamp (tests).
set -euo pipefail

: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required}"
backup_dir="${BACKUP_DIR:-/backups}"
prefix="${BACKUP_PREFIX:-todo}"
case "$prefix" in
  todo) default_keep=10 ;;
  prerestore) default_keep=3 ;;
  *) echo "invalid BACKUP_PREFIX: $prefix" >&2; exit 2 ;;
esac
keep="${BACKUP_KEEP:-$default_keep}"
stamp="${BACKUP_STAMP:-$(date -u +%Y%m%d-%H%M%S)}"

mkdir -p "$backup_dir"
final="$backup_dir/$prefix-$stamp.sql.gz.enc"
partial="$final.partial"
trap 'rm -f "$partial"' EXIT

pg_dump --no-owner --clean --if-exists \
  | gzip -9 \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY >"$partial"

mv "$partial" "$final"
echo "backup written: $final"

# Retention: delete everything but the newest $keep of this prefix (names sort by date).
count=0
for file in $(ls -1 "$backup_dir"/"$prefix"-*.sql.gz.enc 2>/dev/null | sort -r); do
  count=$((count + 1))
  if [ "$count" -gt "$keep" ]; then
    rm -f -- "$file"
    echo "removed old backup: $file"
  fi
done

echo "$(basename "$final")"
