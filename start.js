// Starts Electron and hides a harmless macOS message that would otherwise fill the Terminal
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

const NOISE = /Window move completed without beginning/;
const app = spawn(require('electron'), ['.', ...process.argv.slice(2)], { cwd: __dirname, stdio: ['inherit', 'inherit', 'pipe'] });
let rest = '';
const show = l => { if (l && !NOISE.test(l)) process.stderr.write(l + '\n'); };
app.stderr.on('data', d => { const lines = (rest + d).split('\n'); rest = lines.pop(); lines.forEach(show); });
app.on('close', code => { show(rest); process.exit(code || 0); });
['SIGINT', 'SIGTERM'].forEach(s => process.on(s, () => app.kill(s)));
