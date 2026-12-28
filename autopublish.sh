#!/bin/bash
# Runs by itself each time LAMP starts (from start.js). What happened is in autopublish.log.
# 1. Commits any changes and pushes the branch.
# 2. If this version (package.json) has no GitHub Release yet, tags it and creates the Release from the top CHANGELOG entry.
# It never overwrites anything on GitHub and never force-pushes.
# Switch off: `touch ~/.lamp-no-autopublish` (everything) or `touch ~/.lamp-no-autorelease` (releases only).
cd "$(dirname "$0")" || exit 0
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" GIT_TERMINAL_PROMPT=0
say() { echo "$(date '+%H:%M:%S') $1"; }
tell() { command -v osascript >/dev/null 2>&1 && osascript -e "display notification \"$1\" with title \"LAMP\"" >/dev/null 2>&1; }

[ -n "${CLAUDECODE:-}${LAMP_NO_AUTOPUBLISH:-}" ] && { say "Auto-publish skipped (started by Claude Code or a test)."; exit 0; }
[ -f "$HOME/.lamp-no-autopublish" ] && { say "Auto-publish is switched off (~/.lamp-no-autopublish)."; exit 0; }
[ -e .git ] || { say "Not a Git repository; nothing to publish."; exit 0; }
[ -f .gitignore ] || { say "No .gitignore, so nothing was published (it keeps personal files out)."; exit 0; }
git --version >/dev/null 2>&1 || { say "Git is not available."; exit 0; }
git remote get-url origin >/dev/null 2>&1 || { say "No GitHub remote (origin) set up."; exit 0; }
BRANCH=$(git symbolic-ref -q --short HEAD) || { say "No branch is checked out."; exit 0; }
# Only the project owner's Mac publishes: anyone else who clones LAMP is left alone
OWNER=bentoo345
if [ "$(gh api user -q .login 2>/dev/null | tr '[:upper:]' '[:lower:]')" != "$OWNER" ]; then
  say "Auto-publish is for the project owner only (gh is not signed in as $OWNER, or there is no internet)."
  git remote get-url origin 2>/dev/null | grep -qi "$OWNER/" && tell "Nothing was released. Run 'gh auth login' in Terminal."
  exit 0
fi
V=$(node -p "require('./package.json').version" 2>/dev/null || echo "?")
T="v$V"

# Push with the GitHub tool's sign-in when there is one (plain git often has no saved login), else plain git
GH_OK=0; command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1 && GH_OK=1
gpush() { if [ "$GH_OK" = 1 ] && git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push "$@" 2>&1; then return 0; fi; git push "$@" 2>&1; }

if ! git fetch -q origin 2>/dev/null; then say "Could not reach GitHub (offline?). Will try next time."; exit 0; fi
if git rev-parse -q --verify "refs/remotes/origin/$BRANCH" >/dev/null && ! git merge-base --is-ancestor "origin/$BRANCH" HEAD; then
  say "GitHub has changes this Mac does not. Not publishing."; tell "GitHub has newer changes. Click Pull origin in GitHub Desktop."; exit 0
fi

# the top CHANGELOG entry, when it belongs to this version (used for the commit and the Release)
HEAD1=$(grep -m1 '^## ' CHANGELOG.md 2>/dev/null); NOTES=""; SUMMARY=""
case "$HEAD1" in "## $T "*) NOTES=$(awk '/^---/{exit} /^## /{n++; next} n==1 && NF' CHANGELOG.md); SUMMARY=$(printf '%s\n' "$NOTES" | head -1 | sed 's/^- //');; esac

git add -A
# safety net: personal data must never be committed, even if .gitignore is edited by mistake
BAD=$(git diff --cached --name-only | grep -Ei '(\.(db|db-wal|db-shm|pdf|pptx?|potx|mp4|m4v|mov|webm|zip|pem|key|fntdata)$|(^|/)\.env|-media/|-fonts/)')
if [ -n "$BAD" ]; then git reset -q; say "Refused: personal files would be published:"; echo "$BAD"; tell "Auto-publish stopped: personal files were about to be committed. See autopublish.log."; exit 0; fi

if ! git diff --cached --quiet; then
  N=$(git diff --cached --name-only | wc -l | tr -d ' ')
  if [ -n "$SUMMARY" ] && ! git rev-parse -q --verify "refs/tags/$T" >/dev/null; then MSG="$T: $SUMMARY"; BODY="$NOTES"; else MSG="$T: auto-save on launch"; BODY="$N file(s) changed. Saved automatically when LAMP started."; fi
  git commit -q -m "$MSG" -m "$BODY" || { say "Commit failed (is your Git name and email set?)."; exit 0; }
  say "Committed $N file(s)."
fi

AHEAD=$(git rev-list --count "origin/$BRANCH..HEAD" 2>/dev/null || echo 1)
if [ "$AHEAD" != "0" ]; then
  if gpush -q origin "$BRANCH"; then say "Published to GitHub ($BRANCH)."; else say "Push failed (see above). Is this Mac signed in to GitHub? Run: gh auth login"; tell "Could not publish to GitHub. See autopublish.log."; exit 0; fi
else say "Already up to date on GitHub."; fi

# ---- the Release for this version
[ -f "$HOME/.lamp-no-autorelease" ] && { say "Releases are switched off (~/.lamp-no-autorelease)."; exit 0; }
[ -n "$NOTES" ] || { say "No release: the top entry of CHANGELOG.md is not $T."; exit 0; }
[ "$GH_OK" = 1 ] || { say "No release made: the GitHub tool 'gh' is missing or not signed in. Run: brew install gh && gh auth login"; tell "No GitHub release yet: run 'gh auth login' in Terminal."; exit 0; }
if gh release view "$T" >/dev/null 2>&1; then say "$T is already released."; exit 0; fi
if ! git rev-parse -q --verify "refs/tags/$T" >/dev/null; then
  git tag -a "$T" -m "$NOTES" -m "To install: download 'Source code (zip)' below, unzip it and double-click start.command (needs Node.js 20 or newer)." || { say "Could not create the tag $T."; exit 0; }
fi
gpush -q origin "refs/tags/$T" || { say "Could not push the tag $T (see above)."; exit 0; }
if gh release create "$T" --title "$T" --notes-from-tag --latest --verify-tag; then say "Released $T on GitHub."; tell "$T is released on GitHub."; else say "The release was not created (see above). It will be tried again next start."; tell "GitHub release failed. See autopublish.log."; fi
exit 0
