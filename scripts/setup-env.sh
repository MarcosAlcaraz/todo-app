#!/usr/bin/env bash
# Creates .env from .env.example and fills every empty secret with a random value.
# Never overwrites a value that already exists, so it is safe to run again.
# Needs only bash and openssl. Usage: bash scripts/setup-env.sh
# Optional: ENV_FILE=/path/.env and ENV_EXAMPLE=/path/.env.example (used by tests).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
env_file="${ENV_FILE:-$root/.env}"
example="${ENV_EXAMPLE:-$root/.env.example}"

command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 1; }

if [ ! -f "$env_file" ]; then
  cp "$example" "$env_file"
  chmod 600 "$env_file"
  fresh=1
else
  fresh=0
fi

get() { grep -E "^$1=" "$env_file" | head -n1 | cut -d= -f2- || true; }

set_value() {
  local key="$1" value="$2" tmp
  if grep -qE "^$key=" "$env_file"; then
    tmp="$(mktemp)"
    KEY="$key" VALUE="$value" awk '
      BEGIN { done = 0 }
      index($0, ENVIRON["KEY"] "=") == 1 && !done { print ENVIRON["KEY"] "=" ENVIRON["VALUE"]; done = 1; next }
      { print }
    ' "$env_file" >"$tmp"
    cat "$tmp" >"$env_file"
    rm -f "$tmp"
  else
    printf '%s=%s\n' "$key" "$value" >>"$env_file"
  fi
}

# fill KEY VALUE: only when the key is empty (or still the public dev placeholder on a fresh copy).
fill() {
  local key="$1" value="$2" current
  current="$(get "$key")"
  if [ -z "$current" ] || { [ "$fresh" = 1 ] && [ "$current" = "todo_dev_password" ]; }; then
    set_value "$key" "$value"
    echo "generated $key"
  fi
}

hex() { openssl rand -hex "$1"; }

fill POSTGRES_PASSWORD "$(hex 24)"
fill SESSION_SECRET "$(hex 32)"
fill TOKEN_SECRET "$(hex 32)"
fill DATA_ENCRYPTION_KEY "$(openssl rand -base64 32)"
fill BACKUP_ENCRYPTION_KEY "$(hex 32)"
fill ADMIN_USERNAME "admin"
# 24 random alphanumerics plus one of each class so any password policy is met.
fill ADMIN_PASSWORD "$(openssl rand -base64 24 | tr -d '/+=\n' | cut -c1-24)Aa1"

# VAPID (Web Push): prime256v1 key pair, both parts base64url, built from openssl output.
if [ -z "$(get VAPID_PUBLIC_KEY)" ] && [ -z "$(get VAPID_PRIVATE_KEY)" ]; then
  text="$(openssl ecparam -name prime256v1 -genkey -noout | openssl ec -text -noout 2>/dev/null)"
  priv_hex="$(printf '%s\n' "$text" | awk '/^priv:/{f=1;next} /^pub:/{f=0} f' | tr -d ' :\n')"
  pub_hex="$(printf '%s\n' "$text" | awk '/^pub:/{f=1;next} /^ASN1|^NIST/{f=0} f' | tr -d ' :\n')"
  # openssl may print a leading 00 sign byte on the private key.
  priv_hex="$(printf '%s' "$priv_hex" | sed -E 's/^(00)+//' | awk '{ while (length($0) < 64) $0 = "0" $0; print }')"
  # hex -> bytes with bash printf (no xxd dependency) -> base64url
  b64url() {
    local escaped
    escaped="$(printf '%s' "$1" | sed -E 's/(..)/\\x\1/g')"
    printf "$escaped" | openssl base64 -A | tr '+/' '-_' | tr -d '='
  }
  set_value VAPID_PRIVATE_KEY "$(b64url "$priv_hex")"
  set_value VAPID_PUBLIC_KEY "$(b64url "$pub_hex")"
  echo "generated VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY"
fi

echo "$env_file is ready. Turnstile and Cloudflare Tunnel stay empty (optional)."
