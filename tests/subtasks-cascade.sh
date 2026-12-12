#!/usr/bin/env bash
# Subtask counters and cascade delete through the API (AC-30.3.3). Needs a reachable PostgreSQL;
# fails loudly instead of letting the tests skip. Same default database as tests/api-with-db.sh.
set -euo pipefail
export DATABASE_URL="${TEST_DATABASE_URL:-postgres://postgres:test@127.0.0.1:55432/postgres}"

if command -v pg_isready >/dev/null; then
  pg_isready -d "$DATABASE_URL" >/dev/null || { echo "database not reachable: $DATABASE_URL" >&2; exit 1; }
fi

exec pnpm test --project api task-subtask-counts "$@"
