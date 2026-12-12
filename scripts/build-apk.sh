#!/usr/bin/env bash
# Builds the signed Android APK of apps/mobile on this machine with Docker (no Expo account,
# no cloud). Output: dist/mobile/todo-<version>.apk. No server is baked in: the app asks the
# user for theirs on first launch.
#
#   bash scripts/build-apk.sh
#   bash scripts/build-apk.sh --release            # also publish it as GitHub Release mobile-v<version>
#
# The release key lives outside the repo, in ${TODO_ANDROID_KEY_DIR:-~/.config/todo-app/android}:
# it is created on the first run. Back it up: an APK signed with another key cannot update the
# installed app (you would have to uninstall it, losing its local data).
set -euo pipefail

release=0
case "${1:-}" in
  '') ;;
  --release) release=1 ;;
  *) echo "usage: bash scripts/build-apk.sh [--release]" >&2; exit 2 ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
key_dir="${TODO_ANDROID_KEY_DIR:-$HOME/.config/todo-app/android}"
image="todo-android-build:latest"
out="$root/dist/mobile"

command -v docker >/dev/null || { echo "docker is required" >&2; exit 1; }
[ "$release" = 0 ] || bash "$root/scripts/publish-apk-release.sh" --check
docker build -q -t "$image" -f "$root/docker/android/Dockerfile" "$root" >/dev/null

mkdir -p "$out" "$key_dir"
chmod 700 "$key_dir"
if [ ! -f "$key_dir/release.keystore" ]; then
  umask 077
  password="$(openssl rand -hex 24)"
  printf 'KEYSTORE_PASSWORD=%s\nKEY_ALIAS=todo\n' "$password" > "$key_dir/keystore.env"
  docker run --rm --user "$(id -u):$(id -g)" -v "$key_dir:/keystore" --env-file "$key_dir/keystore.env" \
    --entrypoint sh "$image" -c 'keytool -genkeypair -noprompt -storetype PKCS12 \
      -keystore /keystore/release.keystore -alias "$KEY_ALIAS" -keyalg RSA -keysize 4096 \
      -validity 10000 -storepass "$KEYSTORE_PASSWORD" -keypass "$KEYSTORE_PASSWORD" \
      -dname "CN=Mis tareas, O=todo-app"' >/dev/null
  chmod 600 "$key_dir/release.keystore" "$key_dir/keystore.env"
  echo "Created the release key in $key_dir (back it up off this machine)."
fi

# Repo checked for new versions (empty disables it); forwarded only when set.
update_env=()
if [ "${MOBILE_UPDATES_REPO+set}" = set ]; then update_env=(-e MOBILE_UPDATES_REPO); fi

# Tracked and new (not ignored) files only: no .env, no node_modules, no local build output.
cd "$root"
git ls-files -z --cached --others --exclude-standard \
  | tar --null -T - -c \
  | docker run --rm -i --user "$(id -u):$(id -g)" \
      -v todo-android-sdk:/opt/android-sdk \
      -v todo-android-gradle:/cache/gradle -v todo-android-pnpm:/cache/pnpm \
      -v "$key_dir:/keystore:ro" -v "$out:/out" \
      --env-file "$key_dir/keystore.env" "${update_env[@]}" \
      "$image"

if [ "$release" = 1 ]; then
  bash "$root/scripts/publish-apk-release.sh"
fi
