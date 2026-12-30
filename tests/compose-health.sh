#!/usr/bin/env bash
# Brings the dev stack up, waits for GET /api/v1/health to answer {"status":"ok"} and tears it down.
set -euo pipefail
cd "$(dirname "$0")/.."

# A throwaway project: the cleanup below deletes volumes.
export COMPOSE_PROJECT_NAME="todo-health-$$" COMPOSE_FILE=docker-compose.yml

cleanup() { docker compose down -v --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker compose up -d --build --wait

body=""
for _ in $(seq 1 30); do
  body="$(curl -fsS http://127.0.0.1:3000/api/v1/health 2>/dev/null || true)"
  if [ "$body" = '{"status":"ok"}' ]; then
    echo "health OK: $body"
    exit 0
  fi
  sleep 2
done

echo "health check failed (last body: '$body')" >&2
docker compose logs api >&2 || true
exit 1
