// Starts the desktop app, or the browser version if Rust is not installed
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

// Each start saves the source to GitHub in the background (autopublish.sh; see README). Only in a Git copy of the project.
(function autoPublish() {
  try {
    const sh = path.join(__dirname, 'autopublish.sh');
    if (process.platform === 'win32' || !fs.existsSync(sh) || !fs.existsSync(path.join(__dirname, '.git'))) return;
    const log = fs.openSync(path.join(__dirname, 'autopublish.log'), 'w');
    const c = spawn('bash', [sh], { cwd: __dirname, stdio: ['ignore', log, log], detached: true });
    c.on('error', () => {}); c.unref();
    setTimeout(() => { try { c.kill(); } catch {} }, 120000).unref();   // never hangs around
  } catch {}
})();

// DeckCraft (the presentation editor) is downloaded once; LAMP still starts if that fails
try { require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'scripts/deckcraft.js')], { stdio: 'inherit' }); } catch {}

// With Rust installed this opens the desktop app; without it, LAMP opens in the browser
let rust = true; try { require('child_process').execSync('cargo --version', { stdio: 'ignore' }); } catch { rust = false; }
const app = spawn(rust ? 'npm run icons && npx tauri dev' : 'node lib/web.js', { cwd: __dirname, stdio: 'inherit', shell: true });
app.on('close', code => process.exit(code || 0));
