#!/usr/bin/env bash
# AC-60.2.1: builds the web, serves it with `vite preview` (4173) and checks the manifest and icons.
set -euo pipefail

URL="http://127.0.0.1:4173"
PREVIEW_PID=""
WORK="$(mktemp -d)"
cleanup() {
  if [ -n "$PREVIEW_PID" ]; then kill "$PREVIEW_PID" 2>/dev/null || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

pnpm --filter @todo/web build

pnpm --filter @todo/web preview >"$WORK/preview.log" 2>&1 &
PREVIEW_PID=$!

ready=""
for _ in $(seq 1 30); do
  if curl -fs "$URL/" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if [ -z "$ready" ]; then
  echo "pwa-manifest: preview did not answer at $URL" >&2
  cat "$WORK/preview.log" >&2
  exit 1
fi

curl -fs "$URL/manifest.webmanifest" -o "$WORK/manifest.json"

node - "$WORK/manifest.json" "$URL" <<'NODE'
const fs = require('node:fs');
const [file, base] = process.argv.slice(2);
const m = JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = (msg) => { console.error(`pwa-manifest: ${msg}`); process.exit(1); };
if (!m.name) fail('missing name');
if (!m.start_url) fail('missing start_url');
if (m.display !== 'standalone') fail('display is not standalone');
const sizes = new Set((m.icons ?? []).map((i) => i.sizes));
for (const s of ['192x192', '512x512']) if (!sizes.has(s)) fail(`missing ${s} icon`);
(async () => {
  for (const icon of m.icons) {
    const res = await fetch(new URL(icon.src, base));
    if (res.status !== 200) fail(`${icon.src} answered ${res.status}`);
    if (!(res.headers.get('content-type') ?? '').startsWith('image/png')) fail(`${icon.src} is not image/png`);
  }
  console.log('pwa-manifest: OK');
})();
NODE
