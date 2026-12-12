#!/usr/bin/env bash
# Restores a backup made by backup.sh into the database named by PGDATABASE, replacing its
# contents. The file is decrypted and checked first; then the schemas are dropped and the dump
# is replayed in one transaction, so a failure at any point leaves the database as it was.
# Usage: BACKUP_ENCRYPTION_KEY=... PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=... \
#        bash scripts/restore-backup.sh /backups/todo-YYYYMMDD-HHMMSS.sql.gz.enc
set -euo pipefail

file="${1:?usage: restore-backup.sh <backup-file.sql.gz.enc>}"
: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required}"
[ -f "$file" ] || { echo "file not found: $file" >&2; exit 1; }

sql="$(mktemp "${TMPDIR:-/tmp}/restore.XXXXXX")"
trap 'rm -f "$sql"' EXIT

# 1. Decrypt and decompress to a private temp file (wrong key or damaged file stop here).
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$file" | gunzip >"$sql"
grep -q -- '-- PostgreSQL database dump complete' "$sql" || {
  echo "backup is incomplete or damaged: $file" >&2
  exit 1
}

# 2. Replace everything atomically: drop the app schemas, then replay the dump.
{
  echo 'DROP SCHEMA IF EXISTS drizzle CASCADE;'
  echo 'DROP SCHEMA IF EXISTS public CASCADE;'
  echo 'CREATE SCHEMA public;'
  cat "$sql"
} | psql --quiet --no-psqlrc --single-transaction --set ON_ERROR_STOP=1 >/dev/null

echo "restored $file"
