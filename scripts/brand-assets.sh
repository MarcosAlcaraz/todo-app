#!/usr/bin/env bash
# Regenerates every raster icon from the SVGs in packages/shared/brand/ (change brand-identity).
# Needs ImageMagick (`convert`). The PNGs are committed, so this only runs after editing the logo.
set -euo pipefail
cd "$(dirname "$0")/.."
src=packages/shared/brand
web=apps/web/public/icons
admin=apps/admin/public
mobile=apps/mobile/assets
mkdir -p "$web" "$admin" "$mobile"

png() { # <svg> <size> <out>
  convert -background none -density 600 "$1" -resize "$2x$2" -depth 8 -strip "$3"
}

png "$src/icon.svg" 192 "$web/icon-192.png"
png "$src/icon.svg" 512 "$web/icon-512.png"
png "$src/icon.svg" 180 "$web/apple-touch-icon.png"
png "$src/maskable.svg" 512 "$web/icon-maskable-512.png"
cp "$src/favicon.svg" "$web/favicon.svg"
cp "$src/favicon.svg" "$admin/favicon.svg"

png "$src/icon.svg" 1024 "$mobile/icon.png"
png "$src/foreground-white.svg" 1024 "$mobile/adaptive-foreground.png"
png "$src/foreground-mono.svg" 1024 "$mobile/adaptive-monochrome.png"
png "$src/notification.svg" 96 "$mobile/notification-icon.png"
echo "brand assets regenerated"
