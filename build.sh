#!/bin/bash
# Build Foyer.app.   ./build.sh          -> dist.noindex/mac-arm64/Foyer.app
#                    ./build.sh install  -> also copy to /Applications and open it
#                    ./build.sh dev      -> run from source
#                    ./build.sh scan     -> print what Foyer finds on this Mac, then quit
#                    ./build.sh dmg      -> also make a .dmg for a GitHub release
set -euo pipefail
cd "$(dirname "$0")"

[ -d node_modules ] || npm install

case "${1:-}" in
  dev)  exec npx electron . "${@:2}" ;;
  scan) FOYER_SMOKE=100 npx electron . 2>/dev/null | sed -n '/^{/,$p'; exit 0 ;;
esac

for f in src/main/*.js src/main/scanners/*.js src/ui/app.js; do node --check "$f"; done

mkdir -p build
swift tools/make-icon.swift build/icon.iconset
iconutil -c icns build/icon.iconset -o build/icon.icns

rm -rf dist.noindex   # .noindex keeps Spotlight from listing a second Foyer
npx electron-builder --mac dir --arm64
APP="dist.noindex/mac-arm64/Foyer.app"
codesign --force --deep --sign - "$APP"
echo "Built $APP"

if [ "${1:-}" = "install" ]; then
  osascript -e 'quit app "Foyer"' 2>/dev/null || true
  sleep 1
  rm -rf /Applications/Foyer.app
  cp -R "$APP" /Applications/
  open /Applications/Foyer.app
  echo "Installed /Applications/Foyer.app"
fi

if [ "${1:-}" = "dmg" ]; then
  VER=$(node -p "require('./package.json').version")
  DMG="dist.noindex/Foyer-$VER-arm64.dmg"
  rm -f "$DMG"
  hdiutil create -volname Foyer -srcfolder "$APP" -ov -format UDZO "$DMG" >/dev/null
  echo "Built $DMG"
fi
