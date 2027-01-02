// The lighting remote (v4.2): a phone page for whoever does the lights (/light, public/lights-remote.html). It has its own switch and PIN, and an open line of its own (?light).
// It is kept apart from the phones of the music side on purpose: this PIN opens nothing but what is written in may() below, and the PINs of the remote, the music director and the worship leader open nothing here.
// What it may not do: send to the real lights or stop that, add or remove lights, change addresses, the light box or Settings. That stays at the computer.
const { randomInt } = require('crypto'), guard = require('./guard');
const num = v => typeof v === 'number' && Number.isFinite(v), is = (v, t) => typeof v === t, ids = v => Array.isArray(v) ? v.filter(x => is(x, 'string')).slice(0, 200) : [], point = v => Array.isArray(v) && v.length === 3 && v.every(num) ? v : undefined;
const id = v => is(v, 'string') && v.length < 41;
const MAY = {
  play: v => id(v) ? v : undefined, which: v => id(v) ? v : undefined, flash: v => v && id(v.id) ? { id: v.id, on: v.on === true } : undefined,
  ...Object.fromEntries(['fog', 'black', 'hold', 'auto', 'panic'].map(k => [k, v => is(v, 'boolean') ? v : undefined])), ...Object.fromEntries(['haze', 'house', 'master'].map(k => [k, v => num(v) ? v : undefined])), ...Object.fromEntries(['off', 'drop', 'undo'].map(k => [k, () => 1])),
  level: v => v && num(v.v) ? { ids: ids(v.ids), v: v.v } : undefined,
  hand: v => { if (!v || !v.v || !is(v.v, 'object')) return; const o = {}; for (const k of ['i', 'z']) if (num(v.v[k])) o[k] = v.v[k]; if (/^#[0-9a-f]{6}$/i.test(v.v.c)) o.c = v.v.c; if (point(v.v.aim)) o.aim = v.v.aim; return Object.keys(o).length ? { ids: ids(v.ids), v: o } : undefined; },
  fix: v => { if (!v) return; const o = { ids: ids(v.ids) }; for (const k of ['move', 'aim']) if (point(v[k])) o[k] = v[k]; return Object.keys(o).length > 1 ? o : undefined; },   // where a light hangs in the picture, and where it points when no preset says so
  save: v => v && id(v.id) && v.id ? { id: v.id } : undefined,   // into a preset that is there; a new one is made at the computer
};
const may = b => { const o = {}; if (b && is(b, 'object') && !Array.isArray(b)) for (const k of Object.keys(b).slice(0, 6)) if (Object.hasOwn(MAY, k)) { const v = MAY[k](b[k]); if (v !== undefined) o[k] = v; } return Object.keys(o).length ? o : null; };
// what the phone is told: no addresses, no light box, nothing of the service but what is live now
const slim = (up, s) => {
  if (!s || !s.show) return { up: false }; const { show, now, live, out } = s, l = show.looks.find(l => l.id === now.scene);
  return { up, rig: show.rig.map(f => ({ id: f.id, name: f.name, kind: f.kind, fog: !!f.fog, house: !!f.house, can: f.can, at: f.at, aim: f.aim, yaw: f.yaw || 0, px: f.px, lv: f.lv ?? 1 })), looks: show.looks.map(l => { const c = new Map(); for (const v of Object.values(l.v)) if (v.i > 0 && v.c) c.set(v.c, (c.get(v.c) || 0) + v.i); return { id: l.id, name: l.name, kind: l.kind, col: l.col, fade: l.fade, cols: [...c].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]) }; }),
    v: l ? l.v : {}, now: { scene: now.scene, layers: now.layers, hand: now.hand, master: now.master, black: now.black, hold: now.hold, auto: now.auto, haze: now.haze, panic: !!now.panic }, house: show.house ?? .3, undo: s.undo > 0, on: !!out.on, trouble: !!(out.on && out.why),
    room: { w: show.room.w, d: show.room.d, sw: show.room.sw, sd: show.room.sd, sh: show.room.sh, things: (show.room.things || []).map(({ id, k, at, yaw, w, d }) => ({ id, k, at, yaw, w, d })) }, live: live ? { title: live.title, sec: live.sec, next: live.next, lang: live.lang } : null };
};
module.exports = ({ db, parts, lines, others, passes, news = () => {} }) => {
  const cfg = () => ({ on: false, pin: '', ...db.setGet('lightremote', {}) }), tries = guard.pins();
  const right = pass => cfg().on && passes.check('light', pass), typed = pin => { const c = cfg(); return c.on && !!c.pin && guard.same(typeof pin === 'string' ? pin : '', c.pin); };   // right: the phone's own pass (passes.js); typed: the PIN, which only signs in
  function setup(b) {
    const c = cfg(); if ('on' in b) c.on = !!b.on; if (b.newPin || c.on && !c.pin) { do c.pin = String(randomInt(100000, 1000000)); while (others().includes(c.pin)); tries.forget(); } db.setSet('lightremote', c); if (b.newPin) passes.forget('light'); sweep(); return show();
  }
  function sweep() {
    for (const w of lines()) if (w.pin && !right(w.pin)) w.close();   // signed out, a new PIN, or switched off
  }
  const show = () => { const c = cfg(); return { on: c.on, pin: c.on ? c.pin : '', here: lines().filter(w => w.pin && right(w.pin)).length }; };
  let told = '', n = 0; const state = () => { const p = parts().now('lights'); return JSON.stringify({ type: 'light', s: slim(p.up, p.state) }); };
  const each = (s, want) => { for (const w of lines()) if (w.readyState === 1 && w.pin && (!want || w.watch) && right(w.pin)) w.send(s); };
  return {
    on: () => !!cfg().on,
    setup, show, may, sweep, tell(m) { if (m.part !== 'lights' || !lines().length) return; const s = state(); if (s !== told) { told = s; each(s); } },
    // how bright and which way, five times a second, for the plan on the phone
    see(m) { if (m.part !== 'lights' || !m.say || !m.say.f || !lines().some(w => w.watch) || ++n % 4) return; each(JSON.stringify({ type: 'light', f: m.say.f.map(x => x.slice(0, 7)) }), true); },
    hear(w, m, ip) {
      if (m.type !== 'light') return; const who = ip + ' light';
      if ('pin' in m) { const no = error => { w.pin = ''; w.send(JSON.stringify({ type: 'light', denied: true, error })); }; if (!cfg().on) return no('The lighting remote is switched off in LAMP, under Settings, Connections.'); if (passes.is(m.pin)) { if (!right(m.pin)) return no('This phone was signed out. Type the PIN to come in again.'); w.pin = m.pin; } else { if (tries.wait(who)) return no('Too many wrong PINs. Try again in a few minutes.'); if (!typed(m.pin)) { tries.wrong(who); return no('Wrong PIN.'); } tries.right(who); w.pin = passes.sign('light', m.dev); w.send(JSON.stringify({ type: 'light', pass: w.pin })); } news(); return w.send(state()); }
      if (!w.pin || !right(w.pin)) return w.close(); if (m.leave === true) return void passes.out(passes.id('light', w.pin)); if ('watch' in m) { w.watch = m.watch === true; if (w.watch) parts().ask('lights', { see: 1 }); } const o = may(m.do); if (o) parts().ask('lights', o);
    },
  };
};
Object.assign(module.exports, { may, slim });
