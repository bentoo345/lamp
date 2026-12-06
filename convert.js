// PowerPoint -> PDF with LibreOffice (headless). The PDF is then drawn page by page in the browser, which keeps fonts, sizes,
// backgrounds and pictures exactly as laid out. (v0.5.1 also tried Keynote; it crashed on real decks, so it was removed in v0.5.2.)
const { execFile, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const run = (cmd, args, ms) => new Promise(ok => execFile(cmd, args, { timeout: ms }, e => ok(e)));
const CANDS = () => [process.env.GIDEON_SOFFICE, '/Applications/LibreOffice.app/Contents/MacOS/soffice', '/opt/homebrew/bin/soffice', '/usr/local/bin/soffice', 'soffice', 'libreoffice'].filter(Boolean);
function find() {
  for (const c of CANDS()) {
    if (c.startsWith('/')) { if (fs.existsSync(c)) return c; continue; }
    try { const r = execFileSync('which', [c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (r) return r; } catch {}
  }
  return null;
}
async function pptxToPdf(buf) {
  const so = find(); if (!so) return { error: 'noconv' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gideon-')), src = path.join(dir, 'deck.pptx'), out = path.join(dir, 'deck.pdf');
  fs.writeFileSync(src, buf);
  try {
    const e = await run(so, ['--headless', '--norestore', '-env:UserInstallation=file://' + path.join(dir, 'lo'), '--convert-to', 'pdf', '--outdir', dir, src], 300000);
    if (fs.existsSync(out)) return { pdf: fs.readFileSync(out), via: 'LibreOffice' };
    return { error: 'failed', detail: e ? String(e.message || e).slice(0, 200) : '' };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
module.exports = pptxToPdf; module.exports.ready = () => !!find();
