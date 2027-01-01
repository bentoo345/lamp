// The Lights part of LAMP: a process of its own (server/part.js), so that a busy window never makes a fade stutter, and a fault here never stops the slides.
// It keeps the show in one file (lamp-lights.json, beside the library), works out the lights 40 times a second while something moves, and sends them out (output.js).
// Whoever may work the lights asks with { word: value }; each word is one line in DO, and checks what it is given.
const fs = require('fs'), { randomBytes } = require('crypto'), E = require('./engine'), lib = require('./library'), starter = require('./starter'), makeOut = require('./output');
const { clamp } = E, num = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d, text = (v, n, d = '') => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : d, hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
const point = v => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && Number.isFinite(x)) ? v.map(x => +clamp(x, -60, 60).toFixed(2)) : undefined, own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const KINDS = Object.keys(starter.KINDS), EVERY = 25, MOST = 200;
const fresh = () => ({ v: 1, cid: randomBytes(16).toString('hex'), rig: [], looks: [], follow: { kinds: { ...starter.KINDS }, songs: {} }, room: { w: 14, d: 16, h: 6, sw: 10, sd: 5, sh: .6, screens: 1 }, out: { kind: 'artnet', ip: '', port: '' }, strobe: false, tempo: 72, dyn: 'gentle', house: .3 });
const isId = v => typeof v === 'string' && /^[\w-]{0,40}$/.test(v);
// ready-made stages: [kind, across -1 to 1, back 0 to 1]
const STAGES = {
  band: [['person', 0, .22], ['guitar', -.38, .34], ['electric', .38, .34], ['keys', -.72, .5], ['bass', .72, .45], ['drums', 0, .72]],
  acoustic: [['person', -.2, .3], ['guitar', .2, .3], ['piano', -.65, .55]],
  choir: [['riser', 0, .8], ['person', -.5, .8], ['person', -.25, .8], ['person', 0, .8], ['person', .25, .8], ['person', .5, .8], ['person', 0, .25], ['piano', -.75, .4]],
  speaker: [['pulpit', 0, .25], ['person', 0, .4]], empty: [],
};
const THINGS = ['person', 'guitar', 'electric', 'bass', 'keys', 'organ', 'drums', 'piano', 'pulpit', 'speaker', 'screen', 'truss', 'riser', 'cross', 'seats'];
// the room as LAMP first draws it: a band, a screen and seats. It follows the room's size until somebody moves something
function things(r) {
  const u = r.sw / 2, l = [], put = (k, x, z, more = {}) => l.push({ id: 't' + (l.length + 1), k, at: [+x.toFixed(2), 0, +z.toFixed(2)], yaw: 0, s: 1, ...more }), n = r.screens, w = n === 2 ? Math.min(3.6, r.w * .26) : Math.min(4.6, r.w * .36), y = Math.max(.5, Math.min(r.h - w * 9 / 16 - .3, r.sh + 2.35));
  for (const [k, x, z] of STAGES.band) put(k, u * x, -r.sd * z);
  for (const x of n === 0 ? [] : n === 1 ? [0] : n === 2 ? [-r.w * .31, r.w * .31] : [-r.w * .33, 0, r.w * .33]) put('screen', x, -r.sd - .42, { at: [+x.toFixed(2), +y.toFixed(2), +(-r.sd - .42).toFixed(2)], w: +w.toFixed(2) }); put('seats', 0, 3, { w: +(r.w - 2.6).toFixed(1), d: +Math.max(1, Math.min(14, r.d - 4)).toFixed(1) }); return l;
}

module.exports = ({ state, tell, say, file }) => {
  let show = fresh(), lost = false;
  if (file && fs.existsSync(file)) try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (!s || !Array.isArray(s.rig) || !Array.isArray(s.looks)) throw 0; show = { ...show, ...s, room: { ...show.room, ...s.room }, follow: { ...show.follow, ...s.follow } }; if (!Array.isArray(show.room.things)) show.room.things = things(show.room); } catch { try { fs.renameSync(file, file + '.bad'); } catch {} lost = true; }
  if (!show.room.things) show.room.things = things(show.room);
  // now: what is on at this moment. After a crash it carries on from here; when LAMP starts, nothing is lit and nothing is sent
  const now = { scene: '', layers: [], hand: {}, handFx: [], fxOwn: false, whole: {}, open: '', master: 1, black: false, hold: false, auto: true, haze: 0, power: false, panic: false, cue: null, ...(state && state.now || {}) };
  let quiet = 0, live = null, undo = [], due = 0, moving = 0, dirty = true, from = null, begun = 0, long = 0, flash = {}, fogAt = 0, fogFrom = 0, which = null, watchU = 0, probe = null, energy = { key: '', list: [], k: 0 }, frame = null, sent = 0, saving = 0, last = {}, order = '';
  const out = makeOut({ cid: Buffer.from(show.cid, 'hex'), news: () => news() });
  // changes that wait for Save (v4.3): lights by hand, effects (fxOwn: instead of the preset's own), and whole: its haze, house lights and fade. open: an effect or flash that is being changed
  const pending = () => !!now.open || now.fxOwn || now.handFx.length > 0 || Object.keys(now.hand).length > 0 || Object.keys(now.whole).length > 0, clear = () => { now.hand = {}; now.handFx = []; now.fxOwn = false; now.whole = {}; now.open = ''; }, kept = (l, k) => l && typeof l[k] === 'number' ? l[k] : null;
  let editing = 0, missed = false, before = {}, glide = null; const cur = () => { const l = look(now.scene); return l && now.fxOwn ? { ...l, fx: [] } : l; };
  // the house lights go to a preset's level as slowly as the preset fades
  const houseAt = () => glide ? glide.a + (show.house - glide.a) * E.ease(Math.min(1, (Date.now() - glide.t) / glide.ms)) : show.house, setHouse = (v, ms = 0) => { const a = houseAt(); show.house = +num(v, 0, 1, show.house).toFixed(3); glide = ms > 0 && a !== show.house ? { a, t: Date.now(), ms } : null; save(); };
  const look = id => show.looks.find(l => l.id === id), light = id => show.rig.find(f => f.id === id);
  const CAN = [['colour', /^(r|c|wheel|ww|cw)$/], ['zoom', /^zoom$/], ['gobo', /^gobo$/], ['strobe', /^shut$/], ['move', /^pan$/]], can = f => CAN.filter(([n, re]) => f.ch.some(c => re.test(c.k) && (n !== 'strobe' || c.s))).map(x => x[0]);
  // what the windows are told. The channels themselves stay here
  const view = () => ({ show: { ...show, cid: undefined, rig: show.rig.map(({ ch, ...f }) => ({ ...f, n: ch.length, can: can({ ch }), px: E.spots({ ch }).length, ...(ch.some(c => c.k === 'gobo') ? { gobos: ch.find(c => c.k === 'gobo').w.map(w => w[1]) } : {}) })) }, now: { ...now }, live, out: { ...out.status(), boxes }, undo: undo.length, lost });
  let boxes = []; let dueAt = 0; const news = (ms = 40) => { const t = Date.now() + ms; if (due && dueAt <= t) return; clearTimeout(due); dueAt = t; due = setTimeout(() => { due = 0; tell(view()); }, ms); };
  const put = () => { clearTimeout(saving); saving = 0; if (!file) return; try { show.at = Date.now(); fs.writeFileSync(file + '.new', JSON.stringify(show), { mode: 0o600 }); fs.renameSync(file + '.new', file); } catch (e) { console.error('Lights: could not save,', e.message); } };
  const save = () => { if (!saving) saving = setTimeout(put, 250); };
  // every change to the show goes through here: it can be taken back, it is saved, and the looks nobody has touched follow the rig
  function change(f) { const was = JSON.stringify(show); if (f() === false) return; if (JSON.stringify(show) === was) return; undo.push(was); if (undo.length > 40) undo.shift(); fit(); save(); wake(); news(); }
  function fit() { const old = show.looks; if (!old.length && !show.rig.length) return; const made = starter.make(show.rig); if (!old.length) { show.looks = made; return; } show.looks = old.map(l => l.auto ? { ...l, ...(made.find(m => m.id === l.id) || {}), name: l.name } : l); }
  const wake = () => { dirty = true; moving = Date.now() + 100; };

  // ---- playing
  const beat = () => { const bpm = live && live.bpm || show.tempo, t0 = live && live.bpm ? live.t0 : 0; return [(Date.now() - t0) / 60000 * bpm, bpm]; };
  const free = id => { let n = 1; while (show.rig.some(f => f.id === id + n) || show.looks.some(l => l.id === id + n)) n++; return id + n; };
  function valuesOf(l, f, t, spot, soft) { return E.effects(E.read(f, l && own(l.v, f.id) ? l.v[f.id] : null), f, l && l.fx, t, spot, show.rig, soft); }
  // panic: plain warm light on the stage and nothing that moves, whatever the looks say
  const safe = f => { const l = look(now.scene), r = starter.role(f), some = show.rig.some(x => starter.role(x) === 'front'); return { ...E.read(f, l && own(l.v, f.id) ? l.v[f.id] : null), c: E.rgb('#ffe2bd'), i: f.fog || r === 'blinder' ? 0 : r === 'front' || !some ? 1 : .45, s: 0, g: 0, f: 0 }; };
  function at(f, spot, T) {   // one light at this moment, without the master
    if (f.house) return { ...E.rest(f), c: E.rgb('#ffe2bd'), i: which && which.id === f.id ? Math.floor((Date.now() - which.at) / 500) % 2 : now.panic ? 1 : houseAt() }; if (now.panic) return safe(f);
    const [t, bpm] = T, soft = show.strobe ? .125 : bpm / 60 / 2; let v = from && from.k < 1 ? E.mix(from.v[f.id + '/' + spot] || (from.look !== undefined ? valuesOf(look(from.look), f, t, spot, soft) : E.rest(f)), valuesOf(cur(), f, t, spot, soft), E.ease(from.k), E.steps(f)) : valuesOf(cur(), f, t, spot, soft);
    if (energy.k > 0) v = E.effects({ ...v, c: [...v.c] }, f, energy.k < 1 ? energy.list.map(x => ({ ...x, amt: x.amt * energy.k })) : energy.list, t, spot, show.rig, soft);
    for (const id in flash) { const l = look(id), k = flash[id].k; if (!l || k <= 0) continue; const o = own(l.v, f.id) ? E.read(f, l.v[f.id], v) : { ...v, c: [...v.c] }; v = E.mix(v, E.effects(o, f, l.fx, t, spot, show.rig, soft), E.ease(k), E.steps(f)); }
    if (own(now.hand, f.id)) v = E.read(f, now.hand[f.id], v); if (now.handFx.length) v = E.effects({ ...v, c: [...v.c] }, f, now.handFx, t, spot, show.rig, soft);
    if (which && which.id === f.id) v = { ...v, i: Math.floor((Date.now() - which.at) / 500) % 2 ? .1 : 1, c: [1, 1, 1], s: 0 };
    v.f = f.kind === 'fog' ? (fogAt ? 1 : 0) : f.kind === 'hazer' ? Math.max(now.haze, fogAt && !show.rig.some(x => x.kind === 'fog') ? 1 : 0) : 0; return v;
  }
  function play(id, fade) {
    const l = look(id); if (!l || l.kind !== 'scene') return; if (now.scene === id && !pending()) return; const T = beat();
    const start = { v: {}, k: 0 }; if (now.scene && !Object.keys(now.hand).length && !now.handFx.length && !now.fxOwn && !Object.values(flash).some(x => x.k > 0) && begun + long < Date.now() && !energy.k) start.look = now.scene; else { const was = which; which = null; const keep = flash; flash = {}; for (const f of show.rig) for (const s of E.spots(f)) start.v[f.id + '/' + s] = at(f, s, T); which = was; flash = keep; }   // the old fade is still in `from` here: without it every interrupted change went through darkness (v4.1.1)
    from = start;   // cut into a fade: from where the lights are now
    energy = { key: '', list: [], k: 0 }; begun = Date.now(); long = (fade ?? l.fade * (show.dyn !== 'off' && live && live.bpm ? clamp(92 / live.bpm, .6, 1.5) : 1)) * 1000;   // a slow song fades slowly, a fast one quickly
    drop(long); now.scene = id; if (kept(l, 'haze') !== null) now.haze = l.haze; if (kept(l, 'house') !== null) setHouse(l.house, long);   // only what the preset was told to set
    if (!long) from = null; quiet = begun + long + 1000; wake(); news();   // the tempo waits until the lights have arrived: a change goes straight there (v4.1.1)
  }
  function layer(id, on) { const l = look(id); if (!l || l.kind === 'scene') return; now.layers = now.layers.filter(x => x !== id); if (on) now.layers.push(id); flash[id] = flash[id] || { k: 0 }; wake(); news(); }
  // the part of the service that is live asks for a look
  const wanted = c => { if (!c) return ''; const s = c.song && own(show.follow.songs, String(c.song)) ? show.follow.songs[c.song] : {}; const id = own(s, c.sec) ? s[c.sec] : own(s, '*') ? s['*'] : show.follow.kinds[c.kind]; return look(id) ? id : ''; };
  function hear(m) { const was = live && live.k; live = m; if (m && m.k !== was) { now.cue = m.k; if (now.auto) { if (Date.now() < editing && pending()) missed = true; else { const id = wanted(m); if (id) play(id); } } } wake(); news(); }   // while somebody changes a preset, the slides wait: they would throw the changes away

  // the song's tempo gives a look some life: slow songs breathe, fast ones move. Only on a look without effects of its own, while the lights follow a song
  function wants() {
    const l = look(now.scene), b = live && live.bpm; if (now.panic || Date.now() < editing && pending() || show.dyn === 'off' || !now.auto || !b || !l || l.fx.length || !live.song || now.scene !== wanted(live) || now.hold || Date.now() < quiet) return []; const full = show.dyn === 'full', big = ['chorus', 'bridge', 'inst'].includes(live.kind), calm = b < 84, fast = b >= 116, k = (full ? 1 : .55) * (big ? 1 : .5), of = r => show.rig.filter(f => starter.role(f) === r).map(f => f.id), back = of('back'), mv = of('mover'), o = [];
    if (back.length) o.push(!full ? { k: 'breathe', sp: calm ? 16 : 8, amt: .45 * k, who: back } : calm ? { k: 'wave', sp: 16, amt: .5 * k, who: back } : fast && big ? { k: 'chase', sp: 4, amt: .75 * k, who: back } : { k: 'wave', sp: fast ? 4 : 8, amt: .6 * k, who: back }); if (mv.length && full) o.push({ k: calm ? 'circle' : 'sweep', sp: calm ? 16 : fast ? 4 : 8, amt: (calm ? .25 : fast ? .6 : .4) * k, who: mv }); return o;
  }
  let busy = 0;
  function tick() {
    const t = Date.now(); if (from) { from.k = long ? (t - begun) / long : 1; if (from.k >= 1) from = null; dirty = true; }
    for (const id in flash) { const l = look(id), on = now.layers.includes(id), s = l ? Math.max(.04, l.kind === 'flash' ? on ? .04 : .25 : l.fade) : .1; const k = clamp(flash[id].k + (on ? 1 : -1) * EVERY / 1000 / s); if (k !== flash[id].k) { flash[id].k = k; dirty = true; } if (!on && k <= 0) delete flash[id]; }
    if (glide) { dirty = true; if (t - glide.t >= glide.ms) glide = null; } if (editing && t > editing) DO.edit(false);
    if (fogAt && (t > fogAt || t - fogFrom > 15000)) { fogAt = 0; dirty = true; news(); }   // a button that is not held any more, or a window that has gone
    for (const id in held) if (t > held[id]) { delete held[id]; layer(id, false); }
    { const w = wants(), key = JSON.stringify(w); if (key !== energy.key && energy.k > 0) energy.k = Math.max(0, energy.k - EVERY / 900); else { if (key !== energy.key) energy = { key, list: w, k: 0 }; if (w.length && energy.k < 1) energy.k = Math.min(1, energy.k + EVERY / 1500); } if (energy.k > 0 && !now.hold) dirty = true; }
    if (probe && t > probe.until) { probe = null; dirty = true; news(); }   // the window that was looking has gone
    if (which && t - which.at > which.ms) { which = null; dirty = true; }
    const l = look(now.scene), runs = !now.hold && ((l && l.fx.length) || now.handFx.length || which || Object.keys(flash).some(id => look(id) && look(id).fx.length)); if (runs) dirty = true;
    if (now.hold && !now.black && !dirty) { if (t - sent > 900) ship(true); return; }
    if (dirty || t < moving) { if (!now.hold || dirty === 'must') render(); dirty = false; ship(false); } else { picture(); if (t - sent > 900) ship(true); }
  }
  const buf = {};
  function render() {
    const T = beat(), gain = now.panic ? 1 : now.black ? 0 : now.master, seen = []; for (const u in buf) buf[u].fill(0);
    for (const f of show.rig) { const memo = {}, u = buf[f.u] = buf[f.u] || Buffer.alloc(512); seen.push(E.write(f, s => memo[s] || (memo[s] = at(f, s, T)), u, which && which.id === f.id ? 1 : (f.house ? 1 : gain) * (f.lv ?? 1), show.strobe)); }
    if (probe) { for (const u in buf) buf[u].fill(0); const u = buf[probe.u] = buf[probe.u] || Buffer.alloc(512); u.fill(110, probe.a - 1); for (const f of show.rig) if (f.fog) buf[f.u].fill(0, f.a - 1, f.a - 1 + f.ch.length); }   // looking for an address: every channel from here on, never a fog machine that LAMP knows
    frame = seen; if (++busy % 2 === 0) picture();
  }
  const picture = () => { if (frame) say({ f: frame, ...(watchU && buf[watchU] ? { u: watchU, d: [...buf[watchU]] } : {}) }); frame = null; };   // 20 times a second, and always the last one
  function ship(all) { const l = []; for (const u in buf) { const k = buf[u].toString('latin1'); if (all || k !== last[u]) { last[u] = k; l.push([+u, buf[u]]); } } if (l.length) { if (all || l.length === Object.keys(buf).length) sent = Date.now(); out.send(l); } }
  const clock = setInterval(() => { try { tick(); } catch (e) { console.error('Lights:', e); } }, EVERY), held = {};

  // ---- the rig
  const PLACE = { front: { z: 4, y: .85 }, back: { z: -3.6, y: .85 }, side: { z: -1.5, y: .7 }, floor: { z: -4.2, y: 0 }, hall: { z: 8, y: .9 } };
  function spot(where, i, n) { const r = show.room, p = PLACE[where] || PLACE.back, stand = where === 'floor', w = (stand ? r.sw * .8 : where === 'hall' ? r.w * .8 : r.sw * .9) / 2, x = where === 'side' ? (i % 2 ? 1 : -1) * (r.w / 2 - .4) : n < 2 ? 0 : -w + 2 * w * i / (n - 1), y = stand ? r.sh : r.h * p.y;
    return { at: point([x, y, p.z + (where === 'side' ? Math.floor(i / 2) * 1.2 : 0)]), stand, aim: point(where === 'front' ? [x * .7, r.sh + 1.5, -1.5] : where === 'side' ? [0, r.sh + 1, -1.5] : where === 'hall' ? [x, 0, 8] : stand ? [x, r.h * .8, -r.sd] : [x * .8, r.sh, -1.2]) }; }
  // the first place that is free; or the place that was found
  function room(size) { for (let u = 1; u <= 16; u++) { let a = 1; for (const f of show.rig.filter(f => f.u === u).sort((x, y) => x.a - y.a)) { if (f.a - a >= size) break; a = Math.max(a, f.a + f.ch.length); } if (a + size - 1 <= 512) return { u, a }; } return null; }
  function add(b) {
    const own = b.own && Array.isArray(b.own.ch) ? { lib: '', make: '', model: text(b.own.name, 60, 'My light'), kind: b.own.ch.includes('fog') ? 'fog' : b.own.ch.includes('pan') ? 'mover' : 'par', fog: b.own.ch.includes('fog'), mode: b.own.ch.length + 'ch', ch: b.own.ch.slice(0, 64).map(k => ['dim', 'r', 'g', 'b', 'w', 'a', 'u', 'l', 'ww', 'cw', 'pan', 'pan+', 'tilt', 'tilt+', 'fog', 'fan'].includes(k) ? { k, ...(k === 'fog' ? { r: [0, 255] } : {}) } : k === 'open' ? { k: 'x', d: 255 } : { k: 'x' }) } : null;
    const p = own && own.ch.length ? own : typeof b.lib === 'string' && lib.get(b.lib, b.mode); if (!p) return; const n = Math.round(num(b.n, 1, 40, 1)), name = text(b.name, 40) || p.model, had = show.rig.filter(f => f.name.replace(/ \d+$/, '') === name).length, where = own_(PLACE, b.where) ? b.where : 'back';
    for (let i = 0; i < n && show.rig.length < MOST; i++) { const at1 = Number.isInteger(b.a) ? clamp(b.a, 1, 512) + i * p.ch.length : 0, a = at1 ? at1 + p.ch.length <= 513 && { u: Number.isInteger(b.u) ? clamp(b.u, 1, 16) : 1, a: at1 } : room(p.ch.length); if (!a) break; show.rig.push({ id: free('f'), name: n + had > 1 ? `${name} ${had + i + 1}` : name, ...structuredClone(p), ...a, ...spot(where, i, n), yaw: 0, flip: {} }); }
  }
  const own_ = own;
  const ids = l => (Array.isArray(l) ? l : []).filter(id => light(id)), kindOf = k => ['scene', 'layer', 'flash'].includes(k) ? k : 'scene';
  const words = x => { const v = {}; if (!x || typeof x !== 'object') return v; for (const k of ['i', 'z', 's']) if (typeof x[k] === 'number') v[k] = +num(x[k], 0, 1).toFixed(3); if (hex(x.c)) v.c = hex(x.c); if (point(x.aim)) v.aim = point(x.aim); else if (typeof x.p === 'number' && typeof x.t === 'number') { v.p = num(x.p, -360, 360); v.t = num(x.t, -180, 180); } if (Number.isInteger(x.g)) v.g = clamp(x.g, 0, 15); return v; };
  const fxOf = l => (Array.isArray(l) ? l : []).filter(x => x && own(E.FX, x.k)).slice(0, 8).map(x => ({ k: x.k, sp: num(x.sp, .25, 64, 4), amt: num(x.amt, 0, 1, 1), who: ids(x.who), ...(Array.isArray(x.cols) ? { cols: x.cols.map(hex).filter(Boolean).slice(0, 8) } : {}) }));
  // what the lights are set to now, in the words of a look: the look that is on, with what was changed by hand
  function taken(l) { const v = {}; for (const f of show.rig) { if (f.fog) continue; const b = { ...(l && own(l.v, f.id) ? l.v[f.id] : {}) }, h = now.hand[f.id] || {}; if (h.aim) { delete b.p; delete b.t; } if (h.p !== undefined) delete b.aim; const x = { ...b, ...h }; if (Object.keys(x).length) v[f.id] = x; } return { v, fx: [...(l && !now.fxOwn ? l.fx : []), ...now.handFx].slice(0, 8) }; }
  const revert = (ks, ms) => { const l = look(now.scene); for (const k of ks) { const v = kept(l, k) ?? before[k]; if (v === undefined) continue; if (k === 'haze') now.haze = v; if (k === 'house') setHouse(v, ms); } }, drop = ms => { const ks = Object.keys(now.whole); clear(); revert(ks, ms); before = {}; };

  const DO = {
    add: b => change(() => add(b)),
    fix: b => change(() => { const l = ids(b.ids); if (!l.length) return false; for (const [i, id] of l.entries()) { const f = light(id); if (b.name !== undefined && l.length === 1) f.name = text(b.name, 40) || f.name; if (b.move && point(b.move)) f.at = point(f.at.map((x, k) => x + b.move[k])); if (point(b.at)) f.at = point(b.at); for (const [k, n] of [['x', 0], ['y', 1], ['z', 2]]) if (typeof b[k] === 'number') f.at[n] = +num(b[k], -60, 60).toFixed(2); if (point(b.aim)) f.aim = point(b.aim); if (typeof b.yaw === 'number') f.yaw = num(b.yaw, -180, 180); if (typeof b.stand === 'boolean') f.stand = b.stand; if (typeof b.house === 'boolean' && !f.fog) { if (b.house) { f.house = true; delete now.hand[id]; } else delete f.house; } if (b.flip && typeof b.flip === 'object') f.flip = { pan: !!b.flip.pan, tilt: !!b.flip.tilt }; if (Number.isInteger(b.u)) f.u = clamp(b.u, 1, 16); if (Number.isInteger(b.a)) f.a = clamp(b.a + i * f.ch.length, 1, 513 - f.ch.length); if (b.where) Object.assign(f, spot(b.where, i, l.length)); if (typeof b.mode === 'string' && f.lib) { const p = lib.get(f.lib, b.mode); if (p) { f.mode = p.mode; f.ch = p.ch; delete f.has; f.a = clamp(f.a, 1, 513 - f.ch.length); } } } }),
    swap: b => change(() => { const [x, y] = ids(b).map(light); if (!x || !y || x === y) return false; for (const k of ['at', 'aim', 'yaw', 'stand']) [x[k], y[k]] = [y[k], x[k]]; }),   // the light that blinks hangs where the other one is drawn
    remove: b => change(() => { const l = ids(b); if (!l.length) return false; show.rig = show.rig.filter(f => !l.includes(f.id)); for (const k of show.looks) if (!k.auto) for (const id of l) delete k.v[id]; for (const id of l) delete now.hand[id]; }),
    example: () => show.rig.length || change(() => { for (const [l, mode, name, n, where] of starter.EXAMPLE) add({ lib: l, mode, name, n, where }); now.haze = .4; }),
    room: b => change(() => { const r = show.room; for (const [k, a, z] of [['w', 4, 60], ['d', 5, 80], ['h', 2.4, 25], ['sw', 2, 50], ['sd', 1, 30], ['sh', 0, 3], ['screens', 0, 3]]) if (typeof b[k] === 'number') r[k] = num(b[k], a, z); r.screens = Math.round(r.screens); for (const k of ['wall', 'floor']) if (hex(b[k])) r[k] = hex(b[k]); if (typeof b.seats === 'boolean') r.seats = b.seats; if (!r.own) r.things = things(r); }),
    // things that stand in the room: { add: kind }, { id, … }, { remove: id }, or { again: true } for LAMP's own set
    thing: b => change(() => { const r = show.room, l = r.things; if (b.again) { r.things = things(r); r.own = false; return; } r.own = true; const id = () => { let n = 1; while (r.things.some(x => x.id === 't' + n)) n++; return 't' + n; }, sets = { riser: { w: 2.4, d: 2, h: .4 }, screen: { w: 4 }, truss: { w: 8 }, seats: { w: 6, d: 4 } };
      // another band on the stage; screens, seats and what hangs stay
      if (own(STAGES, b.stage)) { r.things = l.filter(x => ['screen', 'seats', 'truss', 'cross', 'speaker'].includes(x.k)); for (const [k, x, z] of STAGES[b.stage]) r.things.push({ id: id(), k, at: point([r.sw / 2 * x, k === 'person' && b.stage === 'choir' && z > .7 ? .4 : 0, -r.sd * z]), yaw: 0, s: 1, ...sets[k], ...(k === 'riser' ? { w: +(r.sw * .66).toFixed(1), d: 1.2 } : {}) }); return; }
      if (Number.isInteger(b.screens)) { r.screens = clamp(b.screens, 0, 3); const was = l.filter(x => x.k === 'screen').map(x => x.show).filter(Boolean); r.things = l.filter(x => x.k !== 'screen'); things(r).filter(x => x.k === 'screen').forEach((x, i, all) => { const side = all.length > 1 && (i === 0 || i === all.length - 1); r.things.push({ ...x, id: id(), ...(l.some(y => y.k === 'screen' && y.proj) ? { proj: true } : {}), ...(side && was[0] ? { show: was[0] } : {}) }); }); return; }
      if (b.copy) { const x = l.find(x => x.id === b.copy); if (!x || l.length >= 80) return false; l.push({ ...structuredClone(x), id: id(), at: point([x.at[0] + .8, x.at[1], x.at[2]]) }); return; } if (THINGS.includes(b.add)) { if (l.length >= 80) return false; const k = b.add, up = { screen: 2.6, truss: 5, cross: 2.2 }[k] || 0; l.push({ id: id(), k, at: point(b.at) || [0, up, k === 'seats' ? 3 : ['screen', 'cross'].includes(k) ? +(-r.sd - .42).toFixed(2) : -1], yaw: 0, s: 1, ...sets[k] }); return; } if (b.remove) { r.things = l.filter(x => x.id !== b.remove); return; }
      const x = l.find(x => x.id === b.id); if (!x) return false; if (point(b.move)) x.at = point(x.at.map((v, i) => v + b.move[i])); if (typeof b.y === 'number') x.at = point([x.at[0], num(b.y, 0, 25), x.at[2]]); if (typeof b.yaw === 'number') x.yaw = num(b.yaw, -180, 180); for (const [k, a, z] of [['s', .3, 4], ['w', .3, 40], ['d', .3, 40], ['h', .05, 6]]) if (typeof b[k] === 'number' && (k === 's' || k in x)) x[k] = num(b[k], a, z); if (hex(b.col)) x.col = hex(b.col); if (x.k === 'screen' && isId(b.show)) { if (b.show) x.show = b.show; else delete x.show; } if (x.k === 'screen' && typeof b.proj === 'boolean') { if (b.proj) x.proj = true; else delete x.proj; } }),   // show: '' the main screen, 'off', or a screen added in LAMP
    // a scan of the real room (public/lights-scan.js). The scan itself is a file of its own; here is how it stands
    scan3: b => change(() => { const r = show.room; if (b.remove) { delete r.scan; return; } const s = r.scan = { on: true, s: 1, at: [0, 0, 0], yaw: 0, rx: 0, rz: 0, dark: .3, n: 0, v: 0, ...r.scan }; if (typeof b.on === 'boolean') s.on = b.on; if (point(b.at)) s.at = point(b.at); if (point(b.move)) s.at = point(s.at.map((x, i) => x + b.move[i])); for (const [k, a, z] of [['s', .001, 1000], ['yaw', -180, 180], ['rx', -360, 360], ['top', 0, 1000], ['rz', -180, 180], ['dark', 0, 1], ['n', 0, 1e7], ['v', 0, 1e15]]) if (typeof b[k] === 'number') s[k] = num(b[k], a, z); }),
    out: b => change(() => { const o = show.out; if (['artnet', 'sacn', 'usb'].includes(b.kind)) { if (b.kind !== o.kind) delete o.first; o.kind = b.kind; } if (b.ip === '' || makeOut.isIp(b.ip)) o.ip = b.ip; if (typeof b.port === 'string') o.port = b.port.slice(0, 100); if (Number.isInteger(b.first)) o.first = clamp(b.first, o.kind === 'artnet' ? 0 : 1, o.kind === 'usb' ? 16 : 32000); }) || out.set(show.out),
    scan: () => { boxes = out.boxes(); out.look(); news(); },
    power: b => { now.power = b === true; out.set(show.out); out.power(now.power); last = {}; wake(); news(); },
    strobe: b => change(() => { show.strobe = b === true; }), dyn: b => change(() => { if (['off', 'gentle', 'full'].includes(b)) show.dyn = b; }), tempo: b => { show.tempo = num(b, 30, 240, show.tempo); save(); news(); },
    which: b => { const id = b && b.id || b; which = light(id) ? { id, at: Date.now(), ms: b.id ? 60000 : 4000 } : null; wake(); },
    // how much of its light a lamp gives, under everything else: the faders. Not in Undo, or a slide of the finger would fill it
    level: b => { for (const id of ids(b.ids)) { const v = num(b.v, 0, 1, 1); if (v >= 1) delete light(id).lv; else light(id).lv = +v.toFixed(3); } save(); wake(); news(400); },
    // looking for the address of a light: channels a to 512 of one universe are on, all else is off. Asked for again and again while somebody looks
    probe: b => { const was = probe && probe.u + '.' + probe.a; probe = b && Number.isInteger(b.a) && Number.isInteger(b.u) ? { u: clamp(b.u, 1, 16), a: clamp(b.a, 1, 512), until: Date.now() + 3000 } : null; if (was !== (probe && probe.u + '.' + probe.a)) { wake(); news(); } }, see: () => wake(), levels: b => { watchU = Number.isInteger(b) ? clamp(b, 0, 16) : 0; wake(); },
    // playing
    play: b => { const l = look(b); if (!l) return; if (l.kind === 'scene') play(b); else if (l.kind === 'layer') layer(b, !now.layers.includes(b)); },
    tap: b => { const l = look(b); if (l && l.kind === 'flash') { layer(b, true); held[b] = Date.now() + 500; } else DO.play(b); },   // from a MIDI pad: there is no letting go
    flash: b => { const l = b && look(b.id); if (!l || l.kind !== 'flash') return; if (b.on) { if (!now.layers.includes(b.id)) layer(b.id, true); held[b.id] = Date.now() + 1000; } else { delete held[b.id]; layer(b.id, false); } },   // the window says so again and again while it is held
    fog: b => { if (b === true) { if (!fogAt) fogFrom = Date.now(); if (Date.now() - fogFrom < 15000) fogAt = Date.now() + 1000; } else fogAt = 0; wake(); }, haze: b => { now.haze = num(b, 0, 1, now.haze); wake(); news(); },
    house: b => { setHouse(b); wake(); news(); },   // the lights over the seats: in the picture, and on DMX for every lamp that is marked as one. Blackout and master never reach them; a preset does only if it was given a level for them
    // everything that flashes, moves or smokes stops, and the stage gets plain light. Pressed again, the lights go back to the preset
    panic: b => { const on = b === true; if (on === now.panic) return; if (on) { probe = which = null; fogAt = 0; now.haze = 0; now.hold = now.black = false; now.layers = []; flash = {}; clear(); glide = null; from = null; energy = { key: '', list: [], k: 0 }; now.panic = true; }
      else { const T = beat(), v = {}; for (const f of show.rig) for (const s of E.spots(f)) v[f.id + '/' + s] = at(f, s, T); now.panic = false; from = { v, k: 0 }; begun = Date.now(); long = 1200; quiet = begun + long + 1000; if (now.master < .05) now.master = 1; } dirty = 'must'; wake(); news(); },
    master: b => { now.master = num(b, 0, 1, now.master); wake(); news(); }, black: b => { now.black = b === true; dirty = 'must'; if (now.hold) { render(); ship(false); } wake(); news(); }, hold: b => { now.hold = b === true; wake(); news(); },
    auto: b => { now.auto = b === true; if (now.auto) { const id = wanted(live); if (id) play(id); } news(); }, off: () => { for (const id of [...now.layers]) layer(id, false); drop(); wake(); news(); },
    // making looks
    hand: b => { const v = words(b.v); for (const id of ids(b.ids)) { const h = now.hand[id] = { ...now.hand[id] }; if (v.aim) { delete h.p; delete h.t; } if (v.p !== undefined) delete h.aim; Object.assign(h, v); } wake(); news(); },
    // a list: on top of the preset's own effects. { set: list }: instead of them, so that an effect that was saved can be changed or taken away
    fx: b => { const l = look(now.scene), set = b && Array.isArray(b.set); now.handFx = fxOf(set ? b.set : b); now.fxOwn = set && !!l; if (now.fxOwn && JSON.stringify(now.handFx) === JSON.stringify(fxOf(l.fx))) { now.fxOwn = false; now.handFx = []; } wake(); news(); }, drop: () => { const was = missed; drop(); missed = false; wake(); if (was) again(); news(); },
    // haze, house lights and fade of the preset: a number, or null for "leave it as it is"
    whole: b => { if (!b || typeof b !== 'object') return; const l = look(now.scene), o = { ...now.whole }; for (const [k, top] of [['haze', 1], ['house', 1], ['fade', 60]]) { if (!own(b, k) || b[k] !== null && !Number.isFinite(b[k]) || k === 'fade' && b[k] === null) continue; const v = b[k] === null ? null : +num(b[k], 0, top, 0).toFixed(3); if (k !== 'fade' && !own(before, k)) before[k] = k === 'haze' ? now.haze : show.house; if (v === kept(l, k)) delete o[k]; else o[k] = v; if (v === null) revert([k]); else if (k === 'haze') now.haze = v; else if (k === 'house') setHouse(v); } now.whole = o; wake(); news(); },
    // the window says so every other second while changes wait for Save; without it (another page, a window that has gone) the slides lead again
    edit: b => { editing = b === true ? Date.now() + 5000 : 0; if (!editing && missed) { missed = false; again(); } },
    // opens an effect or a flash, to change it
    open: b => { const l = look(b); if (!l) return; if (l.kind === 'scene') return play(b); drop(); now.hand = Object.fromEntries(Object.entries(structuredClone(l.v)).filter(([id]) => light(id))); now.handFx = structuredClone(l.fx); now.open = l.id; wake(); news(); },
    save: b => { let id = ''; change(() => { const old = look(b.id), kind = old ? old.kind : kindOf(b.kind), on = look(now.scene), lit = own(now.whole, 'fade') || !!now.open || now.fxOwn || now.handFx.length || Object.keys(now.hand).length, t = taken(kind === 'scene' && !now.open ? on : null), w = {}; if (kind !== 'scene') t.fx = fxOf(now.handFx);
      if (old && kind === 'scene' && !pending()) return false; if (kind === 'scene') { for (const k of ['haze', 'house']) { const v = own(now.whole, k) ? now.whole[k] : kept(on, k); if (v !== null) w[k] = v; if (old) delete old[k]; } if (own(now.whole, 'fade')) w.fade = now.whole.fade; else if (!old && on) w.fade = on.fade; }
      if (old && kind === 'scene' && !lit) { Object.assign(old, w); id = old.id; return; }   // only haze or house lights: LAMP's own preset still follows the rig
      if (old) { if (kind !== 'scene' && now.open !== old.id) { t.v = { ...old.v, ...t.v }; t.fx = t.fx.length ? t.fx : old.fx; } Object.assign(old, t, w, { auto: false }); id = old.id; } else { if (show.looks.length >= 120) return false; id = free('l'); show.looks.push({ id, name: text(b.name, 40) || 'New look', col: hex(b.col) || '#8b93a1', fade: 2, kind, auto: false, ...t, ...w }); } }); if (!id) return; clear(); before = {}; missed = false; from = null; if (look(id).kind === 'scene') now.scene = id; wake(); news(); },
    look: b => change(() => { const l = look(b.id); if (!l) return false; if (b.name !== undefined) l.name = text(b.name, 40) || l.name; if (typeof b.fade === 'number') { l.fade = num(b.fade, 0, 60); l.auto = false; } if (hex(b.col)) l.col = hex(b.col); if (Array.isArray(b.fx)) { l.fx = fxOf(b.fx); l.auto = false; } if (typeof b.to === 'number') { const i = show.looks.indexOf(l); show.looks.splice(i, 1); show.looks.splice(clamp(Math.round(b.to), 0, show.looks.length), 0, l); } }),
    // a key of the computer for a preset or for a button: one key each (public/lights-settings.js has the keys nobody has chosen)
    key: b => change(() => { if (b.reset) { show.keys = {}; return; } const k = typeof b.k === 'string' ? b.k.toLowerCase() : ''; if (!/^(\S|f([1-9]|1[0-2]))$/u.test(k) || typeof b.to !== 'string' || b.to && !(/^do:(black|hold|off|next|prev|panic)$/.test(b.to) || b.to.startsWith('look:') && look(b.to.slice(5)))) return false; const o = { ...show.keys }; if (b.to) for (const x of Object.keys(o)) if (o[x] === b.to) delete o[x]; o[k] = b.to; if (Object.keys(o).length > 100) return false; show.keys = o; }),
    forget: b => change(() => { const l = look(b); if (!l) return false; for (const k of Object.keys(show.keys || {})) if (show.keys[k] === 'look:' + b) { show.keys = { ...show.keys }; delete show.keys[k]; } show.looks = show.looks.filter(x => x !== l); if (now.open === b) clear(); if (now.scene === b) now.scene = ''; now.layers = now.layers.filter(x => x !== b); }),
    starters: () => change(() => { const keep = show.looks.filter(l => !starter.make(show.rig).some(m => m.id === l.id)); show.looks = [...starter.make(show.rig), ...keep]; }),
    // which look a part of the service gets: for every verse, or for this song only
    kind: b => change(() => { if (!KINDS.includes(b.kind)) return false; show.follow.kinds[b.kind] = look(b.look) ? b.look : ''; }) || again(),
    cue: b => change(() => { const s = String(b.song); if (!/^\d{1,15}$/.test(s) || typeof b.sec !== 'string' || !b.sec || b.sec.length > 100 || b.sec === '__proto__') return false; const o = show.follow.songs[s] = own(show.follow.songs, s) ? show.follow.songs[s] : {}; if (look(b.look)) o[b.sec] = b.look; else delete o[b.sec]; if (!Object.keys(o).length) delete show.follow.songs[s]; }) || again(),
    // the file was changed by Google Drive (lib/drive.js): read it again. It can be taken back
    reload: () => { if (!file) return; try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (!s || !Array.isArray(s.rig) || !Array.isArray(s.looks) || !s.room) return; clearTimeout(saving); saving = 0; undo.push(JSON.stringify(show)); show = { ...show, ...s, cid: show.cid, out: show.out }; if (!Array.isArray(show.room.things)) show.room.things = things(show.room); } catch { return; } if (!look(now.scene)) now.scene = ''; now.layers = now.layers.filter(look); clear(); from = null; wake(); news(); },
    undo: () => { const s = undo.pop(); if (!s) return; show = { ...JSON.parse(s), house: show.house }; if (!look(now.scene)) now.scene = ''; if (now.open && !look(now.open)) clear(); now.layers = now.layers.filter(look); out.set(show.out); save(); wake(); news(); },
  };
  const again = () => { if (now.auto && live) { const id = wanted(live); if (id) play(id); } };
  out.set(show.out); if (now.power) out.power(true); news(); process.on('exit', () => { if (saving) put(); });
  return {
    live: hear, stop() { clearInterval(clock); clearTimeout(due); put(); out.close(); },
    do(b) { let n = 0; for (const k of Object.keys(b)) { if (!Object.hasOwn(DO, k) || ++n > 6) continue; const v = b[k]; if (['add', 'fix', 'room', 'out', 'hand', 'save', 'look', 'kind', 'cue', 'thing', 'scan3', 'level', 'key'].includes(k) && (!v || typeof v !== 'object' || Array.isArray(v))) continue; try { DO[k](v); } catch (e) { console.error('Lights,', k + ':', e.message); } } },
  };
};
