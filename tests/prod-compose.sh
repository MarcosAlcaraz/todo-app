#!/usr/bin/env bash
# AC-70.1.1, AC-70.1.2, AC-70.2.2, AC-70.2.3: the production stack comes up locally without
# Cloudflare. Generates .env in a temp dir with setup-env.sh, brings the stack up on a free
# port, checks it and tears everything down with `down -v`.
set -euo pipefail
cd "$(dirname "$0")/.."

tmp="$(mktemp -d)"
project="todo-prodtest-$$"
port="${TEST_HTTP_PORT:-18080}"
compose() {
  HTTP_PORT="$port" PUBLIC_ORIGINS="http://localhost:$port" \
    docker compose -p "$project" --env-file "$tmp/.env" -f docker-compose.prod.yml "$@"
}
cleanup() {
  compose down -v --remove-orphans --rmi local >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; compose logs --tail 40 >&2 || true; exit 1; }

ENV_FILE="$tmp/.env" bash scripts/setup-env.sh >/dev/null

# AC-70.1.1: valid config listing every service
services="$(compose config --services)"
for s in api web admin db cloudflared backup proxy; do
  grep -qx "$s" <<<"$services" || fail "service '$s' missing from compose config"
done

# AC-70.2.2: build and start
compose up -d --build --wait --wait-timeout 240 db api web admin proxy backup >/dev/null
compose up -d cloudflared >/dev/null

# AC-70.1.2: health through the proxy
status=""
for _ in $(seq 1 30); do
  status="$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$port/api/v1/health" || true)"
  [ "$status" = 200 ] && break
  sleep 2
done
[ "$status" = 200 ] || fail "GET /api/v1/health through the proxy answered '$status'"
# Capture output before matching: with pipefail, `cmd | grep -q` fails when grep exits at the first
# match and the writer dies of SIGPIPE.
web_html="$(curl -fsS "http://localhost:$port/" || true)"
grep -qi '<div id="root"' <<<"$web_html" || fail "web shell not served at /"
admin_html="$(curl -fsS -H 'Host: admin.localhost' "http://localhost:$port/" || true)"
grep -qi '<div id="root"' <<<"$admin_html" || fail "admin shell not served on admin.localhost"

# cloudflared must not stay running without a token
sleep 3
running="$(compose ps --status running --services)"
grep -qx cloudflared <<<"$running" && fail "cloudflared is running without a tunnel token"

# only the proxy publishes a port
published="$(compose ps --format '{{.Service}} {{.Ports}}' | { grep -E '[0-9]+->' || true; } | cut -d' ' -f1 | sort -u)"
[ "$published" = proxy ] || fail "services publishing ports: '$published' (expected only proxy)"

# AC-70.2.3: startup notice about Turnstile in the API log
api_logs="$(compose logs --no-color api 2>&1 || true)"
grep -qi 'Turnstile verification is disabled' <<<"$api_logs" || fail "API did not log the Turnstile notice"

# registration works without Turnstile (same-origin header like a browser); the password is
# random per run so no credential-like literal lives in the repo
smoke_password="$(openssl rand -hex 16)"
code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://localhost:$port/api/v1/auth/register" \
  -H 'Content-Type: application/json' -H "Origin: http://localhost:$port" \
  -d "{\"username\":\"smoke.user\",\"password\":\"$smoke_password\"}")"
[ "$code" = 201 ] || fail "register without Turnstile answered $code (expected 201)"

echo "prod compose OK"
