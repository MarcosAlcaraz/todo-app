#!/usr/bin/env bash
# Runs inside the Android build image. Input: the repo tarball on stdin; the release keystore at
# /keystore/release.keystore with KEYSTORE_PASSWORD and KEY_ALIAS in the environment.
# Output: /out/todo-<version>.apk, signed with that key.
set -euo pipefail

tar -x -C /build
cd /build
pnpm config set store-dir /cache/pnpm >/dev/null
pnpm install --frozen-lockfile --filter '@todo/mobile...' --filter '@todo/shared' \
  --filter . > /tmp/install.log 2>&1 || { tail -40 /tmp/install.log; exit 1; }
pnpm --filter @todo/shared build

cd apps/mobile
version="$(node -p "require('./package.json').version")"
npx expo prebuild --platform android --clean --no-install

cd android
# arm64 only: every current Android phone; a third of the build time of all four ABIs.
./gradlew assembleRelease --no-daemon --console=plain -PreactNativeArchitectures=arm64-v8a

apksigner="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner"
unsigned="app/build/outputs/apk/release/app-release.apk"
out="/out/todo-${version}.apk"
# Replaces the template's debug signature with the release key (v2/v3 schemes).
# v4 (.idsig, for incremental adb installs) is not needed for a hand-installed APK.
"$apksigner" sign --ks /keystore/release.keystore --ks-key-alias "$KEY_ALIAS" \
  --ks-pass env:KEYSTORE_PASSWORD --key-pass env:KEYSTORE_PASSWORD \
  --v4-signing-enabled false --out "$out" "$unsigned"
"$apksigner" verify --print-certs "$out" | grep -E 'Signer.*certificate (DN|SHA-256 digest)'
echo "APK: $out"
