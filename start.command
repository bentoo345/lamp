#!/bin/bash
# Double-click to start Gideon. Installs on first run.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  osascript -e 'display dialog "Gideon needs Node.js. Install the LTS version from nodejs.org, then double-click start.command again." buttons {"OK"} with icon caution' >/dev/null 2>&1
  open "https://nodejs.org"; exit 1
fi
if [ ! -d node_modules ]; then echo "First run: installing (a few minutes)..."; npm install || { echo "Install failed. Please send the messages above to Claude."; read -p "Press Return to close"; exit 1; }; fi
bash ./fix-electron.sh || echo "Electron repair failed. You can still run 'npm run web' for the browser version."
npm start
echo; read -p "Gideon has closed. Press Return to close this window."
