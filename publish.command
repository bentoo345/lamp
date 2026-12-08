#!/bin/bash
# Double-click once a version is tested: commits everything and tags it. It does not push.
cd "$(dirname "$0")" || exit 1
finish() { echo; read -r -p "Press Return to close this window."; exit "$1"; }
fail() { echo "$1"; finish 1; }
git --version >/dev/null 2>&1 || fail "Git is not available. Run 'xcode-select --install' in Terminal, then try again."
[ -e .git ] || fail "This folder is not a Git repository yet. Add it in GitHub Desktop first."
V="v$(node -p "require('./package.json').version")" || fail "Could not read the version from package.json."
head1=$(grep -m1 '^## ' CHANGELOG.md)
case "$head1" in "## $V "*) ;; *) fail "The top CHANGELOG.md entry is '$head1', but package.json says $V." ;; esac
git rev-parse -q --verify "refs/tags/$V" >/dev/null && fail "$V has already been published."
NOTES=$(awk '/^---/{exit} /^## /{n++; next} n==1 && NF' CHANGELOG.md)
SUMMARY=$(printf '%s\n' "$NOTES" | head -1 | sed 's/^- //')
git add -A || fail "Could not stage the files."
if ! git diff --cached --quiet; then git commit -q -m "$V: $SUMMARY" -m "$NOTES" || fail "Commit failed (see above)."; fi
HOWTO="To install: download 'Source code (zip)' below, unzip it and double-click start.command (needs Node.js 20 or newer)."
git tag -a "$V" -m "$NOTES" -m "$HOWTO" || fail "Could not create the tag."
echo "Committed and tagged $V: $SUMMARY"
echo "Next: click 'Push origin' in GitHub Desktop (including tags), then run:"
echo "  gh release create $V --title \"$V\" --notes-from-tag --latest"
finish 0
