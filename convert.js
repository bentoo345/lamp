// PowerPoint -> PDF using whatever is installed (LibreOffice first, then Keynote on a Mac). The PDF is then drawn page by page in the browser,
// which keeps fonts, sizes, backgrounds and positions exactly as the converter laid them out.
const { execFile } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const run = (cmd, args, ms) => new Promise(ok => execFile(cmd, args, { timeout: ms }, e => ok(e)));
module.exports = async function pptxToPdf(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gideon-')), src = path.join(dir, 'deck.pptx'), out = path.join(dir, 'deck.pdf');
  fs.writeFileSync(src, buf);
  try {
    const cands = [process.env.GIDEON_SOFFICE, '/Applications/LibreOffice.app/Contents/MacOS/soffice', 'soffice', 'libreoffice'].filter(Boolean);
    for (const so of cands) {
      if (so.startsWith('/') && !fs.existsSync(so)) continue;
      await run(so, ['--headless', '--norestore', '-env:UserInstallation=file://' + path.join(dir, 'lo'), '--convert-to', 'pdf', '--outdir', dir, src], 240000);
      if (fs.existsSync(out)) return { pdf: fs.readFileSync(out), via: 'LibreOffice' };
    }
    if (process.platform === 'darwin' && fs.existsSync('/Applications/Keynote.app')) {
      await run('osascript', ['-e', 'tell application "Keynote"', '-e', 'set d to open POSIX file "' + src + '"', '-e', 'export d to POSIX file "' + out + '" as PDF', '-e', 'close d saving no', '-e', 'end tell'], 180000);
      if (fs.existsSync(out)) return { pdf: fs.readFileSync(out), via: 'Keynote' };
    }
    return { error: 'noconv' };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
