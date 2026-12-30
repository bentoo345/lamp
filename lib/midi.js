// MIDI: starts LAMP's MIDI ears (listener/midi.swift, on a Mac) and passes on what pedals, pads and keyboards send. What it does is decided in server/midi.js.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const FILE = process.env.LAMP_MIDI || (process.platform === 'darwin' && [path.join(__dirname, '../../lamp-midi'), path.join(__dirname, '../listener/lamp-midi')].find(f => fs.existsSync(f))) || '';   // packed inside the app
let child = null, devices = [], timer = 0;
function start(tell) {
  if (!FILE || child) return; clearTimeout(timer);
  const c = child = spawn(FILE, [], { stdio: ['pipe', 'pipe', 'ignore'] }), from = Date.now(); let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
  c.stdout.on('data', d => { if (child !== c) return; const l = (rest + d).split('\n'); rest = l.pop(); for (const x of l) { let m; try { m = JSON.parse(x); } catch { continue; } if (Array.isArray(m.devices)) devices = m.devices.map(String); tell(m); } });
  const gone = () => { if (child !== c) return; child = null; devices = []; tell({ devices }); if (Date.now() - from > 5000) timer = setTimeout(() => start(tell), 1000); };   // it stopped by itself: once more, unless it cannot start at all
  c.on('error', gone); c.on('exit', gone);
}
function stop() { const c = child; clearTimeout(timer); child = null; devices = []; if (c) { try { c.stdin.end(); } catch {} c.kill(); } }
module.exports = { can: !!FILE, start, stop, devices: () => devices };
process.on('exit', stop);
