// Opens a web address or folder in the computer's own browser or file manager (macOS, Windows, Linux)
const { execFile } = require('child_process');
module.exports = function open(target) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [target]]
    : process.platform !== 'win32' ? ['xdg-open', [target]]
    : /^https?:/.test(target) ? ['rundll32', ['url.dll,FileProtocolHandler', target]] : ['explorer', [target]];
  execFile(cmd, args, () => {});
};

// Battery as { level, charging }, or null on a computer without one
module.exports.battery = () => new Promise(done => {
  const make = (pct, charging) => done(Number.isFinite(pct) ? { level: pct / 100, charging } : null);
  if (process.platform === 'darwin') return execFile('/usr/bin/pmset', ['-g', 'batt'], (e, out) => { const m = /(\d+)%;\s*([^;]+);/.exec(out || ''); m ? make(+m[1], m[2].trim() !== 'discharging') : done(null); });
  if (process.platform === 'win32') return execFile('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Battery | ForEach-Object { "$($_.EstimatedChargeRemaining) $($_.BatteryStatus)" }'], { windowsHide: true }, (e, out) => { const m = /(\d+) (\d+)/.exec(out || ''); m ? make(+m[1], m[2] !== '1') : done(null); });
  const fs = require('fs'), dir = '/sys/class/power_supply/';
  try { const b = dir + fs.readdirSync(dir).find(n => n.startsWith('BAT')); make(+fs.readFileSync(b + '/capacity', 'utf8'), !/Discharging/.test(fs.readFileSync(b + '/status', 'utf8'))); } catch { done(null); }
});
