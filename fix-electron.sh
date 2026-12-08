#!/bin/bash
# Repairs Electron after "npm install" on this Mac
cd "$(dirname "$0")"
D=node_modules/electron
ok() { [ -f "$D/path.txt" ] && [ -d "$D/dist/Electron.app/Contents/Frameworks" ]; }
if ok; then echo "Electron looks fine."; exit 0; fi
V=$(node -p "require('./$D/package.json').version")
echo "Repairing Electron $V ..."
ZIP=$(find ~/Library/Caches/electron -name "electron-v$V-darwin-arm64.zip" 2>/dev/null | head -1)
if [ -z "$ZIP" ]; then
  echo "No cached download found, trying to download it ..."
  node "$D/install.js" || true
  ZIP=$(find ~/Library/Caches/electron -name "electron-v$V-darwin-arm64.zip" 2>/dev/null | head -1)
fi
if [ -z "$ZIP" ]; then echo "Could not find or download Electron $V. Please paste this output to Claude."; exit 1; fi
rm -rf "$D/dist" && mkdir -p "$D/dist"
ditto -x -k "$ZIP" "$D/dist"
printf 'Electron.app/Contents/MacOS/Electron' > "$D/path.txt"
xattr -cr "$D/dist"
if ok; then echo "Electron repaired."; else echo "Still incomplete. Please paste this output to Claude."; exit 1; fi
