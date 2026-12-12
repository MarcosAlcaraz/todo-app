#!/usr/bin/env bash
# AC-70.1.3: encrypted, dated backup that needs the key, restores with it and keeps only 10.
# Uses a disposable postgres:16 container and the real docker/backup image.
set -euo pipefail
cd "$(dirname "$0")/.."

suffix="$$"
net="todo-backup-test-$suffix"
db="todo-backup-db-$suffix"
vol="todo-backup-vol-$suffix"
image="todo-backup-test:$suffix"
key="test-key-$(openssl rand -hex 8)"
export PGPASSWORD="pw-$(openssl rand -hex 8)"

cleanup() {
  docker rm -f "$db" >/dev/null 2>&1 || true
  docker volume rm -f "$vol" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  docker rmi -f "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

docker build -q -f docker/backup/Dockerfile -t "$image" . >/dev/null
[ "$(docker image inspect -f '{{.Config.User}}' "$image")" != "root" ] || fail "backup image runs as root"

docker network create "$net" >/dev/null
docker run -d --name "$db" --network "$net" -e POSTGRES_PASSWORD="$PGPASSWORD" -e POSTGRES_USER=todo \
  -e POSTGRES_DB=todo postgres:16 >/dev/null
for _ in $(seq 1 40); do
  docker exec "$db" pg_isready -U todo -d todo >/dev/null 2>&1 && break
  sleep 1
done
sql() { docker exec -e PGPASSWORD="$PGPASSWORD" "$db" psql -U todo -d "${2:-todo}" -tAc "$1"; }
# pg_isready can answer during the init restart; wait until a query works.
for _ in $(seq 1 40); do sql 'select 1' >/dev/null 2>&1 && break; sleep 1; done

sql "create table notes(id int primary key, body text)" >/dev/null
sql "insert into notes values (1, 'hola respaldo')" >/dev/null

run() { # run <image args...> with the db connection and the backup volume
  docker run --rm --network "$net" -v "$vol:/backups" \
    -e PGHOST="$db" -e PGUSER=todo -e PGPASSWORD="$PGPASSWORD" -e PGDATABASE=todo \
    -e BACKUP_ENCRYPTION_KEY="${KEY:-$key}" -e BACKUP_STAMP="${STAMP:-}" "$@"
}

# 1. one backup: dated name, encrypted (not gzip), not readable without the key
STAMP=20260101-030000 run "$image" once >/dev/null
file="/backups/todo-20260101-030000.sql.gz.enc"
run --entrypoint test "$image" -f "$file" || fail "backup file missing: $file"
magic="$(run --entrypoint head "$image" -c 8 "$file")"
[ "$magic" = "Salted__" ] || fail "backup is not openssl-encrypted (magic: $magic)"

if KEY="wrong-key" run --entrypoint restore-backup.sh -e PGDATABASE=todo "$image" "$file" >/dev/null 2>&1; then
  fail "backup restored with a wrong key"
fi

# 2. restore with the right key into a fresh database
sql "create database restored" postgres >/dev/null
run --entrypoint restore-backup.sh -e PGDATABASE=restored "$image" "$file" >/dev/null
[ "$(sql 'select body from notes where id = 1' restored)" = "hola respaldo" ] || fail "restored data differs"

# 2b. restore over a newer schema (an extra table with a FK) replaces everything; a wrong key
#     leaves the database untouched.
sql "create table extra (id int primary key, note_id int references notes(id))" restored >/dev/null
sql "update notes set body = 'cambiado' where id = 1" restored >/dev/null
if KEY="wrong-key" run --entrypoint restore-backup.sh -e PGDATABASE=restored "$image" "$file" >/dev/null 2>&1; then
  fail "restore with a wrong key succeeded"
fi
[ "$(sql 'select body from notes where id = 1' restored)" = "cambiado" ] || fail "failed restore changed data"
run --entrypoint restore-backup.sh -e PGDATABASE=restored "$image" "$file" >/dev/null 2>&1
[ "$(sql 'select body from notes where id = 1' restored)" = "hola respaldo" ] || fail "restore over newer schema failed"
[ "$(sql "select count(*) from information_schema.tables where table_name = 'extra'" restored)" = 0 ] \
  || fail "restore left tables that are not in the backup"

# 3. retention: 15 more runs leave exactly 10, the newest ones
for i in $(seq 2 16); do
  STAMP="202601$(printf '%02d' "$i")-030000" run "$image" once >/dev/null
done
count="$(run --entrypoint sh "$image" -c 'ls -1 /backups/todo-*.sql.gz.enc | wc -l' | tr -d ' \r')"
[ "$count" = 10 ] || fail "expected 10 backups, found $count"
run --entrypoint test "$image" ! -e /backups/todo-20260101-030000.sql.gz.enc || fail "oldest backup was not removed"
run --entrypoint test "$image" -e /backups/todo-20260116-030000.sql.gz.enc || fail "newest backup is missing"

echo "backup OK"
