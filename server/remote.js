// The phone remote (/remote.html): off until the operator turns it on. Every request carries the PIN; ten wrong ones lock that phone out for five minutes.
const { randomInt, randomBytes, createHash } = require('crypto'), bible = require('../lib/bible'), guard = require('./guard');

module.exports = ({ db, live, md: MD, passes }) => {
  const folders = require('./folders')(db);
  const cfg = () => ({ on: false, pin: '', md: false, mdPin: '', lead: false, leadPin: '', voice: false, keys: false, band: true, only: false, code: '', ...db.setGet('remote', {}) }), tries = guard.pins(), newPin = (...other) => { let p; other.push(db.setGet('lightremote', {}).pin); do p = String(randomInt(100000, 1000000)); while (other.includes(p)); return p; };
  const setup = b => { const c = cfg(); if (b.newPin || b.newMdPin || b.newLeadPin) tries.forget(); if ('on' in b) c.on = !!b.on; if (b.newPin || (c.on && !c.pin)) c.pin = newPin(c.mdPin, c.leadPin);
    if ('md' in b) c.md = !!b.md; if (b.newMdPin || (c.md && !c.mdPin)) c.mdPin = newPin(c.pin, c.leadPin);   // the music director's phone, see md.js
    if ('lead' in b) c.lead = !!b.lead; if (b.newLeadPin || (c.lead && !c.leadPin)) c.leadPin = newPin(c.pin, c.mdPin);   // the worship leader: the same page with fewer powers (LEAD)
    if ('voice' in b) c.voice = !!b.voice; if ('keys' in b) c.keys = !!b.keys; if ('band' in b) c.band = !!b.band;   // the MD may change the key; team messages (band.js).
    if ('only' in b) c.only = !!b.only; if (b.newCode || c.only && !c.code) { c.code = door.make(); door.forget(); }   // who may read at all (door.js)
    db.setSet('remote', c); if (b.newPin) passes.forget('remote'); if (b.newMdPin) passes.forget('md'); if (b.newLeadPin) passes.forget('lead'); if (typeof b.out === 'string') passes.out(b.out); if (['md', 'lead', 'voice', 'keys', 'band', 'newMdPin', 'newLeadPin'].some(k => k in b)) { if (!c.md || 'keys' in b && !c.keys) live.calm(); else live.bcast(); } return c; };
  const door = require('./door')({ cfg });
  let salt = randomBytes(16).toString('hex'); const fresh = () => { salt = randomBytes(16).toString('hex'); };   // fresh: a remote was signed out, so its way to the pictures ends too.
  // lets a phone with the PIN load slide pictures; changes with the PIN
  const key = () => createHash('sha256').update(salt + cfg().pin).digest('hex').slice(0, 24);
  const shown = p => ({ slides: p.slides.map(live.withPic), files: live.presFiles(p) });
  const askBible = (p, q, sent, method = 'GET') => new Promise(ok => bible.route(db, { method }, p, new URL('http://x' + p + '?' + q), async () => sent, (code, o) => ok(o), true));
  const count = v => Number.isInteger(v) && v >= 0;

  // what a phone may ask for. One that returns nothing is followed by what is live now
  const DO = {
    search: b => ({ songs: db.search(String(b.q || '').slice(0, 100), { all: true }) }),
    named: b => ({ l: require('../lib/named')(db, (Array.isArray(b.l) ? b.l : []).slice(0, 100).map(t => String(t).slice(0, 200))) }),   // the songs that team messages name
    preslist: () => ({ k: key(), list: (pins => db.presList().map(x => ({ ...x, pin: pins.includes(x.id) })))(folders.ids('pinned')).sort((a, b) => b.pin - a.pin).map(x => { const p = db.presGet(x.id), f = p && p.slides[0]; return { ...x, ...(f ? shown({ slides: [f] }) : {}) }; }) }),
    presget: b => { const p = db.presGet(+b.id); return p ? { k: key(), ...shown(p) } : { error: 'That presentation has gone.' }; },
    msginfo: () => ({ msg: live.state.msg, quick: live.phrases(), screens: [{ id: 'main', name: 'Main screen' }, { id: 'phones', name: 'Musicians’ phones', def: true }, ...live.screens().map(x => ({ id: x.id, name: x.name, def: x.type === 'stage' }))] }),
    msg: b => { live.setMsg(b); return DO.msginfo(); },
    bible: b => { const q = String(b.q || '').slice(0, 100), ver = 'ver=' + encodeURIComponent(String(b.ver || '').slice(0, 40)); return q ? askBible('/api/bible/search', ver + '&q=' + encodeURIComponent(q), {}) : askBible('/api/bible/status', ver, {}); },
    biblelive: async b => { const r = await askBible('/api/bible/passage', '', { ver: b.ver, bookId: b.bookId, verses: Array.isArray(b.verses) ? b.verses : [] }, 'POST'); if (r.id) live.go({ presId: r.id }); },
    preslive: b => { if (!db.presGet(+b.id)) return; live.go({ presId: +b.id }); if (count(b.slide) && b.slide) live.go({ slide: b.slide }); if (count(b.step) && b.step) live.go({ step: b.step }); },
    live: b => { if (db.get(+b.id)) live.go({ songId: +b.id }); },
    medialist: () => ({ k: key(), list: db.mediaList().filter(m => m.scope === 'media').map(({ id, name, type, file }) => ({ id, name, type, file })) }),
    medialive: b => { if (db.mediaGet(+b.id)) live.go({ mediaId: +b.id }); },
    list: b => MD.list(b), item: b => MD.item(b),   // the open service, as on the MD's page
    talk: b => { const t = b.talk && typeof b.talk === 'object' ? b.talk : {}; live.go({ talk: { on: t.on, mins: t.mins, add: t.add, until: t.until, reset: t.reset, head: t.head } }); },   // the speaker's timer
    go: b => { const m = {}; if (count(b.slide)) m.slide = b.slide; if (count(b.step)) m.step = b.step; if (typeof b.blank === 'boolean') m.blank = b.blank; live.go(m); },
  };
  const now = () => {
    const { song, pres, media, slide, step, blank, lps } = live.state;
    return { now: Date.now(), talk: live.state.talk, md: cfg().md, ld: cfg().lead, asks: cfg().band, lang: live.genCfg().lang, loop: !!(live.state.loop && !live.state.cued), slide, step, blank, lps, k: key(), part: live.state.part || '', title: (song || pres || {}).title || (media || {}).name || '', song: song && { body: song.body }, media: media && { type: media.type, file: media.file }, pres: pres && shown(pres) };   // with pictures, or image slides are blank
  };

  // the worship leader (v3.6.3): sections, the service, the order and the calls to the band. No chords, no key, no metronome, no pad
  const LEAD = ['list', 'say', 'item', 'cue', 'section', 'loop', 'again', 'step', 'plan', 'keep'];
  async function answer(b, ip) {
    const ld = b.as === 'lead', md = b.as === 'md', who = ip + (md ? ' md' : ld ? ' lead' : ''), c = cfg(), pin = ['string', 'number'].includes(typeof b.pin) ? String(b.pin) : '', real = md ? c.mdPin : ld ? c.leadPin : c.pin, no = error => ({ denied: true, error });
    if (md && !c.md) return no('MD mode is switched off in LAMP, under Settings, Connections.');
    if (ld && !c.lead) return no('The worship leader’s page is switched off in LAMP, under Settings, Connections.');
    if (!md && !ld && !c.on) return no('The phone remote is switched off in LAMP, under Settings, Connections.');
    const role = md ? 'md' : ld ? 'lead' : 'remote'; let pass = '';
    if (passes.is(pin)) { if (!passes.check(role, pin)) return no('This phone was signed out. Type the PIN to come in again.'); }   // a pass cannot be guessed, so a wrong one is not counted, and others' wrong PINs do not lock it out
    else {
      if (tries.wait(who)) return no('Too many wrong PINs. Try again in a few minutes.');
      if (!real || !guard.same(pin, real)) { tries.wrong(who); return no('Wrong PIN.'); }
      tries.right(who); if (b.sign !== true) return no('Type the PIN to come in again.'); pass = passes.sign(role, b.dev);   // the PIN signs in, and does nothing else
    }
    if (b.do === 'leave') { passes.out(passes.id(role, pass || pin)); return { ok: 1 }; }   // Sign out on the phone itself
    { const { sign, dev, pin: _, ...x } = b; b = x; } const r = await act(b, md, ld); return pass ? { ...r, pass } : r;
  }
  async function act(b, md, ld) {
    if (ld) { if (b.do === 'keep') { const { swaps, bpm, ...x } = b; b = x; } return (LEAD.includes(b.do) && MD[b.do](b)) || { ok: 1 }; }
    if (md) return (Object.hasOwn(MD, b.do) && !['tell', 'names', 'settle'].includes(b.do) && MD[b.do](b)) || { ok: 1 };
    return (Object.hasOwn(DO, b.do) && await DO[b.do](b)) || now();
  }
  // a device that is signed in as the MD, on its open line (server/index.js): its pass must still be good
  const isMd = pin => cfg().md && passes.check('md', pin), isLead = pin => cfg().lead && passes.check('lead', pin), isRemote = pin => cfg().on && passes.check('remote', pin);
  return { isMd, isLead, isRemote, door, fresh, answer, cfg, setup, allows: k => cfg().on && !!k && guard.same(k, key()) };
};
