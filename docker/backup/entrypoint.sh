#!/bin/sh
# Runs backup.sh every day at 03:00 (container time, UTC). `once` runs it a single time.
set -eu

if [ "${1:-}" = "once" ]; then
  exec /usr/local/bin/backup.sh
fi

echo "backup service started; next runs daily at 03:00 UTC"
while true; do
  now=$(( $(date -u +%-H) * 3600 + $(date -u +%-M) * 60 + $(date -u +%-S) ))
  target=$(( 3 * 3600 ))
  wait=$(( target - now ))
  [ "$wait" -le 0 ] && wait=$(( wait + 86400 ))
  sleep "$wait"
  /usr/local/bin/backup.sh || echo "backup failed" >&2
  sleep 60
done
