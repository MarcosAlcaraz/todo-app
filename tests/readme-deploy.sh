#!/usr/bin/env bash
# AC-70.1.4 and AC-70.2.5: the README documents the self-hosted install and the optional
# Cloudflare publication, and carries no secrets.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "FAIL: $*" >&2; exit 1; }
has() { grep -qiF -- "$1" README.md || fail "README lacks: $1"; }

grep -q '^## Instala tu propia instancia' README.md || fail "missing section 'Instala tu propia instancia'"
grep -q '^## Publícala en internet con Cloudflare' README.md || fail "missing section 'Publícala en internet con Cloudflare'"

for term in 'git clone' 'bash scripts/setup-env.sh' 'docker compose -f docker-compose.prod.yml up -d --build' \
  'Opcional' 'CLOUDFLARE_TUNNEL_TOKEN' 'Crear el túnel' 'Configurar Access' \
  'Configurar Turnstile' 'Configurar WAF' 'BACKUP_ENCRYPTION_KEY' 'restore-backup.sh'; do
  has "$term"
done

# no secret-looking values (long hex/base64 strings or private key blocks)
if grep -Eq '[A-Za-z0-9+/=_-]{40,}|BEGIN [A-Z ]*PRIVATE KEY' README.md; then
  fail "README looks like it contains a secret"
fi

echo "readme-deploy OK"
