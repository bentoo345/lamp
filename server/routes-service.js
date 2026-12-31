// Services, what is live, messages, Recently deleted, the song history and music. How routes work: see api.js
const openOS = require('../lib/platform'), spotify = require('../lib/spotify'), merge = require('../lib/merge');
// Spotify and other music links: https addresses, or spotify: ones as the app copies them
const musicLink = s => {
  s = String(s || '').trim().slice(0, 500); if (spotify.uri(s) && s.startsWith('spotify:')) return s;
  try { const u = new URL(s); if (u.protocol !== 'https:' || !u.hostname.includes('.')) return ''; const m = u.hostname === 'open.spotify.com' && /\/(track|album|playlist|artist|episode|show)\/(\w+)/.exec(u.pathname); return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : u.href; } catch { return ''; }
};

module.exports = ({ db, live, files, fonts, drive, changed, exported }) => {
  const check = require('./check')({ db, files, fonts, live });
  const GONE = { error: 'That service is no longer here.' };
  const all = () => { const l = db.services().map(({ items, ...s }) => ({ ...s, n: items.filter(x => x.t !== 'head').length })); return { open: db.service(db.setGet('service.open', '')), list: l.filter(s => !s.tpl), templates: l.filter(s => s.tpl) }; };
  const save = b => { const s = db.saveService(b); if (b.open) db.setSet('service.open', s.uid); if (live.state.song || s.uid === live.state.svc) live.bcast(); return s; };   // the backgrounds of what is live, or the note for the band, may have changed
  const linkOf = id => { const r = db.mediaGet(+id); return r && r.type === 'link' ? musicLink(r.file) : ''; };
  return {
    'GET /api/services': all,
    'POST /api/services': async q => {   // was: the items this window started from. If another window or computer has changed them since, the two are put together, as for Google Drive
      const { was, ...b } = await q.body(), cur = was && b.items && b.uid && db.service(b.uid), keyed = l => l.every(x => x && x.k); if (!cur || JSON.stringify(cur.items) === JSON.stringify(was) || ![was, cur.items, b.items].every(keyed)) return save(b);
      return { ...save({ ...b, items: merge.list(was, b.items, cur.items, true) }), both: true }; },
    'GET /api/services/check': q => { const s = db.service(q.get('uid')); return s ? { list: check(s) } : GONE; },   // before it starts: check.js
    'GET /api/services/items': q => db.service(q.get('uid')) || GONE,   // one service, without opening it
    'POST /api/services/open': async q => { const b = await q.body(); if (b.uid && !db.service(b.uid)) return GONE; db.setSet('service.open', b.uid || ''); return all(); },
    'POST /api/services/add': async q => { const b = await q.body(), s = db.service(b.uid); return s && Array.isArray(b.items) ? save({ uid: s.uid, items: [...s.items, ...b.items] }) : GONE; },   // to a service that need not be the one that is open
    // a template: a service kept to start others from. One with the same name is replaced
    'POST /api/services/template': async q => { const b = await q.body(), name = String(b.name || '').trim().slice(0, 120), s = db.service(b.uid); if (!s || !name) return GONE; const was = db.services().find(x => x.tpl && x.name === name);
      db.saveService({ uid: was && was.uid, name, day: '', bg: s.bg || null, items: s.items.filter(x => (x.t || 'song') !== 'song' && !(x.t === 'pres' && x.sub === 'Bible')), tpl: true }); return all(); },
    'POST /api/services/new': async q => { const b = await q.body(), t = db.service(b.from), s = save({ name: b.name, day: b.day, open: true, ...(t ? { bg: t.bg || null, items: t.items.map(({ k, ...x }) => x) } : { items: [] }) }); return { uid: s.uid }; },
    // the run sheet: one page, saved in Downloads and opened to be read or printed
    'POST /api/services/sheet': async q => { const b = await q.body(), s = db.service(b.uid); if (!s) return GONE; try { const r = await require('../lib/export').saveSheet({ ...s, items: live.setlist(s, true) }); if (b.show) openOS(r.path); return r; } catch (e) { return { error: String(e.message || e) }; } },
    'POST /api/services/delete': async q => { db.removeService((await q.body()).uid); drive.run({}); return all(); },

    'GET /api/live': () => live.liveNow(),
    'POST /api/go': async q => { live.go(await q.body()); return live.liveNow(); },
    'GET /api/msg': () => ({ msg: live.state.msg, quick: live.phrases(), screens: live.screens().map(({ id, name, type }) => ({ id, name, type })) }),
    'POST /api/msg': async q => { live.setMsg(await q.body()); return { msg: live.state.msg }; },
    'POST /api/msg/quick': async q => {
      const { list } = await q.body(); if (!Array.isArray(list)) return q.json(400, { error: 'No phrases were sent.' });
      db.setSet('phrases', [...new Set(list.map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean))].slice(0, 30)); return { quick: live.phrases() };
    },

    'GET /api/deleted': () => db.binList(),
    'POST /api/deleted': async q => { const b = await q.body(); if (b.restore) { const r = db.binRestore(+b.restore); changed(); return r || { error: 'That is no longer in Recently deleted.' }; } if (Array.isArray(b.forget)) files.emptyBin({ ids: b.forget.map(Number) }); return db.binList(); },
    'GET /api/history': q => db.plays(q.get('since')),
    'POST /api/history': async q => {
      const b = await q.body(); if (b.export) { try { const r = require('../lib/export').history(db.plays(b.since)); exported.folder = r.folder; return r; } catch (e) { return { error: String(e.message || e) }; } }
      if (b.remove) db.unplay(+b.remove, String(b.day)); return db.plays();
    },

    // only the address and the name the person typed are kept; LAMP asks the music service for nothing
    'POST /api/music/link': async q => { const b = await q.body(), url = musicLink(b.url); return url ? { id: db.mediaAdd(String(b.name || '').trim().slice(0, 200) || 'Link', 'link', url, 'music') } : { error: 'That is not a link LAMP can use. In Spotify, choose Share, then Copy link to song.' }; },
    'POST /api/music/open': async q => { const url = linkOf((await q.body()).id); if (!url) return { error: 'That link has gone.' }; openOS(url); return {}; },
    // the Spotify app on this Mac: how it is getting on, or a command for it
    'GET /api/music/spotify': () => spotify.state(),
    'POST /api/music/spotify': async q => { const b = await q.body(); return spotify.act(b, linkOf(b.id)); },
  };
};
