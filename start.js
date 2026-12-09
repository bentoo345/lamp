// Starts Electron and hides a harmless macOS message that would otherwise fill the Terminal
const { spawn } = require('child_process');
const NOISE = /Window move completed without beginning/;
const app = spawn(require('electron'), ['.', ...process.argv.slice(2)], { cwd: __dirname, stdio: ['inherit', 'inherit', 'pipe'] });
let rest = '';
const show = l => { if (l && !NOISE.test(l)) process.stderr.write(l + '\n'); };
app.stderr.on('data', d => { const lines = (rest + d).split('\n'); rest = lines.pop(); lines.forEach(show); });
app.on('close', code => { show(rest); process.exit(code || 0); });
['SIGINT', 'SIGTERM'].forEach(s => process.on(s, () => app.kill(s)));
