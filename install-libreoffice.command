#!/bin/bash
# Double-click to install LibreOffice (free). Gideon uses it to turn PowerPoint files into slides that look exactly like the original.
cd "$(dirname "$0")"
if [ -d /Applications/LibreOffice.app ]; then
  echo "LibreOffice is already installed. Opening it once so macOS approves it..."
  open -a LibreOffice
  echo; echo "Close LibreOffice, then import your PowerPoint in Gideon again."
  read -p "Press Return to close this window."; exit 0
fi
if command -v brew >/dev/null 2>&1; then
  echo "Installing LibreOffice with Homebrew (a few minutes)..."
  if brew install --cask libreoffice; then
    open -a LibreOffice
    echo; echo "Installed. LibreOffice has opened once so macOS approves it. Close it, then import your PowerPoint in Gideon again."
    read -p "Press Return to close this window."; exit 0
  fi
  echo "Homebrew could not install it. Opening the download page instead."
fi
if [ "$(uname -m)" = "arm64" ]; then CHIP="Apple Silicon (aarch64)"; else CHIP="Intel (x86-64)"; fi
echo "Opening the LibreOffice download page."
echo "1. Choose macOS, $CHIP (this Mac)."
echo "2. Open the downloaded file and drag LibreOffice into Applications."
echo "3. Open LibreOffice once from Applications (right-click, Open, if macOS warns), then close it."
echo "4. Import your PowerPoint in Gideon again."
open "https://www.libreoffice.org/download/download-libreoffice/"
read -p "Press Return to close this window."
