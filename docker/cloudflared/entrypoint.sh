#!/bin/sh
# Start guard: no token, no tunnel (exit 0 so compose does not restart it).
set -eu

if [ -z "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then
  echo "CLOUDFLARE_TUNNEL_TOKEN is not set: Cloudflare Tunnel is disabled, cloudflared exits."
  exit 0
fi

# The token reaches cloudflared through the environment (TUNNEL_TOKEN), never through argv.
export TUNNEL_TOKEN="$CLOUDFLARE_TUNNEL_TOKEN"
exec cloudflared tunnel --no-autoupdate run
