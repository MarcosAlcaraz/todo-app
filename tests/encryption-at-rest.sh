#!/usr/bin/env bash
# Encryption-at-rest checks (AC-30.6.1..4). Needs pg_dump and a reachable PostgreSQL; fails
# loudly instead of letting the test skip. Same default database as tests/api-with-db.sh.
set -euo pipefail
export DATABASE_URL="${TEST_DATABASE_URL:-postgres://postgres:test@127.0.0.1:55432/postgres}"

command -v pg_dump >/dev/null || { echo "pg_dump not found on PATH" >&2; exit 1; }
if command -v pg_isready >/dev/null; then
  pg_isready -d "$DATABASE_URL" >/dev/null || { echo "database not reachable: $DATABASE_URL" >&2; exit 1; }
fi
pg_dump --schema-only --dbname "$DATABASE_URL" >/dev/null \
  || { echo "cannot connect to the database with pg_dump" >&2; exit 1; }

exec pnpm test --project api encryption-at-rest "$@"
