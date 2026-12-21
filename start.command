#!/bin/bash
# Double-click to start LAMP. Installs on first run.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  osascript -e 'display dialog "LAMP needs Node.js. Install the LTS version from nodejs.org, then double-click start.command again." buttons {"OK"} with icon caution' >/dev/null 2>&1
  open "https://nodejs.org"; exit 1
fi
node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' || { echo "LAMP needs a newer Node.js. Install the LTS version from nodejs.org, then try again."; read -p "Press Return to close"; exit 1; }
# install on first run, and again if an earlier install was interrupted
missing=0; for m in electron better-sqlite3 pdfjs-dist qrcode ws; do [ -f "node_modules/$m/package.json" ] || missing=1; done
if [ $missing = 1 ]; then echo "Installing (a few minutes)..."; npm install || { echo "Install failed. Please send the messages above to Claude."; read -p "Press Return to close"; exit 1; }; fi
bash ./fix-electron.sh || echo "Electron repair failed. You can still run 'npm run web' for the browser version."
npm start
echo; read -p "LAMP has closed. Press Return to close this window."
