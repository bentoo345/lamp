// Listening: starts and stops LAMP's ears (listener/listen.swift, on a Mac with macOS 26 or later) and passes on the words. The sound never leaves this computer and is not kept.
// Which slide the words belong to is worked out in the main window (public/follow.js).
const packs = require('./packs'), mic = require('../server/mic'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const FILE = process.env.LAMP_LISTENER || [path.join(__dirname, '../../lamp-listen'), path.join(__dirname, '../listener/lamp-listen')].find(f => fs.existsSync(f)) || '';   // packed inside the app
const apple = !!FILE && (!!process.env.LAMP_LISTENER || process.platform === 'darwin' && parseInt(os.release()) >= 25);   // Darwin 25 is macOS 26
// which ears: the Mac's own, or the ones that were added (packs.js, hear.js). [program, ...what comes before the words of listen.swift], or null
const PACK = process.env.LAMP_EARS === 'pack', ears = () => { if (apple && !PACK) return [FILE]; const m = packs.model(); return m ? [process.execPath, '--expose-gc', path.join(__dirname, 'hear.js'), packs.dir('engine'), packs.dir(m), m] : null; };
const env = () => { const e = { ...process.env }; if (!ears() || ears().length < 2) return e; const d = packs.dir('engine'), k = process.platform === 'win32' ? Object.keys(e).find(k => /^path$/i.test(k)) || 'PATH' : process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH'; e[k] = d + (e[k] ? path.delimiter + e[k] : ''); return e; };
const open = args => { const e = ears(); return spawn(e[0], [...e.slice(1), ...(e.length > 1 ? args.slice(1) : args)], { stdio: ['pipe', 'pipe', 'ignore'], env: env(), windowsHide: true }); };
let child = null, tell = () => {}, state = { on: false, ready: false, why: '' }, subs = false, follow = false, lang = 'en';
// Two buttons, one pair of ears. follow: the presenter (public/listen-ui.js). subs: the words also go to the screens (server/subs.js). Off again whenever listening stops, so that a microphone never puts words on a livestream by surprise
const status = () => ({ can: !!ears(), own: apple && !PACK, add: !apple && packs.status().can, ...state, subs, follow, lang });
// { follow, subs, lang, get }: what is left out stays as it is. The microphone is open while either is on
function want(b) {
  const f = b.follow === undefined ? follow : !!b.follow, s = b.subs === undefined ? subs : !!b.subs; if (!f && !s) return child ? stop() : status();
  follow = f; subs = s; return start({ lang: b.lang || (child ? lang : 'en'), get: b.get });
}
// the words in pictures, one reader at a time and at a low priority (it is heavy work, and a service may be running). each(file, text) as every picture is done
const read = (files, each) => new Promise(ok => { if (!apple || !files.length) return ok(); let s = '';
  const c = spawn('/usr/bin/nice', ['-n', '15', FILE, 'read', ...files], { stdio: ['pipe', 'pipe', 'ignore'], timeout: 600000 }); c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
  c.stdout.on('data', d => { const l = (s + d).split('\n'); s = l.pop(); for (const x of l) try { const o = JSON.parse(x); if (o.read) each(o.read, String(o.text || '')); } catch {} }); c.on('error', () => ok()); c.on('close', () => ok()); reader = c; });
let reader = null;
// the languages this Mac can recognise: ['en-GB', 'zh-CN', ...]. Asked once
let known = null; const langs = () => known = known || new Promise(ok => {
  if (!apple || PACK) { known = null; return ok(ears() ? ['en'] : []); } let s = ''; const c = spawn(FILE, ['en', 'langs'], { stdio: ['pipe', 'pipe', 'ignore'], timeout: 8000 });
  c.stdout.on('data', d => { s += d; }); c.stdin.on('error', () => {}); c.on('error', () => ok([])); c.on('close', () => { try { ok(JSON.parse(s.split('\n').find(l => l.includes('"langs"'))).langs.map(String).sort()); } catch { known = null; ok([]); } });
});
const say = o => tell({ type: 'heard', ...o });
function stop(why = '') {
  mic.done('listen'); const c = child; child = null; subs = follow = false; state = { on: false, ready: false, why };
  if (c) { try { c.stdin.end(); } catch {} c.kill(); }
  say({ state: status() }); return status();
}
function start({ lang: tongue, get = false } = {}) {
  tongue = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(tongue || '') ? tongue : 'en'; const keep = [follow, subs]; if (child && tongue !== lang) stop();   // another language: the recogniser starts again
  if (!ears()) return status(); if (child) { say({ state: status() }); return status(); }
  const c = child = open([tongue, ...(get ? ['get'] : [])]); state = { on: true, ready: false, why: '' };
  lang = tongue; [follow, subs] = keep; let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
  c.stdout.on('data', d => {
    if (child !== c) return; const l = (rest + d).split('\n'); rest = l.pop();
    for (const x of l) {
      let m; try { m = JSON.parse(x); } catch { continue; }
      if (m.error) return void stop(m.error + (m.say === 'get' ? ':get' : ''));
      if (m.mic) { mic.want('listen', o => child === c && c.stdin.writableLength < 2e6 && c.stdin.write(JSON.stringify(o) + '\n'), w => child === c && stop(w)); continue; }
      if (m.ready) { state.ready = true; say({ state: status() }); } else if (m.slow) { state.why = 'slow'; say({ state: status() }); } else if (m.getting) { state.why = 'getting'; say({ state: status() }); } else if (m.t !== undefined) say({ t: String(m.t), f: !!m.f }); else if (m.level !== undefined) say({ level: m.level });
    }
  });
  c.on('error', () => child === c && stop('device')); c.on('exit', () => child === c && stop('device'));
  say({ state: status() }); return status();
}
const words = list => { if (child && Array.isArray(list)) try { child.stdin.write(JSON.stringify({ words: list.slice(0, 100).map(w => String(w).slice(0, 80)) }) + '\n'); } catch {} return { ok: 1 }; };
module.exports = { open, get canHold() { return !!ears(); }, get pics() { return apple; }, status, start, stop, words, want, read, langs, tell: fn => { tell = fn; } };
process.on('exit', () => { if (child) child.kill(); if (reader) reader.kill(); });
