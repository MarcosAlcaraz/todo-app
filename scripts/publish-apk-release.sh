#!/usr/bin/env bash
# Publishes an already built APK (dist/mobile/todo-<version>.apk) as a GitHub Release tagged
# mobile-v<version>, with its SHA-256. Called by `bash scripts/build-apk.sh --release`
# (first with --check, before building).
#
# Guards, so a release always matches published code: clean tree, on main, HEAD pushed to
# origin/main, and the tag must not exist yet (bump "version" in apps/mobile/package.json first;
# app.config.ts derives the Android versionCode from it).
# RELEASE_REPO=owner/name publishes to another repo (e.g. a public mirror of this one); the release
# then points at that repo's main. The signing key never leaves this machine: only the APK is uploaded.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

command -v gh >/dev/null || { echo "gh (GitHub CLI) is required" >&2; exit 1; }
version="$(node -p "require('./apps/mobile/package.json').version")"
tag="mobile-v$version"
apk="dist/mobile/todo-$version.apk"
own_repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
repo="${RELEASE_REPO:-$own_repo}"

fail() { echo "release: $*" >&2; exit 1; }

[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "uncommitted changes"
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || fail "releases are cut from main"
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || fail "HEAD is not origin/main (pull or push first)"
if gh release view "$tag" -R "$repo" >/dev/null 2>&1 \
  || gh api "repos/$repo/git/ref/tags/$tag" >/dev/null 2>&1; then
  fail "$tag already exists in $repo: bump the app version first"
fi
# --check: only the guards above, so build-apk.sh --release fails before a long build.
[ "${1:-}" = --check ] && { echo "release: $tag can be published to $repo"; exit 0; }
[ -f "$apk" ] || fail "$apk not found: build it first (bash scripts/build-apk.sh)"

checksum="$(sha256sum "$apk" | cut -d' ' -f1)"
printf '%s  %s\n' "$checksum" "$(basename "$apk")" > "$apk.sha256"
previous="$(gh release list -R "$repo" --limit 100 --json tagName -q '.[].tagName' | grep '^mobile-v' | head -n1 || true)"
# Same repo: the exact commit. Another repo: its main (this commit's SHA does not exist there).
if [ "$repo" = "$own_repo" ]; then target="$(git rev-parse HEAD)"; else target=main; fi

notes="$(cat <<EOF
App Android **v$version** (React Native + Expo).

Instalar: descarga \`$(basename "$apk")\` en el teléfono y ábrelo (Android pide permitir instalar apps de esa fuente). Al abrirla, escribe la dirección de tu servidor.
Actualizar: instala el APK nuevo encima del anterior; se conservan tu servidor y tu sesión.

SHA-256: \`$checksum\`
EOF
)"

gh release create "$tag" "$apk" "$apk.sha256" -R "$repo" \
  --target "$target" \
  --title "App Android v$version" \
  --notes "$notes" \
  --generate-notes ${previous:+--notes-start-tag "$previous"}

echo "Published $tag: $(gh release view "$tag" -R "$repo" --json url -q .url)"
