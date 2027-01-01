// Puts Node and LAMP's server files into src-tauri/payload, which is packed inside the app
const fs = require('fs'), path = require('path'), { execSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'src-tauri/payload'), app = path.join(out, 'app');
fs.rmSync(out, { recursive: true, force: true });
// `npm start` copies the payload over the one of the last time and never takes anything away: files of an older LAMP stayed there and ran in place of the new ones (v3.6)
for (const d of ['debug', 'release']) fs.rmSync(path.join(root, 'src-tauri/target', d, 'payload'), { recursive: true, force: true });
fs.mkdirSync(app, { recursive: true });
// mac-release.command builds the Intel app on Apple Silicon: only the packed Node is Intel
const arch = process.env.LAMP_ARCH || process.arch;
const node = path.join(out, process.platform === 'win32' ? 'node.exe' : 'node');
fs.copyFileSync(process.env.LAMP_NODE || process.execPath, node); fs.chmodSync(node, 0o755);
for (const f of ['package.json', 'package-lock.json', 'google-client.json', 'LICENSE', 'THIRD-PARTY.md']) if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(app, f));
// the window (main.rs) starts desktop.js here, and assistants that people connected before v3.1.0 look for mcp.js here
for (const f of ['desktop.js', 'mcp.js']) fs.writeFileSync(path.join(app, f), `process.argv[1] = require('path').join(__dirname, 'lib', '${f}'); require('module').runMain();\n`);
execFileSync(process.execPath, [path.join(__dirname, 'deckcraft.js')], { stdio: 'inherit' });   // packed into the app, so it works offline
fs.mkdirSync(path.join(app, 'docs')); fs.copyFileSync(path.join(root, 'docs/GUIDE.md'), path.join(app, 'docs/GUIDE.md'));   // the assistant answers from it
for (const d of ['public', 'server', 'lib']) fs.cpSync(path.join(root, d), path.join(app, d), { recursive: true });
for (const f of fs.readdirSync(path.join(app, 'public/deckcraft'))) if (f.endsWith('.wasm')) require('../lib/decktheme').pack(path.join(app, 'public/deckcraft', f)); else if (/^(README|HOSTING)\.md$|^(\.htaccess|_headers)$/.test(f)) fs.rmSync(path.join(app, 'public/deckcraft', f));   // v2.15.2: 80 MB -> 18; opened again as it is sent (decktheme.js)
execSync(`npm install --omit=dev --ignore-scripts --cpu=${arch}`, { cwd: app, stdio: 'inherit' });   // the database library ships ready-built
// Drop ready-built binaries for other systems: they bloat the app and break the Linux AppImage build
const foreign = p => {
  const t = p.toLowerCase().split(/[\\/._-]+/);
  return t.some(x => x.includes('musl'))
    || t.some(x => ['darwin', 'win32', 'linux', 'android', 'freebsd'].includes(x) && x !== process.platform)
    || t.some(x => ['x64', 'arm64', 'arm', 'ia32'].includes(x) && x !== arch);
};
// LAMP's ears, for the Listen button (listen.js). Without Apple's tools, or on an older Mac, LAMP is packed without them and the button stays away
if (process.platform === 'darwin') try {
  const ears = path.join(out, 'lamp-listen');
  execFileSync('swiftc', ['-O', '-swift-version', '5', '-parse-as-library', '-target', (arch === 'x64' ? 'x86_64' : 'arm64') + '-apple-macos26.0', path.join(root, 'listener/listen.swift'), '-o', ears], { stdio: ['ignore', 'ignore', 'pipe'] });
  execFileSync('strip', ['-x', ears], { stdio: 'ignore' }); execFileSync('codesign', ['-f', '-s', '-', ears], { stdio: 'ignore' });
} catch (e) { fs.rmSync(path.join(out, 'lamp-listen'), { force: true }); console.log('Packed without listening: ' + String(e.stderr || e.message).split('\n')[0]); }
// and its own AI (localllm.js): only Macs with an Apple chip have the model
if (process.platform === 'darwin' && arch !== 'x64') try {
  const ai = path.join(out, 'lamp-ai');
  execFileSync('swiftc', ['-O', '-swift-version', '5', '-parse-as-library', '-target', 'arm64-apple-macos26.0', path.join(root, 'listener/ai.swift'), '-o', ai], { stdio: ['ignore', 'ignore', 'pipe'] });
  execFileSync('strip', ['-x', ai], { stdio: 'ignore' }); execFileSync('codesign', ['-f', '-s', '-', ai], { stdio: 'ignore' });
} catch (e) { fs.rmSync(path.join(out, 'lamp-ai'), { force: true }); console.log('Packed without the Mac\'s own AI: ' + String(e.stderr || e.message).split('\n')[0]); }
// and its MIDI ears (midi.js), in the same way
if (process.platform === 'darwin') try {
  const ears = path.join(out, 'lamp-midi');
  execFileSync('swiftc', ['-O', '-swift-version', '5', '-runtime-compatibility-version', 'none', '-target', (arch === 'x64' ? 'x86_64' : 'arm64') + '-apple-macos11.0', path.join(root, 'listener/midi.swift'), '-o', ears], { stdio: ['ignore', 'ignore', 'pipe'] });
  execFileSync('strip', ['-x', ears], { stdio: 'ignore' }); execFileSync('codesign', ['-f', '-s', '-', ears], { stdio: 'ignore' });
} catch (e) { fs.rmSync(path.join(out, 'lamp-midi'), { force: true }); console.log('Packed without MIDI: ' + String(e.stderr || e.message).split('\n')[0]); }
const modules = path.join(app, 'node_modules');
for (const f of fs.readdirSync(modules, { recursive: true })) if (f.endsWith('.node') && foreign(f)) fs.rmSync(path.join(modules, f));
// v2.8: leave out what LAMP never opens: other builds of the PDF reader, its drawing library (pages are drawn by the window), the database's C source, and files for programmers
const drop = p => fs.rmSync(path.join(modules, p), { recursive: true, force: true }), keep = new Set(['build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'legacy/build/pdf.mjs', 'legacy/build/pdf.worker.mjs']);
for (const d of ['build', 'legacy/build']) for (const f of fs.readdirSync(path.join(modules, 'pdfjs-dist', d))) if (!keep.has(d + '/' + f)) drop('pdfjs-dist/' + d + '/' + f);
for (const p of ['@napi-rs', 'better-sqlite3/deps', 'better-sqlite3/src', ...['image_decoders', 'web', 'types', 'cmaps', 'legacy/image_decoders', 'legacy/web'].map(d => 'pdfjs-dist/' + d)]) drop(p);
for (const f of fs.readdirSync(modules, { recursive: true })) if (/\.(map|d\.[mc]?ts)$/.test(f)) drop(f);
// v3.6: fonts: LAMP opens one file of each family (server/pages.js, lib/export.js); and what other packages carry for programmers
for (const d of fs.readdirSync(path.join(modules, '@fontsource-variable'))) for (const f of fs.readdirSync(path.join(modules, '@fontsource-variable', d), { recursive: true })) if (/\.(woff2?|css|scss)$/.test(f) && !f.endsWith('-latin-wght-normal.woff2')) drop(path.join('@fontsource-variable', d, f));
for (const f of fs.readdirSync(path.join(modules, 'three/build'))) if (!/^three\.(core|module)\.js$/.test(f)) drop('three/build/' + f);   // v4.0: the 3D stage needs two files
for (const p of ['three/src', 'three/examples', 'pdfjs-dist/standard_fonts', 'pako/dist', 'pngjs/coverage', 'pngjs/browser.js', 'pngjs/test', 'node-addon-api', 'qrcode/build', 'argparse/dist']) drop(p);
// Node carries a list of names that is only for finding faults in Node itself: about a quarter of it. If anything goes wrong, Node is packed as it came
if (process.platform !== 'win32') {
  const slim = node + '.slim', run = (c, a) => execFileSync(c, a, { stdio: 'ignore' });
  try {
    fs.copyFileSync(node, slim); if (process.platform === 'darwin') { try { run('lipo', ['-thin', arch === 'x64' ? 'x86_64' : arch, slim, '-output', slim]); } catch {} run('strip', ['-x', slim]); run('codesign', ['-f', '-s', '-', slim]); } else run('strip', ['--strip-unneeded', slim]);
    run(slim, ['-e', `require(${JSON.stringify(path.join(modules, 'better-sqlite3'))})(':memory:').prepare('select 1').get()`]);
    fs.renameSync(slim, node); fs.chmodSync(node, 0o755);
  } catch (e) { fs.rmSync(slim, { force: true }); console.log('Node is packed at its full size: ' + e.message); }
}
execFileSync(node, ['-e', "new (require('better-sqlite3'))(':memory:')"], { cwd: app, stdio: 'inherit' });   // fail the build, not the user's launch
execFileSync(node, ['-e', "for (const m of ['subset-font', 'qrcode', 'ws']) require(m)"], { cwd: app, stdio: 'inherit' });
execFileSync(node, ['--input-type=module', '-e', "await import('pdfjs-dist/legacy/build/pdf.mjs')"], { cwd: app, stdio: 'ignore' });
