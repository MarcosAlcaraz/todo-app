#!/usr/bin/env bash
# AC-30.6.5: the API refuses to start without DATA_ENCRYPTION_KEY or with an invalid one, and says
# so clearly. loadConfig runs before any database connection, so no PostgreSQL is needed.
set -uo pipefail
cd "$(dirname "$0")/.."

# Every other variable valid, so the only problem left is the key. Placeholders, not secrets.
base_env=(
  PORT=0
  HOST=127.0.0.1
  DATABASE_URL=postgres://boot:check@127.0.0.1:1/boot
  SESSION_SECRET=boot-check-session-secret
  TOKEN_SECRET=boot-check-token-secret
)

check() {
  local label="$1"; shift
  local output status
  output="$(env -u DATA_ENCRYPTION_KEY "${base_env[@]}" "$@" \
    pnpm --silent --filter @todo/api exec tsx src/server.ts 2>&1)"
  status=$?
  if [ "$status" -eq 0 ]; then
    echo "FAIL ($label): the API exited 0; expected a refusal to start" >&2
    return 1
  fi
  if ! grep -q 'DATA_ENCRYPTION_KEY' <<<"$output"; then
    echo "FAIL ($label): exit $status but the output does not mention DATA_ENCRYPTION_KEY:" >&2
    echo "$output" >&2
    return 1
  fi
  echo "OK ($label): exit $status, output mentions DATA_ENCRYPTION_KEY"
}

failed=0
check "missing key" || failed=1
# 16 zero bytes in base64: valid base64 but the wrong length (32 required). Deliberately low-entropy.
check "invalid key (16 bytes)" DATA_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAA== || failed=1
exit "$failed"
