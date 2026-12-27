// Fetches the DeckCraft browser build (MIT OR Apache-2.0, see THIRD-PARTY.md) into public/deckcraft/
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const VER = '0.21.0', NAME = `deckcraft-web-${VER}.zip`, BASE = `https://github.com/storytold/deckcraft/releases/download/v${VER}/`;
const dest = path.join(__dirname, '..', 'public', 'deckcraft'), stamp = path.join(dest, '.version');
const get = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(`${f}: GitHub answered ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
(async () => {
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === VER) return;
  console.log('Downloading DeckCraft ' + VER + '…');
  const [zip, sums] = await Promise.all([get(NAME), get('SHA256SUMS.txt')]);
  const want = (String(sums).split('\n').find(l => l.trim().endsWith(NAME)) || '').trim().split(/\s+/)[0];
  if (crypto.createHash('sha256').update(zip).digest('hex') !== want) throw new Error('DeckCraft download does not match its checksum');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-')), file = path.join(tmp, NAME);
  fs.writeFileSync(file, zip);
  if (process.platform === 'linux') execFileSync('unzip', ['-q', file, '-d', tmp]); else execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', file, '-C', tmp]);   // Git's tar cannot read a zip or a C: path
  const inner = path.join(tmp, `deckcraft-web-${VER}`);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(fs.existsSync(inner) ? inner : tmp, dest, { recursive: true });
  if (!fs.existsSync(path.join(dest, 'index.html'))) throw new Error('The DeckCraft download has an unexpected layout');
  fs.writeFileSync(stamp, VER); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('DeckCraft is ready.');
})().catch(e => { console.error('DeckCraft: ' + e.message); process.exitCode = 1; });
