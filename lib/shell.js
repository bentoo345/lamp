// Talks to the desktop shell (src-tauri) over stdin and stdout. Does nothing in browser mode.
const readline = require('readline'), openOS = require('./platform');
const waiting = new Map();
let n = 0, on = false;
exports.listen = () => {
  on = true;
  readline.createInterface({ input: process.stdin })
    .on('line', l => { try { const m = JSON.parse(l); waiting.get(m.id)?.(m.r); waiting.delete(m.id); } catch {} })
    .on('close', () => process.exit(0));   // the window program has gone
};
exports.call = async (cmd, arg) => {
  if (cmd === 'openUrl') { if (/^https?:\/\//.test(arg)) openOS(arg); return null; }
  if (cmd === 'openSharing') {
    if (process.platform === 'win32') openOS('ms-settings:network-mobilehotspot');
    if (process.platform === 'darwin') openOS('x-apple.systempreferences:com.apple.Sharing-Settings.extension');
    return null;
  }
  if (!on) return null;
  return new Promise(ok => { waiting.set(++n, ok); console.log('@@' + JSON.stringify({ id: n, cmd, arg })); });
};
