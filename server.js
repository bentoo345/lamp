const shell = require('./shell');
const openOS = require('./platform');
const yt = require('./youtube');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const openDb = require('./db'), bible = require('./bible');
const Screens = require('./public/screens');
const makeFonts = require('./fonts'), makeCanva = require('./canva');
const { randomInt, randomBytes, createHash } = require('crypto');
const { execFile } = require('child_process');
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const IMG = /^\.(png|jpe?g|gif|webp|svg)$/i, VID = /^\.(mp4|m4v|mov|webm)$/i;
const isLocal = a => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(a);
// The operator is this Mac addressed as this Mac: a website that points its own name at 127.0.0.1 does not count
const isOperator = req => isLocal(req.socket.remoteAddress) && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.host || '');
// Browsers name the page that sent a request; other websites may not change anything or connect
const sameOrigin = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
const makeDrive = require('./drive');
const net = require('./net');
const deckTheme = require('./decktheme');
const gemini = require('./gemini');   // v0.14 in-app assistant
const llm = require('./localllm');   // v0.17 local model (Ollama)
const lanIps = net.addresses;   // the Mac's own Wi-Fi (Internet Sharing) first, then the others

function start(dbFile, base = 8000) {
  const db = openDb(dbFile);
  const MEDIA = path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-media');   // uploaded images and video
  fs.mkdirSync(MEDIA, { recursive: true });
  // one copy of the library per day, the newest seven kept
  const BACKUPS = path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-backups');
  const today = path.join(BACKUPS, 'lamp-' + new Date().toLocaleDateString('en-CA') + '.db');
  if (!fs.existsSync(today)) {
    fs.mkdirSync(BACKUPS, { recursive: true });
    db.backup(today + '.tmp').then(() => {
      fs.renameSync(today + '.tmp', today);
      for (const f of fs.readdirSync(BACKUPS).filter(f => /^lamp-[\d-]+\.db$/.test(f)).sort().slice(0, -7)) fs.unlinkSync(path.join(BACKUPS, f));
    }).catch(e => console.error('Library backup failed:', e.message));
  }
  const FONTS = path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-fonts');
  const fonts = makeFonts(FONTS);
  const canva = makeCanva(db, () => server.address().port);
  const newFile = ext => Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
  const addAsset = (name, ext, data, scope) => { const file = newFile(ext); fs.writeFileSync(path.join(MEDIA, file), data); return db.mediaAdd(name, VID.test('.' + ext) ? 'video' : 'image', file, scope); };
  let msgTimer;
  let state = { msg: null, song: null, pres: null, media: null, slide: 0, step: 0, blank: false, clear: false, fade: 0, lps: 2, vid: { play: true, loop: false, mute: false, rs: 0, pos: 0, since: Date.now() }, metro: { bpm: 0, beats: 0, sig: '', src: '', t0: 0 } };
  // The metronome belongs to the live song: it needs both a tempo and a time signature. Start/Stop is remembered
  const LEAD = 200;   // ms before beat one, so that every screen and phone hears of a new song in time to play its first click
  const songTempo = (s, restart) => { if (!s) return; const src = s.tempo + '|' + s.timesig; if (restart || src !== state.metro.src) { const bpm = Screens.bpmOf(s.tempo, 0), beats = Screens.beatsOf(s.timesig, 0); state.metro = { bpm, beats, sig: beats ? String(s.timesig) : '', src, t0: Date.now() + LEAD }; } };
  const metroNow = () => { const m = state.metro, ready = !!(state.song && m.bpm && m.beats), armed = db.setGet('metroOn', true); return { ...m, ready, armed, on: ready && armed }; };
  const screens = () => db.setGet('screens', []).map(Screens.clean);
  const mainCfg = () => Screens.clean(db.setGet('main', null) || { ...Screens.PRESETS.audience, id: 'main', name: 'Main screen' });
  // Settings > General: the language, the clock and the metronome's sound
  const LANGS = ['', 'zh-Hans', 'zh-Hant', 'ms', 'id', 'ta', 'vi', 'km'];
  const genCfg = () => { const g = db.setGet('general', null) || {}; return { lang: LANGS.includes(g.lang) ? g.lang : '', clock: ['12', '24'].includes(g.clock) ? g.clock : '', click: Screens.clickCfg(g.click) }; };
  const phoneCfg = () => Screens.phone(db.setGet('phone', null));
  const setMetro = on => { if (on && !db.setGet('metroOn', true)) state.metro.t0 = Date.now() + LEAD; db.setSet('metroOn', on); };   // starting begins on beat one
  // the only fonts other devices may fetch: those on the live presentation and on added screens
  const liveFonts = () => new Set([...(state.pres ? state.pres.slides.flatMap(s => (s.els || []).flatMap(e => (e.paras || []).flatMap(p => p.runs.map(r => r.f)))) : []), ...screens().flatMap(s => [s.font, s.pres && s.pres.font]), ...sent].filter(Boolean));
  // Remove media rows and their files; clears the live item if it was one of them
  const dropMedia = ids => { let hit = false; for (const id of ids) { const r = db.mediaGet(+id); if (!r) continue; fs.unlink(path.join(MEDIA, r.file), () => {}); db.mediaRemove(r.id); if (state.media && state.media.id === r.id) { state.media = null; hit = true; } } if (hit) bcast(); };
  db.mediaOrphans().forEach(r => dropMedia([r.id]));   // pictures of presentation drafts that were never saved
  const removePres = id => { dropMedia(db.mediaOwned(id).map(r => r.id)); db.presRemove(id); if (state.pres && state.pres.id === id) { state.pres = null; bcast(); } };
  const raw = async req => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c); };
  // Reads a .pptx into slides and keeps the file itself so DeckCraft can edit it again
  const readDeck = (buf, name) => {
    let n = 0;
    const save = (ext, data, label, type) => { const file = Date.now() + '-' + (n++) + '-' + Math.random().toString(36).slice(2, 6) + '.' + ext; fs.writeFileSync(path.join(MEDIA, file), data); return db.mediaAdd(label, type, file, 'pres'); };
    const deck = require('./pptx').parse(buf, (ext, data, fname) => save(ext, data, name + ' – ' + fname, 'image'));
    let added = 0; for (const f of deck.embedded) if (fonts.addEmbedded(f.family, f.style, f.data)) added++; if (added) bcast();
    return { title: name, deck: save('pptx', buf, name + ' – PowerPoint', 'file'), slides: deck.slides.map(sl => ({ text: sl.text, img: null, bg: null, w: sl.w, h: sl.h, bgc: sl.bgc, bgi: sl.bgi || null, bgo: sl.bgo, els: sl.els, tr: sl.tr, trd: sl.trd })), skipped: deck.skipped, missingFonts: fonts.missing(deck.fonts), fontsAdded: added };
  };
  // this presentation now owns its pictures and PowerPoint file; ones it no longer uses are removed
  const claim = (b, id) => {
    const ref = new Set(b.deck ? [+b.deck] : []);
    for (const sl of b.slides || []) { for (const x of [sl.img, sl.bgi, sl.poster, ...(sl.els || []).map(e => e.img || e.fimg)]) if (x) ref.add(+x); if (sl.bg && sl.bg !== 'none') ref.add(+sl.bg); }
    for (const x of ref) { const r = db.mediaGet(x); if (r && r.scope === 'pres' && (r.owner == null || r.owner === id)) db.mediaSetOwner(x, id); }
    dropMedia(db.mediaOwned(id).filter(r => !ref.has(r.id)).map(r => r.id));
  };
  const slidesKey = l => JSON.stringify((l || []).map(s => s.els ? { ...s, els: s.els.map(e => e.fr != null ? { fr: e.fr } : e) } : s));   // drawing a table or chart is not a change to the slides
  let deckFonts = [];   // the font files for the presentation being edited
  const pdfjsFile = n => { for (const d of [path.join(__dirname, 'node_modules'), ...(require.resolve.paths('pdfjs-dist') || [])]) { const f = path.join(d, 'pdfjs-dist', 'build', n); if (fs.existsSync(f)) return f; } return null; };
  // Background that applies right now: slide > presentation > song override > global default ('none' = no background)
  const bgOf = id => id && id !== 'none' ? db.mediaGet(+id) || null : null;
  const view = () => ({ ...state, metro: metroNow(), now: Date.now(), screens: screens(), phone: phoneCfg(), gen: genCfg(), main: mainCfg(), fontsV: fonts.v, bg: effBg(), style: styleNow(), pres: state.pres && { ...state.pres, files: presFiles(state.pres), slides: state.pres.slides.map(withPic) } });
  const sent = new Set();   // fonts of slides that phones and screens have been shown
  const withPic = s => { for (const e of s.els || []) for (const p of e.paras || []) for (const r of p.runs) if (r.f) sent.add(r.f); return { ...s, im: bgOf(s.img) }; };
  const presFiles = p => { const o = {}; for (const s of p.slides) for (const id of [s.bgi, ...(s.els || []).map(e => e.img || e.fimg)]) { const m = id && bgOf(id); if (m) o[id] = m.file; } return o; };   // media id -> file, for designed slides
  const styleNow = () => {
    const st = db.setGet('styles', {});
    if (state.song) { const own = (st.songs || {})[state.song.id]; return own && own.on !== false ? { ...st.song, ...own } : st.song || {}; }
    return state.pres && state.pres.bible ? st.bible || {} : null;
  };
  const songSlides = () => state.song ? require('./pdf').C.live(state.song.body, state.lps) : [];
  // the live song was edited: the same slide stays, also when its empty first slide comes or goes
  const songAgain = () => { const led = () => +!!(songSlides()[0] || {}).empty, was = led(); state.song = db.get(state.song.id); if (state.slide) state.slide += led() - was; state.slide = Math.max(0, Math.min(state.slide, songSlides().length - 1)); songTempo(state.song); bcast(); };
  const effBg = () => {
    const set = db.setGet('bg', null), sb = db.setGet('songBg', {});
    const pick = (...c) => { for (const x of c) if (x != null) return bgOf(x); return bgOf(set); };
    if (state.song) return pick(sb[state.song.id]);
    if (state.pres) { const sl = state.pres.slides[state.slide]; if (!sl || sl.img) return null; const x = [sl.bg, state.pres.bg].find(v => v != null && v !== ''); return x == null ? null : bgOf(x); }   // presentations: no background unless chosen
    return null;
  };
  // files on screen now: the slide (and the next one, for "Next slide"), and the background or media item
  const liveFiles = () => {
    const v = view(), slides = new Set(), other = new Set();
    for (const x of [v.bg, v.media]) if (x && x.file) other.add(x.file);
    if (v.pres) for (const s of [v.pres.slides[v.slide], v.pres.slides[v.slide + 1]]) if (s) { if (s.im) slides.add(s.im.file); for (const id of [s.bgi, ...(s.els || []).map(e => e.img || e.fimg)]) if (v.pres.files[id]) slides.add(v.pres.files[id]); }
    return { slides, other };
  };
  // v0.13 AI assistants (mcp.js): on/off and permission to edit the library. mcp.js sends X-LAMP-Client: mcp. This is a courtesy switch, not security: any program on this Mac can already use the local API.
  const ai = () => ({ on: true, edit: false, ...db.setGet('ai', {}) });
  const aiBlock = (req, p) => {
    if (req.headers['x-lamp-client'] !== 'mcp') return null;
    const a = ai();
    if (!a.on) return 'AI control is switched off in LAMP, Settings, AI.';
    if (req.method !== 'GET' && p === '/api/ai') return 'Assistants cannot change these settings.';
    if (req.method !== 'GET' && /^\/api\/(songs|pres)(\/|$)/.test(p) && !a.edit) return 'Editing by assistants is switched off in LAMP, Settings, AI. Ask the operator to tick \"Let assistants add and edit songs and presentations\".';
    return null;
  };
  const aiConnect = () => ({ command: process.execPath, args: [path.join(__dirname, 'mcp.js')], env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {} });   // the app's own Electron can run mcp.js as plain Node
  const liveNow = () => { const s = state, it = s.song ? { type: 'song', id: s.song.id, title: s.song.title } : s.pres ? { type: 'presentation', id: s.pres.id, title: s.pres.title } : s.media ? { type: 'media', id: s.media.id, title: s.media.name } : null; return { item: it, slide: s.slide, step: s.step, blank: s.blank, clear: s.clear, fade: s.fade, lps: s.lps, vid: { play: s.vid.play, loop: s.vid.loop, mute: s.vid.mute }, metro: (m => ({ on: m.on, bpm: m.bpm, sig: m.sig }))(metroNow()) }; };
  // a file that vanishes or is really a folder must end that request, not the app
  const send = (res, f, opt) => fs.createReadStream(f, opt).on('error', () => res.destroy()).pipe(res);
  const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
  const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  // whole pieces are joined before they are read as text, or a letter such as 恩 that falls across two pieces is broken; always an object, so a bad request cannot stop the app
  const body = async req => {
    const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > 50e6) throw new Error('That is too large.'); c.push(x); }
    try { const b = JSON.parse(Buffer.concat(c).toString('utf8')); return b && typeof b === 'object' ? b : {}; } catch { return {}; }
  };

  // v1.1 phone remote: off until the operator turns it on; 10 wrong PINs lock that phone out for 5 minutes
  const remoteCfg = () => ({ on: false, pin: '', ...db.setGet('remote', {}) }), tries = new Map();
  const salt = randomBytes(16).toString('hex');   // lets a phone with the PIN load slide pictures; changes with the PIN
  const mediaKey = () => createHash('sha256').update(salt + remoteCfg().pin).digest('hex').slice(0, 24);
  // A message on the chosen screens, from the desktop or a phone
  // ready-made messages, edited on the desktop and offered on the phone remote too
  const phrases = () => db.setGet('phrases', ['Repeat chorus', 'Last time', 'Go to bridge', 'Wrap up']);
  const setMsg = b => {
    const text = String(b.text || '').slice(0, 200), secs = Math.max(0, Math.min(600, +b.secs || 0));
    clearTimeout(msgTimer); state.msg = text ? { text, color: ['red', 'blue'].includes(b.color) ? b.color : 'yellow', to: (Array.isArray(b.to) ? b.to : []).map(String) } : null;
    if (text && secs) msgTimer = setTimeout(() => { state.msg = null; bcast(); }, secs * 1000);   // auto clear
    bcast();
  };
  const remote = async (req, res, b) => {
    const c = remoteCfg(), ip = req.socket.remoteAddress, t = tries.get(ip) || { n: 0, until: 0 };
    if (!c.on) return json(res, 200, { denied: true, error: 'The phone remote is switched off in LAMP, under Settings, Connections.' });
    if (t.until > Date.now()) return json(res, 200, { denied: true, error: 'Too many wrong PINs. Try again in a few minutes.' });
    if (String(b.pin) !== c.pin) { if (++t.n >= 10) { t.n = 0; t.until = Date.now() + 300000; } tries.set(ip, t); return json(res, 200, { denied: true, error: 'Wrong PIN.' }); }
    tries.delete(ip);
    if (b.do === 'search') return json(res, 200, { songs: db.search(String(b.q || '').slice(0, 100), { all: true }) });
    const shown = p => ({ slides: p.slides.map(withPic), files: presFiles(p) });
    if (b.do === 'preslist') return json(res, 200, { k: mediaKey(), list: db.presList().map(x => { const p = db.presGet(x.id), f = p && p.slides[0]; return { ...x, ...(f ? shown({ slides: [f] }) : {}) }; }) });
    if (b.do === 'presget') { const p = db.presGet(+b.id); return json(res, 200, p ? { k: mediaKey(), ...shown(p) } : { error: 'That presentation has gone.' }); }
    if (b.do === 'msg' || b.do === 'msginfo') {
      if (b.do === 'msg') setMsg(b);
      return json(res, 200, { msg: state.msg, quick: phrases(), screens: [{ id: 'main', name: 'Main screen' }, { id: 'phones', name: 'Musicians’ phones', def: true }, ...screens().map(x => ({ id: x.id, name: x.name, def: x.type === 'stage' }))] });
    }
    if (b.do === 'preslive' && db.presGet(+b.id)) { go({ presId: +b.id }); if (Number.isInteger(b.slide) && b.slide > 0) go({ slide: b.slide }); if (Number.isInteger(b.step) && b.step > 0) go({ step: b.step }); }
    const askBible = (p, q, sent, method = 'GET') => new Promise(ok => bible.route(db, { method }, p, new URL('http://x' + p + '?' + q), async () => sent, (code, o) => ok(o), true));
    if (b.do === 'bible') { const q = String(b.q || '').slice(0, 100); const ver = 'ver=' + encodeURIComponent(String(b.ver || '').slice(0, 40)); return json(res, 200, q ? await askBible('/api/bible/search', ver + '&q=' + encodeURIComponent(q), {}) : await askBible('/api/bible/status', ver, {})); }
    if (b.do === 'biblelive') { const r = await askBible('/api/bible/passage', '', { ver: b.ver, bookId: b.bookId, verses: Array.isArray(b.verses) ? b.verses : [] }, 'POST'); if (r.id) go({ presId: r.id }); }
    if (b.do === 'live' && db.get(+b.id)) go({ songId: +b.id });
    if (b.do === 'go') { const m = {}; if (Number.isInteger(b.slide) && b.slide >= 0) m.slide = b.slide; if (Number.isInteger(b.step) && b.step >= 0) m.step = b.step; if (typeof b.blank === 'boolean') m.blank = b.blank; go(m); }
    const { song, pres, media, slide, step, blank, lps } = state;
    return json(res, 200, { lang: genCfg().lang, slide, step, blank, lps, k: mediaKey(), title: (song || pres || {}).title || (media || {}).name || '', song: song && { body: song.body }, pres: pres && { slides: pres.slides.map(withPic), files: presFiles(pres) } });   // with pictures, or image slides are blank
  };

  const drive = makeDrive({ db, dir: path.dirname(dbFile), MEDIA, FONTS, port: () => server.address().port,
    isLive: () => !!(state.song || state.pres || state.media), backup: () => db.backup(path.join(BACKUPS, 'lamp-before-sync.db')) });
  setTimeout(() => drive.run({ pull: true }), 8000).unref();   // on start: take a newer library if nothing is live
  setInterval(() => drive.run({}), 120000).unref();   // then check every two minutes; newer libraries wait for the person

  let exported = '';   // the folder of the last song export
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x'), p = u.pathname, local = isOperator(req);
      if (!['GET', 'HEAD'].includes(req.method) && !sameOrigin(req)) return json(res, 403, { error: 'Blocked: this request came from another website.' });
      if (p.startsWith('/api/')) {
        if (p === '/api/info') return json(res, 200, { port: server.address().port, ips: lanIps(), version: require('./package.json').version });
        if (p === '/api/remote' && req.method === 'POST') return await remote(req, res, await body(req));   // phones, with the PIN
        if (!local) return json(res, 403, { error: 'local only' });
        const blocked = aiBlock(req, p); if (blocked) return json(res, 403, { error: blocked });
        if (p === '/api/battery') return json(res, 200, await require('./platform').battery());
        if (p === '/api/ai' && req.method === 'GET') return json(res, 200, { ...ai(), connect: aiConnect() });
        if (p === '/api/ai' && req.method === 'POST') { const b = await body(req), a = ai(); if ('on' in b) a.on = !!b.on; if ('edit' in b) a.edit = !!b.edit; db.setSet('ai', a); return json(res, 200, { ...ai(), connect: aiConnect() }); }
        if (p === '/api/gemini' && req.method === 'GET') return json(res, 200, gemini.publicCfg(db));
        if (p === '/api/gemini' && req.method === 'POST') return json(res, 200, gemini.save(db, await body(req)));
        if (p === '/api/llm' && req.method === 'GET') return json(res, 200, { ...llm.cfg(db), status: await llm.status(db) });
        if (p === '/api/llm' && req.method === 'POST') { llm.save(db, await body(req)); return json(res, 200, { ...llm.cfg(db), status: await llm.status(db) }); }
        if (p === '/api/gemini/usage' && req.method === 'GET') return json(res, 200, gemini.usage(db));
        if (p === '/api/gemini/usage' && req.method === 'POST') { const b = await body(req); if (b.reset) gemini.resetUsage(db); return json(res, 200, gemini.usage(db)); }
        if (p === '/api/gemini/models' && req.method === 'GET') return json(res, 200, await gemini.models(db));
        if (p === '/api/gemini/chat' && req.method === 'POST') return json(res, 200, await gemini.chat(db, await body(req)));
        if (p === '/api/gemini/tool' && req.method === 'POST') { const b = await body(req); return json(res, 200, await gemini.runTool(db, 'http://127.0.0.1:' + req.socket.localPort, String(b.name || ''), b.args, !!gemini.cfg(db).live)); }
        // the desktop app's window controls, confirmations and web links
        if (p === '/api/shell' && req.method === 'POST') { const b = await body(req); return json(res, 200, { r: await shell.call(String(b.cmd), b.arg) }); }
        if (p.startsWith('/api/drive')) {   // Google Drive sync, operator only
          const b = req.method === 'POST' ? await body(req) : {};
          if (p === '/api/drive/callback') {
            let msg = 'Google Drive is connected. You can close this tab and return to LAMP.';
            try { await drive.callback(u.searchParams); } catch (e) { msg = e.message; }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<p style="font:20px system-ui;padding:40px">' + msg.replace(/</g, '&lt;') + '</p>');
          }
          if (p === '/api/drive/connect') { const url = drive.connect(b.clientId || '', b.clientSecret || '', b.mode); openOS(url); return json(res, 200, { url, opened: true }); }
          if (p === '/api/drive/mode') { try { drive.setMode(b.mode); return json(res, 200, {}); } catch (e) { return json(res, 200, { error: e.message }); } }
          if (p === '/api/drive/backups') { openOS(BACKUPS); return json(res, 200, {}); }
          if (p === '/api/drive/disconnect') { drive.disconnect(); return json(res, 200, {}); }
          if (p === '/api/drive/sync') { drive.run({ force: b.force, pull: !!b.pull }); return json(res, 200, {}); }
          if (p === '/api/drive/service') { if (Array.isArray(b.service)) db.setSet('service', b.service); return json(res, 200, {}); }
          return json(res, 200, drive.status());
        }
        if (p === '/api/msg' && req.method === 'GET') return json(res, 200, { msg: state.msg, quick: phrases(), screens: screens().map(({ id, name, type }) => ({ id, name, type })) });
        if (p === '/api/msg/quick' && req.method === 'POST') {
          const { list } = await body(req); if (!Array.isArray(list)) return json(res, 400, { error: 'No phrases were sent.' });
          db.setSet('phrases', [...new Set(list.map(x => String(x).replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean))].slice(0, 30)); return json(res, 200, { quick: phrases() });
        }
        if (p === '/api/msg' && req.method === 'POST') { setMsg(await body(req)); return json(res, 200, { msg: state.msg }); }
        if (p === '/api/remote/setup') {
          const c = remoteCfg();
          if (req.method === 'POST') { const b = await body(req); if ('on' in b) c.on = !!b.on; if (b.newPin || (c.on && !c.pin)) c.pin = String(randomInt(100000, 1000000)); db.setSet('remote', c); }
          return json(res, 200, c);
        }
        if (p === '/api/live' && req.method === 'GET') return json(res, 200, liveNow());
        if (p === '/api/go' && req.method === 'POST') { go(await body(req)); return json(res, 200, liveNow()); }
        if (p === '/api/net/own' && req.method === 'POST') return json(res, 200, await net.ownSet((await body(req)).do));   // asks for the Mac's password
        if (p === '/api/net') return json(res, 200, await net.report(server.address().port, [...wss.clients].filter(c => !c.local).map(c => c._socket.remoteAddress), u.searchParams.get('quick') === '1'));   // addresses, internet test and the phones connected
        if (p.startsWith('/api/youtube/')) {
          const b = req.method === 'POST' ? await body(req) : {}, key = db.setGet('ytKey', '');
          try {
            if (p === '/api/youtube/status') return json(res, 200, { hasKey: !!key });
            if (p === '/api/youtube/key' && req.method === 'POST') { db.setSet('ytKey', String(b.key || '').trim()); return json(res, 200, { ok: 1 }); }
            if (p === '/api/youtube/search') return json(res, 200, { results: await yt.search(u.searchParams.get('q') || '', key) });
            if (p === '/api/youtube/add') {
              const id = yt.videoId(b.url); if (!id) return json(res, 200, { error: 'That is not a YouTube video link.' });
              const old = db.mediaList().find(m => m.type === 'youtube' && m.file === id);
              if (!old) db.mediaAdd(await yt.title(id), 'youtube', id);
              return json(res, 200, { ok: 1, had: !!old });
            }
          } catch (e) { return json(res, 200, { error: e.message === 'fetch failed' ? 'Could not reach YouTube. Check the internet connection.' : e.message }); }
        }
        if (p === '/api/qr') {
          const svg = await QR.toString(u.searchParams.get('text') || '', { type: 'svg', margin: 1 });
          res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(svg);
        }
        if (p === '/api/pdf' && req.method === 'POST') {
          const chunks = []; for await (const c of req) chunks.push(c);
          try { return json(res, 200, { text: await require('./pdf')(Buffer.concat(chunks)) }); } catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        // ---- fonts (for imported PowerPoints)
        if (p === '/api/fonts' && req.method === 'GET') return json(res, 200, fonts.list());
        if (p === '/api/fonts' && req.method === 'POST') {
          const name = u.searchParams.get('name') || '';
          if (!/\.(ttf|otf)$/i.test(name)) { req.resume(); return json(res, 200, { error: 'Fonts must be .ttf or .otf files: ' + name }); }
          const chunks = []; for await (const c of req) chunks.push(c); fonts.add(name, Buffer.concat(chunks)); bcast(); return json(res, 200, { ok: 1 });
        }
        // ---- Canva
        if (p.startsWith('/api/canva/')) {
          const what = p.slice('/api/canva/'.length);
          try {
            if (what === 'status') return json(res, 200, canva.status());
            if (what === 'designs') return json(res, 200, await canva.designs(u.searchParams.get('q'), u.searchParams.get('next')));
            if (req.method !== 'POST') return json(res, 404, {});
            const b = await body(req);
            if (what === 'open') { openOS(await canva.link(String(b.id))); return json(res, 200, {}); }
            if (what === 'pages') return json(res, 200, { pages: await canva.pages(String(b.id)) });
            if (what === 'config') { canva.config(b.id, b.secret); return json(res, 200, canva.status()); }
            if (what === 'logout') { canva.logout(); return json(res, 200, canva.status()); }
            if (what === 'login') { const url = canva.login(); openOS(url); return json(res, 200, { url, opened: true }); }   // sign in happens in the normal browser
            if (what === 'import') {
              const title = String(b.title || 'Canva design').slice(0, 120), files = await canva.export(String(b.id), b.type, +b.page || 0);
              if (b.type === 'pptx') return json(res, 200, readDeck(files[0].data, title));   // editable text, shapes and pictures
              if (b.type === 'mp4') { files.forEach((f, i) => addAsset(title + (files.length > 1 ? ' ' + (i + 1) : ''), f.ext, f.data, 'media')); return json(res, 200, { videos: files.length }); }
              return json(res, 200, { title, slides: files.map((f, i) => ({ text: '', bg: null, img: addAsset(title + ' – ' + (+b.page || i + 1), f.ext, f.data, 'pres'), ...(b.type === 'anim' ? { hold: true } : {}) })) });
            }
            return json(res, 404, {});
          } catch (e) { return json(res, 200, { error: String(e.message || e), code: e.canva }); }
        }
        // ---- media library (scope: media | bg | pres)
        if (p === '/api/media' && req.method === 'GET') return json(res, 200, db.mediaList());
        if (p === '/api/media' && req.method === 'POST') {
          const name = u.searchParams.get('name') || 'media', ext = path.extname(name).toLowerCase(), scope = ['media', 'bg', 'pres'].includes(u.searchParams.get('scope')) ? u.searchParams.get('scope') : 'media';
          if (!IMG.test(ext) && !VID.test(ext)) { req.resume(); return json(res, 200, { error: 'Unsupported file type: ' + (ext || name) }); }
          const file = Date.now() + '-' + Math.random().toString(36).slice(2, 7) + ext;
          await new Promise((ok, no) => { const w = fs.createWriteStream(path.join(MEDIA, file)); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', e => { w.destroy(); fs.unlink(path.join(MEDIA, file), () => {}); no(e); }); });   // an upload that is cut off leaves nothing behind
          return json(res, 200, { id: db.mediaAdd(path.basename(name, ext), IMG.test(ext) ? 'image' : 'video', file, scope) });
        }
        if (p === '/api/media/used' && req.method === 'POST') {   // which presentations show these items (asked before deleting)
          const ids = new Set(((await body(req)).ids || []).map(Number));
          const uses = d => d && [d.bg, ...d.slides.flatMap(s => [s.img, s.bg, s.bgi, ...(s.els || []).map(e => e.img || e.fimg)])].some(x => ids.has(+x));
          return json(res, 200, { titles: db.presList().filter(x => uses(db.presGet(x.id))).map(x => x.title) });
        }
        if (p === '/api/media/delete' && req.method === 'POST') { dropMedia(((await body(req)).ids || []).map(Number)); return json(res, 200, { ok: 1 }); }
        if (p === '/api/assets/discard' && req.method === 'POST') {   // pictures uploaded into a presentation draft that was cancelled
          dropMedia(((await body(req)).ids || []).map(Number).filter(id => { const r = db.mediaGet(id); return r && r.scope === 'pres' && r.owner == null; })); return json(res, 200, { ok: 1 });
        }
        const mm = p.match(/^\/api\/media\/(\d+)$/);
        if (mm && req.method === 'DELETE') { dropMedia([+mm[1]]); return json(res, 200, { ok: 1 }); }
        if (mm && req.method === 'PUT') { const b = await body(req); db.mediaRename(+mm[1], String(b.name || '').trim() || 'media'); return json(res, 200, { ok: 1 }); }
        if (p === '/api/settings' && req.method === 'GET') return json(res, 200, { bg: db.setGet('bg', null), songBg: db.setGet('songBg', {}), styles: db.setGet('styles', {}) });
        if (p === '/api/settings' && req.method === 'POST') {
          const b = await body(req);
          if ('bg' in b) db.setSet('bg', b.bg || null);
          if (b.songId) { const sb = db.setGet('songBg', {}); if (b.songBg == null) delete sb[b.songId]; else sb[b.songId] = b.songBg; db.setSet('songBg', sb); }
          if (b.style) {   // { scope: 'song' | 'bible' | a song id, value: style or null }
            const st = db.setGet('styles', {}), { scope, value } = b.style;
            if (scope === 'song' || scope === 'bible') st[scope] = value || {};
            else { st.songs = st.songs || {}; if (value && Object.keys(value).length) st.songs[scope] = value; else delete st.songs[scope]; }
            db.setSet('styles', st);
          }
          bcast(); return json(res, 200, { ok: 1 });
        }
        if (p === '/api/general') { if (req.method === 'POST') { db.setSet('general', { ...genCfg(), ...(await body(req)) }); db.setSet('general', genCfg()); bcast(); } return json(res, 200, genCfg()); }
        if (p === '/api/phone' && req.method === 'POST') { db.setSet('phone', Screens.phone(await body(req))); bcast(); return json(res, 200, { ok: 1 }); }
        if (p === '/api/main' && req.method === 'POST') { const c = Screens.clean({ ...(await body(req)), type: 'audience', id: 'main', name: 'Main screen' }); c.boxes.words.on = true; if (c.pres) c.pres.boxes.words.on = true; db.setSet('main', c); bcast(); return json(res, 200, { ok: 1 }); }
        if (p === '/api/screens' && req.method === 'POST') {
          const list = (await body(req)).screens;
          if (!Array.isArray(list) || list.length > 12) return json(res, 200, { error: 'LAMP can hold up to 12 added screens.' });
          db.setSet('screens', list.map(Screens.clean).filter(s => s.id)); bcast(); return json(res, 200, { ok: 1 });
        }
        // ---- presentations
        if (p === '/api/pres' && req.method === 'GET') return json(res, 200, db.presList());
        if (p === '/api/pres' && req.method === 'POST') {
          const b = await body(req);
          // slides changed outside the slide editor make its saved file out of date: it is rebuilt next time
          const was = b.id && db.presGet(b.id);
          if (b.deck && (!db.mediaGet(+b.deck) || (was && slidesKey(was.slides) !== slidesKey(b.slides)))) delete b.deck;
          const id = db.presSave(b);
          claim(b, id);
          if (state.pres && state.pres.id === id) { state.pres = db.presGet(id); state.slide = Math.max(0, Math.min(state.slide, state.pres.slides.length - 1)); state.step = 0; bcast(); }   // edits to the live item show at once
          return json(res, 200, { id });
        }
        if (p === '/api/pres/delete' && req.method === 'POST') { for (const id of ((await body(req)).ids || []).map(Number)) removePres(id); return json(res, 200, { ok: 1 }); }
        if (p === '/api/pptx' && req.method === 'POST') {   // native import: editable slides; pictures become presentation assets, nothing is saved until the editor's Save
          const buf = await raw(req);
          try { const name = (u.searchParams.get('name') || 'Presentation').replace(/\.pptx$/i, ''); return json(res, 200, readDeck(buf, name)); }
          catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        if (p === '/api/deck' && req.method === 'GET' && u.searchParams.get('pres')) {   // the file the slide editor opens
          const pr = db.presGet(+u.searchParams.get('pres')); if (!pr) { res.writeHead(404); return res.end('Not found'); }
          const at = id => { const m = db.mediaGet(+id), f = m && path.join(MEDIA, path.basename(m.file)); return f && isFile(f) ? f : null; };
          const give = data => { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); res.end(data); };
          const kept = pr.deck && at(pr.deck); if (kept) return give(fs.readFileSync(kept));
          let changed = false; for (const s of pr.slides) if (!s.keep && s.img) { s.keep = Math.random().toString(36).slice(2, 8); changed = true; }
          if (changed) db.presSave(pr);
          const picture = id => { const f = at(id); if (!f) return null; const ext = path.extname(f).slice(1).toLowerCase().replace('jpeg', 'jpg'), video = db.mediaGet(+id).type === 'video'; return { video, ext, data: video ? null : fs.readFileSync(f) }; };
          return give(require('./deckmake').make(pr, picture, fs.readFileSync(path.join(__dirname, 'public', 'blank-deck.dat'))));
        }
        if (p === '/api/deckfonts' && req.method === 'POST') { const b = await body(req); deckFonts = fonts.forEditor(b.names, b.text); return json(res, 200, deckFonts.map(f => f.key)); }
        if (p === '/api/deckfont' && req.method === 'GET') { const f = deckFonts[+u.searchParams.get('i')], data = f && await f.data().catch(e => { console.warn('Font:', e.message); return null; });
          res.writeHead(data ? 200 : 404, { 'Content-Type': 'text/plain' }); return res.end(data ? Buffer.from(data).toString('base64') : ''); }
        if (p === '/api/deck/frames' && req.method === 'GET') {   // only the n-th table or chart of every slide, for the editor to draw
          const m = db.mediaGet(+u.searchParams.get('m')), f = m && path.join(MEDIA, path.basename(m.file)); if (!f || !f.endsWith('.pptx') || !isFile(f)) { res.writeHead(404); return res.end('Not found'); }
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(require('./deckmake').frames(fs.readFileSync(f), +u.searchParams.get('n') || 0));
        }
        if (p === '/api/deck' && req.method === 'GET') {   // the PowerPoint file behind a presentation, for DeckCraft
          const m = db.mediaGet(+u.searchParams.get('m')), f = m && path.join(MEDIA, path.basename(m.file));
          if (!f || !f.endsWith('.pptx') || !isFile(f)) { res.writeHead(404); return res.end('Not found'); }
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return send(res, f);
        }
        if (p === '/api/deck' && req.method === 'POST') {   // DeckCraft saved: keep the file and read its slides
          const buf = await raw(req), old = db.presGet(+u.searchParams.get('id')) || {}, title = old.title || u.searchParams.get('name') || 'Presentation';
          try {
            const d = readDeck(buf, title), keep = new Map((old.slides || []).filter(s => s.keep).map(s => [s.keep, s]));
            const slides = d.slides.map(s => { const m = /LAMP-KEEP-(\w+)/.exec(s.text || JSON.stringify(s.els || [])); const old = m && keep.get(m[1]); if (!old) return s;
              if ((s.els || []).length <= 2) return old;   // untouched: the video comes back; otherwise what was added is kept, on its still picture
              return { ...s, els: s.els.filter(e => !JSON.stringify(e).includes('LAMP-KEEP-')) }; });   // animated video slides come back unchanged
            const b = { id: old.id, title, bg: old.bg, tr: old.tr, slides, deck: d.deck }, id = db.presSave(b);
            claim(b, id);
            if (state.pres && state.pres.id === id) { state.pres = db.presGet(id); state.slide = Math.max(0, Math.min(state.slide, state.pres.slides.length - 1)); state.step = 0; bcast(); }
            return json(res, 200, { id, skipped: d.skipped });
          } catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        const pm = p.match(/^\/api\/pres\/(\d+)$/);
        if (pm && req.method === 'GET') return json(res, 200, db.presGet(+pm[1]) || {});
        if (pm && req.method === 'DELETE') { removePres(+pm[1]); return json(res, 200, { ok: 1 }); }
        const m = p.match(/^\/api\/songs\/(\d+)$/);
        if (p.startsWith('/api/bible/')) return await bible.route(db, req, p, u, () => body(req), (c, o) => json(res, c, o), local);
        if (p === '/api/facets') return json(res, 200, db.facets());
        if (p === '/api/songs/index' && req.method === 'GET') return json(res, 200, db.songIndex());
        if (p === '/api/songs' && req.method === 'GET') return json(res, 200, db.search(u.searchParams.get('q') || '', { key: u.searchParams.get('key'), theme: u.searchParams.get('theme'), time: u.searchParams.get('time'), chords: u.searchParams.get('chords'), min: u.searchParams.get('min'), max: u.searchParams.get('max'), all: u.searchParams.get('all') }));
        if (/^\/api\/songs\/(bulk|delete|export|reveal)$/.test(p) && req.method === 'POST') {
          const b = await body(req), ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isSafeInteger), what = p.split('/').pop();
          if (what === 'reveal') { if (exported) openOS(exported); return json(res, 200, {}); }
          if (what === 'export') { try { const r = await require('./export').save(ids.map(db.get).filter(Boolean), b.format, { chords: b.chords !== false }); exported = r.folder; return json(res, 200, r); } catch (e) { return json(res, 200, { error: String(e.message || e) }); } }
          if (what === 'bulk') {
            const n = db.bulk(ids, b.set || {}, b.add, b.drop);
            if (state.song && ids.includes(state.song.id)) songAgain();
            return json(res, 200, { n });
          }
          ids.forEach(db.remove); if (state.song && ids.includes(state.song.id)) { state.song = null; bcast(); }
          return json(res, 200, { ok: 1 });
        }
        if (p === '/api/songs' && req.method === 'POST') {
          const b = await body(req), id = Array.isArray(b) ? db.saveMany(b) : db.save(b);
          if (!Array.isArray(b) && state.song && state.song.id === +id) songAgain();   // edits to the live song show at once
          return json(res, 200, { id });
        }
        if (m && req.method === 'GET') return json(res, 200, db.get(+m[1]) || {});
        if (m && req.method === 'DELETE') { db.remove(+m[1]); if (state.song && state.song.id === +m[1]) { state.song = null; bcast(); } return json(res, 200, { ok: 1 }); }
        return json(res, 404, {});
      }
      if (p === '/canva/callback' && local) {   // Canva sends the browser back here after sign-in
        let msg = 'Signed in to Canva. You can close this tab and go back to LAMP.';
        try { await canva.callback(u.searchParams); } catch (e) { msg = String(e.message || e); }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<!doctype html><meta charset="utf-8"><body style="font:18px system-ui;padding:40px">' + msg.replace(/[<>&]/g, ''));
      }
      const wf = p.match(/^\/webfonts\/(inter|plus-jakarta-sans|jetbrains-mono|geist|roboto)\.woff2$/);
      if (wf) {
        const file = path.join(__dirname, 'node_modules', '@fontsource-variable', wf[1], 'files', wf[1] + '-latin-wght-normal.woff2');
        if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'max-age=86400' }); return fs.createReadStream(file).pipe(res);
      }
      if (p === '/fonts.css') { res.writeHead(200, { 'Content-Type': 'text/css', 'Cache-Control': 'no-store' }); return res.end(fonts.css(local ? null : liveFonts())); }
      const fm = p.match(/^\/fonts\/(\d+)$/);
      if (fm) { const f = fonts.file(+fm[1]); if (f && !local && !liveFonts().has(fonts.familyOf(+fm[1])) && !fonts.aliased(+fm[1])) { res.writeHead(403); return res.end(); } if (!f) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'font/ttf' }); return send(res, f); }
      if (p.startsWith('/vendor/pdfjs/')) {   // PDF reader for the browser (used to draw PDF and converted PowerPoint pages)
        const f = /^pdf(\.worker)?\.min\.mjs$/.test(path.basename(p)) && pdfjsFile(path.basename(p));
        if (!f) { res.writeHead(404); return res.end('pdfjs-dist not installed'); }
        res.writeHead(200, { 'Content-Type': MIME['.mjs'] }); return send(res, f);
      }
      if (p.startsWith('/media/')) {   // uploaded files, with Range support so video can seek
        // other devices may fetch only what is live: slides (for phones), and backgrounds / media once an added screen shows them
        if (!local && !(remoteCfg().on && u.searchParams.get('k') === mediaKey())) { const n = path.basename(decodeURIComponent(p)), l = liveFiles(); if (!l.slides.has(n) && !(l.other.has(n) && (screens().some(s => s.media) || (state.media && state.media.file === n)))) { res.writeHead(403); return res.end(); } }
        const f = path.join(MEDIA, path.basename(decodeURIComponent(p)));
        if (!isFile(f)) { res.writeHead(404); return res.end('Not found'); }
        const size = fs.statSync(f).size, type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
        if (r) { const a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
          if (a > b || a >= size) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }); return res.end(); }
          res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); return send(res, f, { start: a, end: b }); }
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size }); return send(res, f);
      }
      const f = path.join(PUB, p === '/' ? (local ? 'operator.html' : 'stage.html') : p);
      if (!f.startsWith(PUB) || !isFile(f)) { res.writeHead(404); return res.end('Not found'); }
      if (p.startsWith('/deckcraft/') && u.searchParams.get('look') && ['GET', 'HEAD'].includes(req.method)) {   // the slide editor in the colours of the main window
        const look = u.searchParams.get('look');
        if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }); return res.end(deckTheme.page(fs.readFileSync(f, 'utf8'), look)); }
        const t = p.endsWith('.wasm') && deckTheme.patch(f, look);
        if (t) {
          res.writeHead(200, { 'Content-Type': 'application/wasm', 'Content-Length': t.size, 'Cache-Control': 'max-age=31536000, immutable' }); if (req.method === 'HEAD') return res.end();
          const cut = o => fs.createReadStream(f, o).on('error', () => res.destroy());
          return cut({ end: t.from - 1 }).on('end', () => { res.write(t.bytes); cut({ start: t.from + t.bytes.length }).pipe(res); }).pipe(res, { end: false });
        }
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', ...(/^\/deckcraft\/.+-[0-9a-f]{16}/.test(p) ? { 'Cache-Control': 'max-age=31536000, immutable' } : {}) });
      send(res, f);
    } catch (e) { if (res.headersSent) res.destroy(); else json(res, 500, { error: String(e) }); }   // a reply already begun can only be cut off
  });

  const wss = new WebSocketServer({ server, maxPayload: 1e6, verifyClient: ({ req }) => sameOrigin(req) });
  wss.on('error', () => {});
  const bcast = () => { const m = JSON.stringify({ type: 'state', ...view() }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  // the Mac joined another network, or its own Wi-Fi started: the main window shows the new address at once
  let at = lanIps().join(); setInterval(() => { const now = lanIps().join(); if (now === at) return; at = now; const m = JSON.stringify({ type: 'net', ips: lanIps() }); wss.clients.forEach(c => c.local && c.readyState === 1 && c.send(m)); }, 2000).unref();
  const sendPhones = () => { const n = [...wss.clients].filter(c => !c.local).length, m = JSON.stringify({ type: 'phones', n }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  // Everything that changes what is live: the operator (WebSocket) and, since v0.13, assistants (POST /api/go)
  const go = m => {
    if ((m.songId && !db.get(m.songId)) || (m.presId && !db.presGet(m.presId)) || (m.mediaId && !db.mediaGet(m.mediaId))) return bcast();   // it has been deleted: what is live stays
    const t0 = Date.now(), pos0 = state.vid.pos + (state.vid.play && !state.blank ? (t0 - state.vid.since) / 1000 : 0); let reset = false;   // where the video is now
    const fresh = () => { reset = true; state.slide = 0; state.step = 0; state.blank = false; state.clear = false; state.vid = { ...state.vid, play: true, rs: state.vid.rs + 1 }; };
    if (m.songId !== undefined) { const was = state.song && state.song.id; state.song = m.songId ? db.get(m.songId) : null; state.pres = state.media = null; fresh(); if (state.song && state.song.id !== was) songTempo(state.song, true); }
    if (m.presId !== undefined) { state.pres = m.presId ? db.presGet(m.presId) : null; state.song = state.media = null; fresh(); }
    if (m.mediaId !== undefined) { state.media = m.mediaId ? db.mediaGet(m.mediaId) || null : null; state.song = state.pres = null; fresh(); }
    if (m.vid && typeof m.vid === 'object') { const v = m.vid; state.vid = { play: v.play === undefined ? state.vid.play : !!v.play, loop: v.loop === undefined ? state.vid.loop : !!v.loop, mute: v.mute === undefined ? state.vid.mute : !!v.mute, rs: v.restart ? state.vid.rs + 1 : state.vid.rs }; if (v.restart) { state.vid.play = true; reset = true; } }
    if (m.slide !== undefined) { state.slide = m.slide; state.step = 0; state.clear = false; }   // a new slide ends Clear
    if (m.step !== undefined) state.step = Math.max(0, Math.round(+m.step) || 0);   // clicks made on an animated slide
    if (m.blank !== undefined) state.blank = m.blank;
    if (m.clear !== undefined) state.clear = !!m.clear;   // Clear: no words or slide on the audience screens, background carries on
    state.vid.pos = reset ? 0 : pos0; state.vid.since = t0;
    if (m.fade !== undefined) state.fade = Math.max(0, Math.min(10, +m.fade || 0));
    if (m.metro && typeof m.metro === 'object') {
      const c = m.metro, now = Date.now();
      let o = state.metro;
      if (o.bpm && /^([1-9]|1[0-6])\/(2|4|8|16)$/.test(c.sig) && c.sig !== o.sig) o = state.metro = { ...o, sig: c.sig, beats: Screens.beatsOf(c.sig, o.beats), t0: now + LEAD };   // a new bar starts
      if (c.on !== undefined) setMetro(!!c.on);
      const bpm = o.bpm && Screens.bpmOf(c.bpm, o.bpm);
      if (bpm !== o.bpm) state.metro = { ...o, bpm, t0: now - (now - o.t0) * o.bpm / bpm };   // carries on from the same point in the bar
    }
    if (m.lps !== undefined) state.lps = Math.max(0, Math.min(8, Math.round(+m.lps) || 0));
    if (m.slide !== undefined) { const n = state.song ? songSlides().length : state.pres ? state.pres.slides.length : 1; state.slide = Math.max(0, Math.min(n - 1, Math.round(+state.slide) || 0)); }   // only slides that exist
    bcast();
  };
  wss.on('connection', (ws, req) => {
    const local = isOperator(req);
    ws.local = local;
    ws.on('error', () => {});   // a malformed message closes that connection, not LAMP
    ws.on('close', sendPhones);
    setTimeout(sendPhones, 50);
    ws.send(JSON.stringify({ type: 'state', ...view() }));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.type === 'time') return ws.send(JSON.stringify({ type: 'time', t: m.t, now: Date.now() }));   // any screen may ask the time, to keep the beat
      // Start / Stop of the metronome is the one thing a phone may change, if the operator allows it
      if (m.type === 'metro') { const o = phoneCfg(); if (local || (o.metro && o.metroCtl)) { setMetro(!!m.on); bcast(); } return; }
      if (!local) return; // only the host computer can control the slides
      // the projector reports where its video is, so phones and screens can stay with it
      if (m.type === 'vpos') { if (typeof m.t === 'number' && m.t >= 0 && state.media) { state.vid.pos = m.t; state.vid.since = Date.now(); bcast(); } return; }
      if (m.type !== 'go') return;
      try { go(m); } catch (e) { console.error('Go:', e.message); }
    });
  });

  return new Promise((resolve, reject) => {
    const tryPort = p => {
      server.once('error', e => (e.code === 'EADDRINUSE' && p < base + 20) ? tryPort(p + 1) : reject(e));
      server.listen(p, '0.0.0.0');
    };
    server.once('listening', () => resolve(server.address().port));   // the port actually in use, after any busy ones
    tryPort(base);
  });
}
module.exports = { start };
