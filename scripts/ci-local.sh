#!/usr/bin/env bash
# Runs on this machine the same checks as .github/workflows/ci.yml, for when GitHub Actions is not
# available. It tests a commit (not the working tree), in throwaway containers without published
# ports, so it can run next to the production stack.
#
#   bash scripts/ci-local.sh                # HEAD
#   bash scripts/ci-local.sh origin/main    # any commit
#
# Only run commits you trust: they execute code on this machine.
set -uo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
sha="$(git -C "$root" rev-parse --verify "${1:-HEAD}^{commit}")" || exit 2
id="todo-ci-$$"
work="$(mktemp -d)"
logs="$work/logs"
mkdir -p "$logs"
image=todo-ci:latest

cleanup() {
  docker ps -aq --filter "label=$id" | xargs -r docker rm -fv >/dev/null 2>&1
  docker rmi "$id-api" "$id-web" "$id-admin" >/dev/null 2>&1
  [ "${failed:-1}" = 0 ] && rm -rf "$work"
}
trap cleanup EXIT

git -C "$root" archive --format=tar "$sha" > "$work/repo.tar"
mkdir "$work/repo" && tar -xf "$work/repo.tar" -C "$work/repo"
echo "CI of ${sha::7} (logs: $logs)"
docker build -q -t "$image" "$work/repo/docker/ci" >/dev/null || exit 1

# A database whose network namespace the job shares: 127.0.0.1 is private to each job.
start_db() {
  docker run -d --label "$id" --name "$id-$1-db" --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_USER=todo -e POSTGRES_PASSWORD=todo_dev_password -e POSTGRES_DB=todo \
    postgres:16 >/dev/null
  for _ in $(seq 60); do
    docker exec "$id-$1-db" pg_isready -q -h 127.0.0.1 -U todo && return
    sleep 1
  done
  return 1
}

# in_job <name> <commands>: fresh copy of the commit, dependencies from the shared store.
in_job() {
  start_db "$1" || return 1
  docker run --rm --label "$id" --network "container:$id-$1-db" --ipc=host --memory 5g --cpus 4 \
    -v "$work/repo.tar:/repo.tar:ro" -v todo-ci-pnpm:/pnpm-store \
    -e DATABASE_URL=postgres://todo:todo_dev_password@localhost:5432/todo \
    -e DATA_ENCRYPTION_KEY="$(printf 'dev-only-data-key-not-a-secret!!' | base64)" \
    "$image" bash -euc "tar -xf /repo.tar; pnpm install --frozen-lockfile --prefer-offline; $2"
}

check() { in_job check 'pnpm lint; pnpm build; pnpm test'; }
mobile() { in_job mobile 'pnpm --filter @todo/shared build; pnpm --filter @todo/mobile export:android'; }
e2e() {
  in_job e2e 'pnpm --filter @todo/shared build
    # Both engines always run, so one failure does not hide the other.
    result=0
    pnpm e2e --workers=2 --project=web-desktop --project=admin-desktop || result=1
    pnpm e2e --workers=2 --project=web-mobile-webkit || result=1
    exit $result'
}
images() {
  (cd "$work/repo" && bash tests/delivery-check.sh) || return 1
  local app
  for app in api web admin; do
    docker build -f "$work/repo/apps/$app/Dockerfile" -t "$id-$app" "$work/repo" || return 1
  done
}

failed=0
report() {
  if [ "$2" = 0 ]; then echo "ok    $1"; else
    echo "FAIL  $1"
    tail -n 40 "$logs/$1.log"
    failed=1
  fi
}

# Two at a time: the machine also serves production.
for pair in "check images" "e2e mobile"; do
  read -r a b <<< "$pair"
  "$a" > "$logs/$a.log" 2>&1 & pa=$!
  "$b" > "$logs/$b.log" 2>&1 & pb=$!
  wait "$pa"; report "$a" $?
  wait "$pb"; report "$b" $?
done

[ "$failed" = 0 ] && echo "CI ok: ${sha::7}" || echo "CI failed: ${sha::7} (logs kept in $logs)"
exit "$failed"
