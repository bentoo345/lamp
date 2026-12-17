#!/bin/bash
# Runs by itself each time LAMP starts (from start.js): saves the source to GitHub so you never forget.
# It commits any changes and pushes the branch. It never tags, never makes a release (publish.command does that)
# and never overwrites anything on GitHub. To switch it off: touch ~/.lamp-no-autopublish
cd "$(dirname "$0")" || exit 0
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" GIT_TERMINAL_PROMPT=0
say() { echo "$(date '+%H:%M:%S') $1"; }
tell() { command -v osascript >/dev/null 2>&1 && osascript -e "display notification \"$1\" with title \"LAMP\"" >/dev/null 2>&1; }

[ -f "$HOME/.lamp-no-autopublish" ] && { say "Auto-publish is switched off (~/.lamp-no-autopublish)."; exit 0; }
[ -e .git ] || { say "Not a Git repository; nothing to publish."; exit 0; }
[ -f .gitignore ] || { say "No .gitignore, so nothing was published (it keeps personal files out)."; exit 0; }
git --version >/dev/null 2>&1 || { say "Git is not available."; exit 0; }
git remote get-url origin >/dev/null 2>&1 || { say "No GitHub remote (origin) set up."; exit 0; }
BRANCH=$(git symbolic-ref -q --short HEAD) || { say "No branch is checked out."; exit 0; }
V=$(node -p "require('./package.json').version" 2>/dev/null || echo "?")

if ! git fetch -q origin 2>/dev/null; then say "Could not reach GitHub (offline?). Will try next time."; exit 0; fi
if git rev-parse -q --verify "refs/remotes/origin/$BRANCH" >/dev/null && ! git merge-base --is-ancestor "origin/$BRANCH" HEAD; then
  say "GitHub has changes this Mac does not. Not publishing."; tell "GitHub has newer changes. Click Pull origin in GitHub Desktop."; exit 0
fi

git add -A
# safety net: personal data must never be committed, even if .gitignore is edited by mistake
BAD=$(git diff --cached --name-only | grep -Ei '(\.(db|db-wal|db-shm|pdf|pptx?|potx|mp4|m4v|mov|webm|zip|pem|key|fntdata)$|(^|/)\.env|-media/|-fonts/)')
if [ -n "$BAD" ]; then git reset -q; say "Refused: personal files would be published:"; echo "$BAD"; tell "Auto-publish stopped: personal files were about to be committed. See autopublish.log."; exit 0; fi

if ! git diff --cached --quiet; then
  N=$(git diff --cached --name-only | wc -l | tr -d ' ')
  git commit -q -m "v$V: auto-save on launch" -m "$N file(s) changed. Saved automatically when LAMP started." || { say "Commit failed (is your Git name and email set?)."; exit 0; }
  say "Committed $N file(s)."
fi

AHEAD=$(git rev-list --count "origin/$BRANCH..HEAD" 2>/dev/null || echo 1)
if [ "$AHEAD" != "0" ]; then
  if git push -q origin "$BRANCH" 2>&1; then say "Published to GitHub ($BRANCH)."; tell "Source published to GitHub."; else say "Push failed (see above). Will try next time."; tell "Could not publish to GitHub. See autopublish.log."; fi
else say "Already up to date on GitHub."; fi
