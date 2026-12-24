#!/bin/bash
# Double-click to publish by hand: commits, tags, pushes and publishes the GitHub Release.
# LAMP already does this when it starts (autopublish.sh); use this if that did not happen.
# Safe to run again if a step fails (for example, no internet): it carries on where it stopped.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
finish() { echo; read -r -p "Press Return to close this window."; exit "$1"; }
fail() { echo "$1"; finish 1; }

# Check everything needed before changing anything
git --version >/dev/null 2>&1 || fail "Git is not available. Run 'xcode-select --install' in Terminal, then try again."
[ -e .git ] || fail "This folder is not a Git repository yet. Add it in GitHub Desktop first."
command -v gh >/dev/null 2>&1 || fail "The GitHub tool 'gh' is not installed. Run 'brew install gh' (or get it from cli.github.com)."
gh auth status >/dev/null 2>&1 || fail "You are not signed in to GitHub (or there is no internet). Run 'gh auth login', then try again."
V="v$(node -p "require('./package.json').version")" || fail "Could not read the version from package.json."
head1=$(grep -m1 '^## ' CHANGELOG.md)
case "$head1" in "## $V "*) ;; *) fail "The top CHANGELOG.md entry is '$head1', but package.json says $V." ;; esac
BRANCH=$(git symbolic-ref -q --short HEAD) || fail "No branch is checked out. Choose 'main' in GitHub Desktop."
git fetch -q origin || fail "Could not reach GitHub. Check your internet connection and run this again."
if git rev-parse -q --verify "refs/remotes/origin/$BRANCH" >/dev/null; then
  git merge-base --is-ancestor "origin/$BRANCH" HEAD || fail "GitHub has changes that this Mac does not. Click 'Pull origin' in GitHub Desktop, then run this again."
fi
gh release view "$V" >/dev/null 2>&1 && fail "$V is already released on GitHub (LAMP does this itself when it starts). Nothing to do."

NOTES=$(awk '/^---/{exit} /^## /{n++; next} n==1 && NF' CHANGELOG.md)
SUMMARY=$(printf '%s\n' "$NOTES" | head -1 | sed 's/^- //')
HOWTO="To install: download the file for your computer below (.dmg for Mac, .exe for Windows, .AppImage or .deb for Linux)."

# 1. Commit and tag (skipped if an earlier run already did it)
if git rev-parse -q --verify "refs/tags/$V" >/dev/null; then
  [ "$(git rev-parse "$V^{commit}")" = "$(git rev-parse HEAD)" ] && [ -z "$(git status --porcelain)" ] ||
    fail "The tag $V already exists, but the files have changed since. Give the new changes a new version number."
  echo "$V is already committed and tagged; carrying on."
else
  git add -A || fail "Could not stage the files."
  if ! git diff --cached --quiet; then git commit -q -m "$V: $SUMMARY" -m "$NOTES" || fail "Commit failed (see above)."; fi
  git tag -a "$V" -m "$NOTES" -m "$HOWTO" || fail "Could not create the tag."
  echo "Committed and tagged $V: $SUMMARY"
fi

# 2. Push the commit and the tag together
{ git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -q --atomic origin "$BRANCH" "refs/tags/$V" || git push -q --atomic origin "$BRANCH" "refs/tags/$V"; } || fail "Push failed (see above). Fix the problem and run this again."
echo "Pushed to GitHub."

# 3. Publish the release (GitHub attaches the source code itself)
gh release create "$V" --title "$V" --notes-from-tag --latest --verify-tag || fail "The release was not created (see above). Run this again."
echo "$V is now the latest release."
finish 0
