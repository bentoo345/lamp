# Moving to Claude Pro and Claude Code

Checked against Anthropic's documentation on 28 December 2026. If a screen looks different, trust the screen and the [official setup page](https://code.claude.com/docs/en/setup).

## 1. Back up first (10 minutes)
Copy these somewhere safe (a password manager or an encrypted drive, **not** GitHub):
- `~/.tauri/lamp.key` and `~/.tauri/lamp.key.pub`: without them installed copies can never update again. (In Finder: Go > Go to Folder > `~/.tauri`.)
- Your Google `client_secret….json` (in Downloads or Desktop).
- `~/Library/Application Support/LAMP`: your whole library. Quit LAMP first.

## 2. Put v2.5.1 into your repository and release it
```
cd ~/Downloads/LAMP_Project
rm -rf /tmp/lamp-update
unzip -q ~/Downloads/lamp-v2.5.1.zip -d /tmp/lamp-update
rsync -a --delete --exclude .git --exclude node_modules --exclude package-lock.json --exclude public/deckcraft /tmp/lamp-update/lamp/ lamp/
cd lamp && ./mac-release.command
```
This is the last time you need a zip.

## 3. Set up Claude Code
Upgrade at [claude.ai/upgrade](https://claude.ai/upgrade), then pick one:

**Easiest: the Claude desktop app.** Install it, sign in with your Pro account, open the **Code** tab and choose the folder `~/Downloads/LAMP_Project/lamp`.

**Or Terminal:**
```
curl -fsSL https://claude.ai/install.sh | bash
cd ~/Downloads/LAMP_Project/lamp
claude
```
Sign in with your Claude account when the browser opens. Don't add an API key or Console login: that is billed separately from Pro.

## 4. Your first message (copy and paste)
```
Read CLAUDE.md and HANDOFF.md. Don't change anything yet.
Then run npm install, npm test and npm run deckcraft, set up and run npm run test:editor,
and tell me in plain English: what state the project is in, anything that fails,
and what you would do first. Do not commit, push or release.
```

## 5. Everyday use
Describe what you see, what you expected, and attach a screenshot. For example:
```
Bug: in <screen>, when I <do this>, <this happens>. I expected <that>.
Reproduce it first, then fix it. Tell me what to test. Don't release.
```
```
Feature: I want <what> so that <why>. Show me your plan before writing code.
```
When you are happy:
```
I've tested it and it works. Bump the version, update CHANGELOG, HANDOFF and README, and commit.
```
Then double-click `mac-release.command` yourself.

To try a change before releasing, ask Claude to start LAMP, or run:
```
LAMP_NO_AUTOPUBLISH=1 npm start
```
(Plain `npm start` or `start.command` from this folder still publishes by itself. To switch that off for good: `touch ~/.lamp-no-autopublish`.)

## 6. Making Pro last
- Pro has a five-hour session limit and a weekly limit, **shared** between Claude chat and Claude Code. `/status` shows where you are.
- One task per session, then `/clear`. Long chats cost more.
- Name the screen or file and paste the exact error text.
- Ask for a plan before big changes, so a wrong turn is cheap.
- If offered extra usage or API credits, decline unless you want to pay more.

## 7. If something goes wrong
- "Undo the changes you just made" before you commit; GitHub Desktop can also discard them.
- Claude Code asks before running commands. Read anything containing `push`, `release`, `delete` or `rm`.
- Installed copies of LAMP are unaffected until you release.
