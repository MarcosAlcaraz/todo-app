#!/usr/bin/env bash
# Runs the API tests against a real PostgreSQL and fails loudly when it is unreachable,
# so database tests are never skipped silently. Extra args are passed to vitest as filters.
set -euo pipefail

export DATABASE_URL="${DATABASE_URL:-postgres://postgres:test@127.0.0.1:55432/postgres}"

if ! pg_isready -d "$DATABASE_URL" >/dev/null 2>&1; then
  echo "api-db-strict: PostgreSQL is not reachable (DATABASE_URL host/port); refusing to skip DB tests" >&2
  exit 1
fi

exec pnpm test --project api "$@"
