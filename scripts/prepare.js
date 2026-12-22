// Puts Node and LAMP's server files into src-tauri/payload, which is packed inside the app
const fs = require('fs'), path = require('path'), { execSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'src-tauri/payload'), app = path.join(out, 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(app, { recursive: true });
const node = path.join(out, process.platform === 'win32' ? 'node.exe' : 'node');
fs.copyFileSync(process.execPath, node); fs.chmodSync(node, 0o755);
const skip = ['start.js', 'web.js'];
for (const f of fs.readdirSync(root)) if ((f.endsWith('.js') && !skip.includes(f)) || ['package.json', 'package-lock.json', 'google-client.json', 'README.md'].includes(f)) fs.copyFileSync(path.join(root, f), path.join(app, f));
fs.cpSync(path.join(root, 'public'), path.join(app, 'public'), { recursive: true });
execSync('npm install --omit=dev --ignore-scripts', { cwd: app, stdio: 'inherit' });   // the database library ships ready-built
execFileSync(node, ['-e', "new (require('better-sqlite3'))(':memory:')"], { cwd: app, stdio: 'inherit' });   // fail the build, not the user's launch
