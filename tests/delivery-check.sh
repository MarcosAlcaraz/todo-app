#!/usr/bin/env bash
# Delivery gate without credentials or a .env: the production compose file parses (placeholder
# values only for interpolation) and the local deploy script is valid bash.
set -euo pipefail
cd "$(dirname "$0")/.."

export POSTGRES_PASSWORD=x SESSION_SECRET=x TOKEN_SECRET=x DATA_ENCRYPTION_KEY=x BACKUP_ENCRYPTION_KEY=x
docker compose -f docker-compose.prod.yml config -q
docker compose -f docker-compose.yml config -q
bash -n infra/local.sh
echo "delivery check ok"
