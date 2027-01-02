#!/bin/bash
# Double-click to release: publishes this version (GitHub builds Windows and Linux),
# then builds the Mac downloads on this Mac and adds them to the release.
# Intel Macs are built too if Rosetta is installed.
set -euo pipefail
cd "$(dirname "$0")"
# Apple's build tools fail if this runs in Intel (Rosetta) mode
[ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ] && exec arch -arm64 /bin/bash "./$(basename "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
REPO=bentoo345/lamp
xcode-select -p >/dev/null 2>&1 || { xcode-select --install; echo "Finish that installer, then run this again."; exit 1; }
[ -f "$HOME/.cargo/env" ] || curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
[ -f "$HOME/.tauri/lamp.key" ] || { echo "Missing ~/.tauri/lamp.key"; exit 1; }
# True if the release already holds this exact file (GitHub sometimes reports an error after a file has arrived whole)
arrived() {
  local sum; sum=$(shasum -a 256 "$1" | cut -d' ' -f1)
  [ -n "$sum" ] && gh release view "$TAG" -R "$REPO" --json assets -q ".assets[] | select(.name==\"$(basename "$1")\" and .state==\"uploaded\") | .digest" | grep -qx "sha256:$sum"
}
# Uploads one file at a time; if GitHub reports an error, checks whether the file arrived, and if not removes that copy and tries again
upload() {
  local f rid aid try
  for f in "$@"; do
    for try in 1 2 3; do
      gh release upload "$TAG" -R "$REPO" "$f" --clobber && continue 2
      sleep "${RETRY_WAIT:-5}"
      arrived "$f" && { echo "$(basename "$f") arrived whole; carrying on."; continue 2; }
      rid=$(gh api "repos/$REPO/releases/tags/$TAG" -q .id) || continue
      for aid in $(gh api --paginate "repos/$REPO/releases/$rid/assets" -q ".[] | select(.name==\"$(basename "$f")\") | .id"); do
        gh api -X DELETE "repos/$REPO/releases/assets/$aid" || true
      done
    done
    echo "Could not upload $(basename "$f"). Run this again to finish the release."; return 1
  done
}
# Google's values may be kept in .env (never committed) instead of the file Google gives
envget() { [ -f .env ] && sed -n "s/^$1=//p" .env | tail -1 | tr -d '"\r' || true; }
GID=$(envget GOOGLE_CLIENT_ID); GSECRET=$(envget GOOGLE_CLIENT_SECRET)
TAG="v$(node -p "require('./package.json').version")"
gh release view "$TAG" -R "$REPO" >/dev/null 2>&1 || ./publish.command </dev/null || true
gh release view "$TAG" -R "$REPO" >/dev/null 2>&1 || { echo "$TAG is not released yet; see the message above."; exit 1; }
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT

# The official Node, because it gets packed into the app (a Homebrew Node would not run on other Macs)
ORIGPATH=$PATH
CPUS=aarch64; arch -x86_64 /usr/bin/true 2>/dev/null && CPUS="aarch64 x86_64"
for CPU in $CPUS; do
ARCH=arm64; [ "$CPU" = x86_64 ] && ARCH=x64
rustup target add "$CPU-apple-darwin"
rm -rf "$WORK/src"; export PATH=$ORIGPATH; cd "$WORK"
git clone -q --depth 1 --branch "$TAG" "https://github.com/$REPO.git" "$WORK/src"
BASE=https://nodejs.org/dist/latest-v22.x
get_node() {   # downloads the official Node for arm64 or x64 and prints its folder
  local name; name=$(curl -fsSL $BASE/SHASUMS256.txt | grep -o "node-v[0-9.]*-darwin-$1.tar.gz" | head -1)
  curl -fsSL "$BASE/$name" -o "$WORK/$name"
  (cd "$WORK" && curl -fsSL $BASE/SHASUMS256.txt | grep " $name\$" | shasum -a 256 -c - >&2) || { echo "Node did not arrive as nodejs.org made it." >&2; return 1; }
  tar xzf "$WORK/$name" -C "$WORK"; echo "$WORK/${name%.tar.gz}"
}
TOOLS=$(get_node arm64)          # runs the build
PACKED=$(get_node "$ARCH")       # goes inside the app
export PATH="$TOOLS/bin:$PATH" LAMP_NODE="$PACKED/bin/node" LAMP_ARCH="$ARCH"

cd "$WORK/src"
JSON=$(find "$HOME/Downloads" "$HOME/Desktop" -name 'client_secret*.json' 2>/dev/null | head -1)
if [ -n "$GID" ] && [ -n "$GSECRET" ]; then ID=$GID; SECRET=$GSECRET
elif [ -n "$JSON" ]; then
  ID=$(node -p 'require(process.argv[1]).installed.client_id' "$JSON")
  SECRET=$(node -p 'require(process.argv[1]).installed.client_secret' "$JSON")
else
  read -r -p "Google client ID: " ID
  read -r -s -p "Google client secret (hidden): " SECRET; echo
fi
[[ "$ID" == *.apps.googleusercontent.com && -n "$SECRET" ]] || { echo "Google values are missing or wrong."; exit 1; }
printf '{"clientId":"%s","clientSecret":"%s"}\n' "$ID" "$SECRET" > google-client.json

printf '{"bundle":{"createUpdaterArtifacts":true},"plugins":{"updater":{"pubkey":"%s"}}}' "$(cat "$HOME/.tauri/lamp.key.pub")" > src-tauri/updater.json
export TAURI_SIGNING_PRIVATE_KEY="$(cat "$HOME/.tauri/lamp.key")" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" CI=true
npm ci --ignore-scripts
export RUSTFLAGS="--remap-path-prefix=$HOME=/build --remap-path-prefix=$WORK=/build"   # this Mac's user name stays out of the app
npm run dist -- --target "$CPU-apple-darwin" --config src-tauri/updater.json

cd "src-tauri/target/$CPU-apple-darwin/release/bundle"
PACK="LAMP_darwin-$CPU.app.tar.gz"
cp macos/LAMP.app.tar.gz "$PACK"; cp macos/LAMP.app.tar.gz.sig "$PACK.sig"
for D in dmg/*.dmg; do hdiutil convert "$D" -quiet -format ULMO -o "$WORK/small.dmg" && mv "$WORK/small.dmg" "$D" || rm -f "$WORK/small.dmg"; done   # the same disk image, packed tighter
upload dmg/*.dmg "$PACK" "$PACK.sig"

# Add this Mac build to latest.json, keeping the Windows and Linux entries
gh release download "$TAG" -R "$REPO" -p latest.json --clobber 2>/dev/null || echo '{"platforms":{}}' > latest.json
node -e '
const fs = require("fs"), [tag, cpu, file, repo] = process.argv.slice(1);
const j = JSON.parse(fs.readFileSync("latest.json"));
j.version = tag.slice(1);
j.platforms["darwin-" + cpu] = { signature: fs.readFileSync(file + ".sig", "utf8"), url: `https://github.com/${repo}/releases/download/${tag}/${file}` };
fs.writeFileSync("latest.json", JSON.stringify(j));' "$TAG" "$CPU" "$PACK" "$REPO"
upload latest.json
echo "Added the $CPU Mac download."
done
REPO="$REPO" node "$WORK/src/scripts/release.js" label "$TAG" || true   # readable names beside the files
echo "Done: the Mac downloads are on the $TAG release."
