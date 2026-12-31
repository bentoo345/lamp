// What each request that changes something may contain (v3.0.0). api.js checks this before a route sees it; a value of the wrong kind is refused with 400.
// A rule is a function: value -> '' (fine) or what is wrong with it. What is left out is always fine: the routes have their own defaults.
const is = v => v === undefined || v === null, kind = v => Array.isArray(v) ? 'a list' : typeof v === 'object' ? 'a group of values' : 'a ' + typeof v;
const text = (most = 2000) => v => is(v) || typeof v === 'number' || typeof v === 'boolean' ? '' : typeof v !== 'string' ? 'should be text, not ' + kind(v) : v.length > most ? `is longer than ${most} characters` : '';
const num = v => is(v) || v === '' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length < 25 && Number.isFinite(+v)) ? '' : 'should be a number';
const flag = v => is(v) || typeof v !== 'object' ? '' : 'should be on or off';
const list = (most, rule) => v => { if (is(v)) return ''; if (!Array.isArray(v)) return 'should be a list'; if (v.length > most) return `has more than ${most} items`; if (rule) for (let i = 0; i < v.length; i++) { const w = rule(v[i]); if (w) return `${i + 1}: ${w}`; } return ''; };
const obj = shape => v => { if (is(v)) return ''; if (typeof v !== 'object' || Array.isArray(v)) return 'should be a group of values'; for (const k in shape) if (Object.hasOwn(v, k)) { const w = shape[k](v[k]); if (w) return `${k} ${w}`; } return ''; };
const either = (...rules) => v => rules.some(r => !r(v)) ? '' : rules[0](v);
const any = () => '', some = obj({}), none = any;   // any: the route takes it apart itself, and says so there
const ref = either(num, v => v === 'none' ? '' : 'should be a number');   // a media number, or 'none'
const ids = obj({ ids: list(1e5, num) }), uid = text(64), RAW = any;   // RAW: a file, not values

const song = obj({ id: num, title: text(1000), author: text(2000), key: text(60), tempo: text(60), tags: text(5000), body: text(1e6), ccli: text(200), timesig: text(60), langs: some });
const item = obj({ k: text(64), t: text(20), id: num, title: text(1000), name: text(1000), order: list(500, text(300)), lang: text(20), mins: num, until: text(40), bg: ref, bpm: num, note: text(2000), band: text(2000), bandIn: some, swaps: some });
const service = { uid, name: text(300), day: text(20), bg: ref, open: flag, tpl: flag, items: list(2000, item), was: list(2000, item) };
const screen = { id: text(64), name: text(200), type: text(40), boxes: some, extras: list(200, some) };
const R = {
  '/api/general': obj({ lang: text(20), clock: any, click: some, calm: flag }), 'POST /api/phone': some, 'POST /api/main': obj(screen), 'POST /api/screens': obj({ screens: list(100, obj(screen)) }),
  'POST /api/join': obj({ pin: text(20), name: text(200), leave: flag }), 'POST /api/desks': obj({ on: flag, newPin: flag, remove: text(20), seat: text(20), parts: list(20, text(20)) }),
  'POST /api/folders': obj({ id: text(64), kind: text(10), name: text(300), add: list(1e5, num), drop: list(1e5, num), remove: flag }),
  'POST /api/midi': some, 'POST /api/md': obj({ chart: flag, by: num, home: flag }), 'POST /api/remote/setup': obj({ on: flag, md: flag, voice: flag, keys: flag, band: flag, newPin: flag, newMdPin: flag, get: flag }),
  '/api/battery': none, '/api/facets': none, '/api/youtube/status': none, '/api/youtube/search': none,
  'POST /api/listen/ahead': obj({ now: text(5000), next: text(5000), said: text(5000) }), 'POST /api/extras': obj({ add: text(20), remove: text(20), cancel: flag }), 'POST /api/listen': obj({ words: list(5000, text(500)), follow: flag, subs: flag, lang: text(20), get: flag }),
  'POST /api/shell': obj({ cmd: text(40), arg: text(20000) }), 'POST /api/net/own': obj({ do: text(20) }),
  'POST /api/drive/connect': obj({ clientId: text(300), clientSecret: text(300), mode: text(20) }), 'POST /api/drive/mode': obj({ mode: text(20) }), 'POST /api/drive/sync': obj({ force: text(20), pull: flag }), 'POST /api/drive/backups': none, 'POST /api/drive/disconnect': none,
  'POST /api/canva/open': obj({ id: text(200) }), 'POST /api/canva/pages': obj({ id: text(200) }), 'POST /api/canva/config': obj({ id: text(300), secret: text(300) }), 'POST /api/canva/logout': none, 'POST /api/canva/login': none, 'POST /api/canva/import': obj({ id: text(200), title: text(1000), type: text(20), page: num }),
  'POST /api/ai': obj({ on: flag, edit: flag }), 'POST /api/gemini': obj({ key: text(300), model: text(100), live: flag }), 'POST /api/gemini/usage': obj({ reset: flag }), 'POST /api/gemini/chat': obj({ contents: list(5000, some), ctx: text(20000) }), 'POST /api/gemini/tool': obj({ name: text(100), args: some }),
  'POST /api/llm/plan': obj({ text: text(20000) }), 'POST /api/help': obj({ q: text(5000) }), 'POST /api/llm': obj({ prefer: text(20), model: text(100) }),
  'POST /api/songs': either(song, list(50000, song)), 'POST /api/songs/ask': obj({ q: text(5000), not: list(1e5, num) }), 'POST /api/songs/words/find': obj({ title: text(1000), known: text(1000), author: text(2000), lang: text(20) }), 'POST /api/songs/words/read': obj({ url: text(3000), lang: text(20), original: any }),
  'POST /api/songs/bulk': obj({ ids: list(1e5, num), add: text(5000), drop: text(5000), set: obj({ author: text(2000), tempo: text(60), timesig: text(60) }) }), 'POST /api/songs/delete': ids, 'POST /api/songs/export': obj({ ids: list(1e5, num), format: text(20), chords: flag }),
  'POST /api/songs/translate': obj({ title: text(1000), lang: text(20), sections: list(500, obj({ label: text(300), lines: list(1000, text(2000)) })) }), 'POST /api/songs/reveal': none, 'DELETE /api/songs/:id': none, 'POST /api/pdf': RAW,
  'POST /api/media': RAW, 'POST /api/media/used': ids, 'POST /api/media/delete': ids, 'DELETE /api/media/:id': none, 'PUT /api/media/:id': obj({ name: text(1000) }), 'POST /api/assets/discard': ids, 'POST /api/youtube/key': obj({ key: text(300) }), 'POST /api/youtube/add': obj({ url: text(3000) }),
  'POST /api/settings': obj({ bg: ref, bibleBg: ref, presBg: ref, songId: num, songBg: ref, keep: flag, slides: some, style: obj({ scope: v => is(v) || /^(song|bible|\d{1,15})$/.test(typeof v === 'object' ? '' : v) ? '' : 'is not known', value: some }) }), 'POST /api/fonts': RAW,
  'POST /api/pres/write': obj({ notes: text(1e6), n: num }), 'POST /api/pres': obj({ id: num, title: text(1000), bg: ref, tr: text(60), deck: num, slides: list(5000, some) }), 'POST /api/pres/delete': ids, 'DELETE /api/pres/:id': none, 'POST /api/pptx': RAW, 'POST /api/deck': RAW, 'POST /api/deck/base': RAW, 'POST /api/deck/draft': RAW, 'POST /api/deck/draft/drop': obj({ id: num }), 'POST /api/deckfonts': obj({ names: any, text: text(1e6) }),
  '/api/bible/*': obj({ ver: text(200), ver2: text(200), bookId: num, per: text(20), nums: flag, books: text(5e7), single: text(5e7), verses: either(list(5000, list(4, num)), text(5e7)) }),
  'POST /api/services': obj(service), 'POST /api/services/open': obj({ uid }), 'POST /api/services/add': obj({ uid, items: list(2000, item) }), 'POST /api/services/template': obj({ uid, name: text(300) }), 'POST /api/services/new': obj({ from: uid, name: text(300), day: text(20) }), 'POST /api/services/sheet': obj({ uid, show: flag }), 'POST /api/services/delete': obj({ uid }),
  'POST /api/go': obj({ songId: num, presId: num, mediaId: num, slide: num, step: num, part: text(64), lang: text(20), order: list(500, text(300)), insert: text(300), blank: flag, clear: flag, fade: num, lps: num, timer: some, talk: some, vid: some, metro: some, loop: flag, countin: flag }),
  'POST /api/msg': obj({ text: text(5000), secs: num, color: text(20), to: list(200, text(64)) }), 'POST /api/msg/quick': obj({ list: list(1000, text(5000)) }), 'POST /api/deleted': obj({ restore: num, forget: list(1e5, num) }), 'POST /api/history': obj({ export: flag, since: text(20), remove: num, day: text(20) }),
  'POST /api/music/link': obj({ url: text(3000), name: text(1000) }), 'POST /api/music/open': obj({ id: num }), 'POST /api/music/spotify': obj({ do: text(20), id: num, to: num }),
};
// what a phone may send, before its PIN is looked at
const phone = obj({ pin: text(20), as: text(10), do: text(30), q: text(300), ver: text(200), id: num, bookId: num, k: text(64), tok: text(300), kind: text(20), sec: text(300), from: text(40), to: any, text: text(5000), key: text(20), bpm: num, by: num, home: flag, go: flag, yes: flag, d: num, n: num, at: any, now: flag, on: flag, row: flag, list: list(50, text(40)), order: list(500, text(300)), swaps: list(500, obj({ sec: text(300), from: text(40), to: text(40), at: num })), notes: v => some(v) || Object.values(v || {}).map(text(5000)).find(Boolean) || '', band: text(5000), verses: list(400, list(4, num)) });
const said = w => w && 'LAMP could not use that request: ' + w + '.';
module.exports = { has: k => Object.hasOwn(R, k), check: (k, b) => said(Object.hasOwn(R, k) ? R[k](b) : ''), phone: b => said(phone(b)) };
