#!/usr/bin/env bash
# AC-70.2.4: the api, web and admin images build and run as a non-root user.
set -euo pipefail
cd "$(dirname "$0")/.."

suffix="$$"
fail() { echo "FAIL: $*" >&2; exit 1; }
images=()
cleanup() { for i in "${images[@]}"; do docker rmi -f "$i" >/dev/null 2>&1 || true; done; }
trap cleanup EXIT

check() { # check <name> <dockerfile>
  local image="todo-prod-test-$1:$suffix" user
  images+=("$image")
  docker build -q -f "$2" -t "$image" . >/dev/null
  user="$(docker image inspect -f '{{.Config.User}}' "$image")"
  case "$user" in
    "" | root | 0 | 0:* | root:*) fail "$1 image runs as root (Config.User='$user')" ;;
  esac
  echo "$1 runs as '$user'"
}

check api apps/api/Dockerfile
check web apps/web/Dockerfile
check admin apps/admin/Dockerfile
check backup docker/backup/Dockerfile
check cloudflared docker/cloudflared/Dockerfile

# .dockerignore must keep .env out of every build context
grep -qx '\.env' .dockerignore || fail ".dockerignore does not exclude .env"

echo "prod images OK"
