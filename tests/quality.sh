#!/usr/bin/env bash
# Quality gate (AC-10.1.2): install, lint, build and test the monorepo; fails on the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> pnpm install --frozen-lockfile"
pnpm install --frozen-lockfile

echo "==> pnpm lint"
pnpm lint

echo "==> pnpm build"
pnpm build

echo "==> pnpm test"
pnpm test

echo "quality OK"
