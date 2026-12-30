// This computer's microphone, for the ears that cannot open it themselves (hear.js). On Linux the system's own recorder is used if there is one; everywhere else LAMP's main window hears (public/mic.js) and sends the sound here. It is open only while somebody needs it.
const { spawn } = require('child_process');
const RECORD = process.env.LAMP_RECORDER ? [[process.env.LAMP_RECORDER]] : process.platform === 'linux' ? [['parec', '--raw', '--rate=16000', '--channels=1', '--format=s16le', '--latency-msec=60'], ['arecord', '-q', '-t', 'raw', '-f', 'S16_LE', '-r', '16000', '-c', '1']] : [];
const users = new Map(); let rec = null, tries = 0, win = null, find = () => null;
const give = b => { const own = b.toString('base64'); for (const u of users.values()) u.sound({ own }); };
const wrong = why => { for (const u of [...users.values()]) u.failed(why); };
function record() {   // each recorder is tried in turn, then the window
  const c = RECORD[tries]; if (!c) return ask(); let any = false, rest = Buffer.alloc(0); const p = rec = spawn(c[0], c.slice(1), { stdio: ['ignore', 'pipe', 'ignore'] });
  p.stdout.on('data', d => { any = true; if (rec !== p) return; rest = Buffer.concat([rest, d]); while (rest.length >= 1600) { give(rest.subarray(0, 1600)); rest = rest.subarray(1600); } });
  const over = () => { if (rec !== p) return; rec = null; if (!users.size) return; if (any) return wrong('device'); tries++; record(); }; p.on('error', over); p.on('exit', over);
}
function ask() { win = find(); if (!win) return wrong('device'); win.send(JSON.stringify({ type: 'mic', on: true })); }
function sync() { if (users.size) { if (!rec && !win) { tries = 0; record(); } return; } if (rec) { const p = rec; rec = null; p.kill(); } if (win) { try { win.send(JSON.stringify({ type: 'mic', on: false })); } catch {} win = null; } }
module.exports = {
  init(fn) { find = fn; },   // finds the main window's connection
  want(who, sound, failed) { users.set(who, { sound, failed }); sync(); }, done(who) { if (users.delete(who)) sync(); },
  from(ws, b) { if (ws === win && b.length < 64000) give(b); }, says(ws, why) { if (ws === win) { win = null; wrong(why === 'mic' ? 'mic' : 'device'); } },
  gone(ws) { if (ws === win) { win = null; if (users.size) setTimeout(sync, 1500).unref(); } },   // the window was reloaded
};
process.on('exit', () => rec && rec.kill());
