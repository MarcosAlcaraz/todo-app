#!/usr/bin/env bash
# AC-70.2.1: setup-env.sh fills the secrets and VAPID keys and never overwrites existing values.
set -euo pipefail
cd "$(dirname "$0")/.."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/scripts"
cp scripts/setup-env.sh "$tmp/scripts/"
cp .env.example "$tmp/"

get() { grep -E "^$1=" "$tmp/.env" | head -n1 | cut -d= -f2-; }
fail() { echo "FAIL: $*" >&2; exit 1; }

bash "$tmp/scripts/setup-env.sh" >/dev/null

for key in POSTGRES_PASSWORD SESSION_SECRET TOKEN_SECRET DATA_ENCRYPTION_KEY BACKUP_ENCRYPTION_KEY \
  ADMIN_PASSWORD VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY; do
  [ -n "$(get "$key")" ] || fail "$key is empty"
done
[ "$(get POSTGRES_PASSWORD)" != "todo_dev_password" ] || fail "POSTGRES_PASSWORD kept the placeholder"

# DATA_ENCRYPTION_KEY decodes to 32 bytes
bytes="$(printf '%s' "$(get DATA_ENCRYPTION_KEY)" | openssl base64 -d -A | wc -c | tr -d ' ')"
[ "$bytes" = 32 ] || fail "DATA_ENCRYPTION_KEY is $bytes bytes, expected 32"

# VAPID: public = 65 bytes (base64url 87 chars), private = 32 bytes (43 chars)
[ "$(get VAPID_PUBLIC_KEY | tr -d '\n' | wc -c | tr -d ' ')" = 87 ] || fail "VAPID_PUBLIC_KEY length"
[ "$(get VAPID_PRIVATE_KEY | tr -d '\n' | wc -c | tr -d ' ')" = 43 ] || fail "VAPID_PRIVATE_KEY length"

# Second run keeps every value; a user-provided value survives too.
cp "$tmp/.env" "$tmp/.env.first"
bash "$tmp/scripts/setup-env.sh" >/dev/null
cmp -s "$tmp/.env" "$tmp/.env.first" || fail "second run changed .env"

printf 'SESSION_SECRET=\n' >>"$tmp/.env"
grep -v '^SESSION_SECRET=' "$tmp/.env.first" >"$tmp/.env"
echo 'SESSION_SECRET=my-own-session-secret-value' >>"$tmp/.env"
bash "$tmp/scripts/setup-env.sh" >/dev/null
[ "$(get SESSION_SECRET)" = "my-own-session-secret-value" ] || fail "existing value was overwritten"

echo "setup-env OK"
