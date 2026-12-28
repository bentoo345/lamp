// The phone remote (/remote.html): off until the operator turns it on. Every request carries the PIN; ten wrong ones lock that phone out for five minutes.
const { randomInt, randomBytes, createHash } = require('crypto'), bible = require('../bible');

module.exports = ({ db, live }) => {
  const cfg = () => ({ on: false, pin: '', ...db.setGet('remote', {}) }), tries = new Map();
  const setup = b => { const c = cfg(); if ('on' in b) c.on = !!b.on; if (b.newPin || (c.on && !c.pin)) c.pin = String(randomInt(100000, 1000000)); db.setSet('remote', c); return c; };
  const salt = randomBytes(16).toString('hex');   // lets a phone with the PIN load slide pictures; changes with the PIN
  const key = () => createHash('sha256').update(salt + cfg().pin).digest('hex').slice(0, 24);
  const shown = p => ({ slides: p.slides.map(live.withPic), files: live.presFiles(p) });
  const askBible = (p, q, sent, method = 'GET') => new Promise(ok => bible.route(db, { method }, p, new URL('http://x' + p + '?' + q), async () => sent, (code, o) => ok(o), true));
  const count = v => Number.isInteger(v) && v >= 0;

  // what a phone may ask for. One that returns nothing is followed by what is live now
  const DO = {
    search: b => ({ songs: db.search(String(b.q || '').slice(0, 100), { all: true }) }),
    preslist: () => ({ k: key(), list: db.presList().map(x => { const p = db.presGet(x.id), f = p && p.slides[0]; return { ...x, ...(f ? shown({ slides: [f] }) : {}) }; }) }),
    presget: b => { const p = db.presGet(+b.id); return p ? { k: key(), ...shown(p) } : { error: 'That presentation has gone.' }; },
    msginfo: () => ({ msg: live.state.msg, quick: live.phrases(), screens: [{ id: 'main', name: 'Main screen' }, { id: 'phones', name: 'Musicians’ phones', def: true }, ...live.screens().map(x => ({ id: x.id, name: x.name, def: x.type === 'stage' }))] }),
    msg: b => { live.setMsg(b); return DO.msginfo(); },
    bible: b => { const q = String(b.q || '').slice(0, 100), ver = 'ver=' + encodeURIComponent(String(b.ver || '').slice(0, 40)); return q ? askBible('/api/bible/search', ver + '&q=' + encodeURIComponent(q), {}) : askBible('/api/bible/status', ver, {}); },
    biblelive: async b => { const r = await askBible('/api/bible/passage', '', { ver: b.ver, bookId: b.bookId, verses: Array.isArray(b.verses) ? b.verses : [] }, 'POST'); if (r.id) live.go({ presId: r.id }); },
    preslive: b => { if (!db.presGet(+b.id)) return; live.go({ presId: +b.id }); if (count(b.slide) && b.slide) live.go({ slide: b.slide }); if (count(b.step) && b.step) live.go({ step: b.step }); },
    live: b => { if (db.get(+b.id)) live.go({ songId: +b.id }); },
    go: b => { const m = {}; if (count(b.slide)) m.slide = b.slide; if (count(b.step)) m.step = b.step; if (typeof b.blank === 'boolean') m.blank = b.blank; live.go(m); },
  };
  const now = () => {
    const { song, pres, media, slide, step, blank, lps } = live.state;
    return { now: Date.now(), lang: live.genCfg().lang, slide, step, blank, lps, k: key(), title: (song || pres || {}).title || (media || {}).name || '', song: song && { body: song.body }, pres: pres && shown(pres) };   // with pictures, or image slides are blank
  };

  async function answer(b, ip) {
    const c = cfg(), t = tries.get(ip) || { n: 0, until: 0 }, no = error => ({ denied: true, error });
    if (!c.on) return no('The phone remote is switched off in LAMP, under Settings, Connections.');
    if (t.until > Date.now()) return no('Too many wrong PINs. Try again in a few minutes.');
    if (String(b.pin) !== c.pin) { if (++t.n >= 10) { t.n = 0; t.until = Date.now() + 300000; } tries.set(ip, t); return no('Wrong PIN.'); }
    tries.delete(ip);
    return (Object.hasOwn(DO, b.do) && await DO[b.do](b)) || now();
  }
  return { answer, cfg, setup, allows: k => cfg().on && k === key() };
};
