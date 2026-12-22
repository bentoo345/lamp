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
// Drop ready-built binaries for other systems: they bloat the app and break the Linux AppImage build
const foreign = p => {
  const t = p.toLowerCase().split(/[\\/._-]+/);
  return t.some(x => x.includes('musl'))
    || t.some(x => ['darwin', 'win32', 'linux', 'android', 'freebsd'].includes(x) && x !== process.platform)
    || t.some(x => ['x64', 'arm64', 'arm', 'ia32'].includes(x) && x !== process.arch);
};
const modules = path.join(app, 'node_modules');
for (const f of fs.readdirSync(modules, { recursive: true })) if (f.endsWith('.node') && foreign(f)) fs.rmSync(path.join(modules, f));
execFileSync(node, ['-e', "new (require('better-sqlite3'))(':memory:')"], { cwd: app, stdio: 'inherit' });   // fail the build, not the user's launch
