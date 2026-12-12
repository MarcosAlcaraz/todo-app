#!/usr/bin/env bash
# Runs the api test project against a PostgreSQL given by TEST_DATABASE_URL
# (default: the throwaway container on 127.0.0.1:55432). Extra args go to vitest.
set -euo pipefail
export DATABASE_URL="${TEST_DATABASE_URL:-postgres://postgres:test@127.0.0.1:55432/postgres}"
exec pnpm test --project api "$@"
