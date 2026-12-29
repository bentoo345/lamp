// Listening: starts and stops LAMP's ears (listener/listen.swift, on a Mac with macOS 26 or later) and passes on the words. The sound never leaves this computer and is not kept.
// Which slide the words belong to is worked out in the main window (public/follow.js).
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const FILE = process.env.LAMP_LISTENER || [path.join(__dirname, '../lamp-listen'), path.join(__dirname, 'listener/lamp-listen')].find(f => fs.existsSync(f)) || '';   // packed inside the app
const can = !!FILE && (!!process.env.LAMP_LISTENER || process.platform === 'darwin' && parseInt(os.release()) >= 25);   // Darwin 25 is macOS 26
let child = null, tell = () => {}, state = { on: false, ready: false, why: '' };
const status = () => ({ can, ...state });
const say = o => tell({ type: 'heard', ...o });
function stop(why = '') {
  const c = child; child = null; state = { on: false, ready: false, why };
  if (c) { try { c.stdin.end(); } catch {} c.kill(); }
  say({ state: status() }); return status();
}
function start({ lang = 'en', get = false } = {}) {
  if (!can) return status(); if (child) return status();
  const c = child = spawn(FILE, [/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang) ? lang : 'en', ...(get ? ['get'] : [])], { stdio: ['pipe', 'pipe', 'ignore'] }); state = { on: true, ready: false, why: '' };
  let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
  c.stdout.on('data', d => {
    if (child !== c) return; const l = (rest + d).split('\n'); rest = l.pop();
    for (const x of l) {
      let m; try { m = JSON.parse(x); } catch { continue; }
      if (m.error) return void stop(m.error + (m.say === 'get' ? ':get' : ''));
      if (m.ready) { state.ready = true; say({ state: status() }); } else if (m.getting) { state.why = 'getting'; say({ state: status() }); } else if (m.t !== undefined) say({ t: String(m.t), f: !!m.f }); else if (m.level !== undefined) say({ level: m.level });
    }
  });
  c.on('error', () => child === c && stop('device')); c.on('exit', () => child === c && stop('device'));
  say({ state: status() }); return status();
}
const words = list => { if (child && Array.isArray(list)) try { child.stdin.write(JSON.stringify({ words: list.slice(0, 100).map(w => String(w).slice(0, 80)) }) + '\n'); } catch {} return { ok: 1 }; };
const canHold = can;   // the button of the music director, server/voice.js
module.exports = { FILE, canHold, status, start, stop, words, tell: fn => { tell = fn; } };
process.on('exit', () => { if (child) child.kill(); });
