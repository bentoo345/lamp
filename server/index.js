// LAMP's server: opens the library, puts the parts in server/ together, and listens. The main window, the projector, the phones and the assistants all talk to it.
//   server/live.js     what is live, and the one function that changes it
//   server/practice.js a window that practises: a "what is live" of its own
//   server/files.js    pictures, video, music and PowerPoints beside the library
//   server/remote.js   the phone remote and its PIN
//   server/band.js     what musicians answer the music director, and the worship leader
//   server/api.js      /api/ requests, with the routes in routes-library, routes-service and routes-connect
//   server/lights-remote.js  the phone of whoever does the lights, with a PIN of its own
//   server/parts.js    the parts of LAMP, each with its own window; server/desks.js: other computers that work with this one
//   server/pages.js    everything else: LAMP's pages, fonts and uploaded files
const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const openDb = require('../lib/db'), makeFonts = require('../lib/fonts'), makeCanva = require('../lib/canva'), makeDrive = require('../lib/drive'), net = require('../lib/net');
const makeLive = require('./live'), makeFiles = require('./files'), makeRemote = require('./remote'), makeMd = require('./md'), makeMidi = require('./midi'), makeVoice = require('./voice'), makeSubs = require('./subs'), secureLine = require('./secure'), guard = require('./guard'), makeApi = require('./api'), makePages = require('./pages');

const isLocal = a => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(a);
// The operator is this Mac addressed as this Mac: a website that points its own name at 127.0.0.1 does not count
const isOperator = req => isLocal(req.socket.remoteAddress) && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.host || '');
// Browsers name the page that sent a request; other websites may not change anything or connect
const sameOrigin = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
// Modern browsers also say so when another website asks for a picture or an address of LAMP. Only the ways back from a sign-in may come from outside
const outsider = (req, p) => ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']) && /^\/(api|media|fonts)\//.test(p) && p !== '/api/drive/callback';
const DOORS = ['/', '/app', '/app.json', '/stage.html', '/remote.html', '/screen.html', '/app.webmanifest', '/trust.html'];   // where a code may be brought (door.js)
const addresses = net.addresses;   // the Mac's own Wi-Fi (Internet Sharing) first, then the others

// one copy of the library per day, the newest seven kept
function backUp(db, dir) {
  const today = path.join(dir, 'lamp-' + new Date().toLocaleDateString('en-CA') + '.db'); if (fs.existsSync(today)) return;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  db.backup(today + '.tmp').then(() => {
    fs.renameSync(today + '.tmp', today);
    for (const f of fs.readdirSync(dir).filter(f => /^lamp-[\d-]+\.db$/.test(f)).sort().slice(0, -7)) fs.unlinkSync(path.join(dir, f));
  }).catch(e => console.error('Library backup failed:', e.message));
}

function start(dbFile, base = 8000, more = {}) {   // more.parts: the tests bring a part of their own
  const beside = what => path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-' + what), MEDIA = beside('media'), BACKUPS = beside('backups'), FONTS = beside('fonts');
  const db = openDb(dbFile), fonts = makeFonts(FONTS); backUp(db, BACKUPS);
  const lock = () => { for (const [f, mode] of [[dbFile, 0o600], [dbFile + '-wal', 0o600], [dbFile + '-shm', 0o600], [MEDIA, 0o700], [BACKUPS, 0o700], [FONTS, 0o700]]) try { fs.chmodSync(f, mode); } catch {} };   // only this person's account can read the library
  const port = () => server.address().port;

  // ---- everyone connected. to: which of them (all, unless given)
  const all = () => [...wss.clients, ...secureLine.clients()];
  // what is live goes to everybody at each click. A presentation is most of it, so a page that asked for it (`once`, Chords.deck) gets the slides one time, and after that only their number; the phone remote only hears that something changed
  let deck = '', deckV = 0; const decks = m => { if (!m.pres) return null; const p = JSON.stringify(m.pres); if (p !== deck) { deck = p; deckV++; } const s = JSON.stringify({ ...m, pres: undefined, presV: deckV }).slice(0, -1); return { full: s + ',"pres":' + p + '}', lean: s + ',"pres":{"same":1}}', v: deckV }; };
  const tellState = m => { const d = decks(m), s = d ? d.full : JSON.stringify(m); for (const c of all()) { if (c.readyState !== 1 || c.practice || c.light) continue; if (c.remote) { c.send(`{"type":"state","build":"${m.build}"}`); continue; } c.send(d && c.keeps && c.deckV === d.v ? d.lean : s); if (d) c.deckV = d.v; } };
  // the pad sounds in one window only: the main window that came last
  const tellPad = m => { const l = all().filter(c => c.main && c.readyState === 1); l.forEach((c, i) => c.send(JSON.stringify({ ...m, on: m.on && i === l.length - 1 }))); };
  const send = (m, to = () => true) => { if (m.type === 'state') { follow(); return tellState(m); } if (m.type === 'library') follow(); if (m.type === 'pad') return tellPad(m); const s = JSON.stringify(m); for (const c of all()) if (c.readyState === 1 && !c.light && to(c)) c.send(s); }, windows = c => c.local, phones = c => !c.local && !c.remote && !c.desk && !c.light;   // the phone remote listens too, but is not a musician's phone
  let follow = () => {}; const tellPhones = () => send({ type: 'phones', n: all().filter(phones).length });
  const changed = () => send({ type: 'library' }, c => c.local || c.desk);   // the library or the services changed underneath the main window (Google Drive, or something restored)
  // something was saved in one window: the others read it again. by: the joined computer that did it, or nothing for this one
  let due = 0; const others = new Set(), saved = by => { follow(); if (!by && !all().some(c => c.desk)) return; others.add(by || ''); clearTimeout(due); due = setTimeout(() => { const l = [...others]; others.clear(); send({ type: 'library' }, c => (c.local || c.desk) && !(l.length === 1 && l[0] === (c.desk ? c.desk.id : ''))); }, 250); }

  // nothing is sent while the parts are being put together: the server does not listen yet
  const live = makeLive({ db, fonts, send }), canva = makeCanva(db, port), md = makeMd({ db, live, tell: m => send(m, windows) }), band = require('./band')({ live, md, to: send, mds: c => mds(c), bosses: c => mds(c) || c.local || !!(c.desk && c.desk.parts.includes('slides')), on: () => remote.cfg(), find: q => db.search(q, { all: true }).slice(0, 4).map(s => s.title) }), passes = require('./passes')({ db, changed: roles => swept(roles) }), remote = makeRemote({ db, live, md, passes }), mds = c => c.md && (c.lead ? remote.isLead(c.md) : remote.isMd(c.md)), voice = makeVoice({ db, live, md, tell: m => send(m, mds) }), midi = makeMidi({ db, live, md, voice: () => voice, tell: m => send(m, windows) }); live.setVoice(voice.on); Object.assign(md, band.own, { names: band.names, settle: band.settle }); { const set = remote.setup; remote.setup = b => { const c = set(b); if (!c.band) band.clear(); return c; }; } band.here(() => all().some(c => c.readyState === 1 && mds(c) && !c.lead));
  require('../lib/packs').init(path.dirname(dbFile), over => { send({ type: 'extras', ...require('../lib/packs').status() }, windows); if (over) { const l = require('../lib/listen'); send({ type: 'heard', state: l.status() }, windows); voice.sync(); } }); const mic = require('./mic'); mic.init(() => all().filter(c => c.main && c.readyState === 1).pop());
  const ears = require('../lib/listen'), subs = makeSubs({ live, send }); ears.tell(m => { send(m, windows); subs.hear(m, ears.status().subs); });
  // the library changed under what is live: those who practise see it too
  for (const f of ['songEdited', 'presEdited', 'removed']) { const real = live[f]; live[f] = (...a) => { real(...a); for (const c of all()) if (c.practice) c.practice[f](...a); }; }
  const tellDesks = () => setTimeout(() => send({ type: 'desks' }, windows), 60).unref();   // Settings, Connections shows who is here
  const tellVoice = () => { const l = all().filter(c => c.readyState === 1 && mds(c) && !c.away); voice.connected(l.length, l.length > 0 && l.every(c => c.mic)); band.push(); };
  // an iPad that sleeps or loses the Wi-Fi does not say goodbye: without this LAMP went on counting it, and told musicians that the MD had their message (v3.6)
  setInterval(() => { for (const c of all()) { c.quiet = (c.quiet || 0) + 1; if (c.quiet > (c.ping ? 2 : 4)) c.terminate(); else if (c.ping) c.ping(); } }, 8000).unref();
  const full = req => !isOperator(req) && all().filter(c => c._socket && c._socket.remoteAddress === req.socket.remoteAddress).length >= 150;   // open lines from one device
  const inside = req => isOperator(req) || remote.door.open(req) || /[?&]light\b/.test(req.url || '') || !!desks.of(req);   // may this phone read what is live?
  const server = http.createServer(), wss = new WebSocketServer({ server, maxPayload: 1e6, verifyClient: ({ req }) => sameOrigin(req) && !full(req) && inside(req) }); wss.on('error', () => {});
  const files = makeFiles({ db, MEDIA, fonts, live }); server.maxConnections = 3000; lock();
  const drive = makeDrive({ db, changed, dir: path.dirname(dbFile), MEDIA, FONTS, port, isLive: live.busy, lights: { file: beside('lights.json'), changed: () => parts.ask('lights', { reload: 1 }) }, backup: () => db.backup(path.join(BACKUPS, 'lamp-before-sync.db')) });
  setTimeout(() => drive.run({ pull: true }), 8000).unref();   // on start: take a newer library if nothing is live
  setInterval(() => drive.run({}), 120000).unref();   // then check every two minutes; newer libraries wait for the person

  const inPart = (c, id) => c.local || !!(c.desk && c.desk.parts.includes(id));
  const lamps = require('./lights-remote')({ db, parts: () => parts, lines: () => all().filter(c => c.light), others: () => { const c = remote.cfg(); return [c.pin, c.mdPin, c.leadPin]; }, news: () => tellDesks(), passes });
  // a phone was signed out, a PIN or the code is new, or a page was switched off: its open line hears so at once, and may do nothing more
  const coded = c => c.local || c.light || c.desk || !remote.door.on() || remote.door.right(c.code), swept = (roles = []) => setTimeout(() => {
    if (roles.includes('remote')) { remote.fresh(); live.bcast(); } lamps.sweep(); tellDesks();
    for (const c of all()) { if (!coded(c)) { c.close(); continue; } if (c.md && !mds(c) || c.rm && !remote.isRemote(c.rm)) { c.md = c.rm = ''; c.talks = false; if (c.readyState === 1) c.send('{"type":"out"}'); } } tellVoice();
  }).unref(), here = () => new Set(all().filter(c => c.readyState === 1).map(c => c.light ? passes.id('light', c.pin) : c.md ? passes.id(c.lead ? 'lead' : 'md', c.md) : passes.id('remote', c.rm)).filter(Boolean));
  { const set = remote.setup; remote.setup = b => { const c = set(b); swept(); return c; }; }   // the phone of whoever does the lights: apart from everything else
  const parts = require('./parts')({ tell: m => { send(m, c => inPart(c, m.part)); lamps.tell(m); }, show: m => { send(m, c => c.watch === m.part && inPart(c, m.part)); lamps.see(m); }, file: id => beside(id + '.json'), all: more.parts }), desks = require('./desks')({ db, parts, gone: is => { tellDesks(); for (const c of all()) if (c.desk && is(c.desk.id)) c.close(); } });
  const api = makeApi({ trust: { show: () => trust.show(), set: on => trust.set(on) }, here, passes, parts, desks, lamps, saved, online: () => new Set(all().filter(c => c.desk && c.readyState === 1).map(c => c.desk.id)), db, live, files, fonts, remote, midi, voice, drive, canva, changed, port, addresses, BACKUPS, ROOM: beside('lights-room.splat'), phones: () => all().filter(phones).map(c => c._socket.remoteAddress) });
  require('./find').answer({ on: () => desks.show(new Set()).on, port });
  // the lights follow what is live; a look can be learnt by a MIDI pad
  if (parts.has('lights')) { const f = require('./lights/follow')({ db, live, tell: m => parts.live('lights', m) }); follow = f.hear; f.hear(); midi.more(() => ((parts.now('lights').state || {}).show || { looks: [] }).looks.map(l => ['look:' + l.id, l.name, 'Lights']), id => parts.ask('lights', { tap: id.slice(5) })); }
  const pages = makePages({ files, fonts, live, remote, canva, lamps, named: () => secure.named() });
  const trust = require('./trust')({ dir: path.dirname(dbFile), port, named: () => secure.named(), changed: () => secure.sync(voice.on() || !!trust.real()) });   // the MD's iPhone
  const handle = async (req, res) => {
    const local = isOperator(req); for (const k in guard.HEADERS) res.setHeader(k, guard.HEADERS[k]);
    try {
      if (!local && !guard.phone(req.socket.remoteAddress)) return makeApi.json(res, 429, { error: 'Too many requests. Wait a moment.' });
      const url = new URL(req.url, 'http://x'); if (outsider(req, url.pathname)) return makeApi.json(res, 403, { error: 'Blocked: this request came from another website.' });
      if (!['GET', 'HEAD'].includes(req.method) && !sameOrigin(req)) return makeApi.json(res, 403, { error: 'Blocked: this request came from another website.' });
      if (url.pathname === '/api/line' && req.socket.encrypted && req.method === 'GET' && full(req)) return makeApi.json(res, 429, {});
      if (!local && remote.door.on()) { const k = url.searchParams.get('k'), p = url.pathname; if (k && DOORS.includes(p) && remote.door.knock(k, req.socket.remoteAddress)) { res.setHeader('Set-Cookie', remote.door.cookie()); req.headers.cookie = remote.door.cookie().split(';')[0]; } else if (!inside(req) && (/^\/(media|fonts)\//.test(p) && !remote.allows(k) || ['/fonts.css', '/api/setlist', '/api/line'].includes(p))) return makeApi.json(res, 403, { error: 'This LAMP is open to people with its code only.' }); }
      if (url.pathname === '/api/line' && req.socket.encrypted) return secureLine.line(req, res, url, join);
      if (req.socket.encrypted && ['/app', '/light', '/remote.html'].includes(url.pathname) && !secure.trusted(req) && /^[\w.-]+(:\d+)?$/.test(req.headers.host || '')) { res.writeHead(302, { Location: `http://${req.headers.host.split(':')[0]}:${server.address().port}${url.pathname}`, 'Cache-Control': 'no-store' }); return res.end(); }   // the secure address is for the MD's microphone alone: every other page goes back to the usual one. Not for the phone that trusts it: its app must stay at one address
      if (trust.answer(res, url.pathname)) return;
      await (url.pathname.startsWith('/api/') ? api : pages)(req, res, url, local, local ? null : desks.of(req));
    } catch (e) { if (res.headersSent) return res.destroy(); if (e.code === 413) res.setHeader('Connection', 'close'); const code = [400, 413].includes(e.code) ? e.code : local ? 500 : 400; makeApi.json(res, code, { error: code === e.code ? e.message : local ? String(e) : 'LAMP could not use that request.' }); }   // a reply already begun can only be cut off
  };
  server.on('request', handle);
  // the secure address, for the MD's own microphone: open only while voice commands are ticked
  const secure = secureLine.make({ dir: path.dirname(dbFile), handler: handle, base: 8443, real: () => trust.real(), upgrade: (req, sock, head) => wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws, req)), changed: () => live.bcast() }), { sync } = voice; live.setMic(secure.port);
  voice.sync = get => { sync(get); secure.sync(voice.on() || !!trust.real()); }; server.once('listening', () => trust.ready.then(() => secure.sync(voice.on() || !!trust.real())));
  const join = (ws, req) => {
    if (/[?&]light\b/.test(req.url || '')) { ws.light = true; const pace = guard.bucket(200, 60); ws.on('error', () => {}); ws.on('pong', () => { ws.quiet = 0; }); ws.on('close', tellDesks); return ws.on('message', (data, bin) => { ws.quiet = 0; if (bin || data.length > 64e3 || !pace(1)) return void ws.close(); let m; try { m = JSON.parse(data); } catch { return; } if (m && typeof m === 'object') lamps.hear(ws, m, req.socket.remoteAddress); }); }   // a line of its own: it hears nothing of the slides, and nothing it says reaches them
    const local = ws.local = isOperator(req); ws.code = remote.door.has(req); ws.remote = /[?&]remote\b/.test(req.url || ''); ws.screen = /[?&](screen|out)\b/.test(req.url || ''); ws.desk = local || !/[?&]desk\b/.test(req.url || '') ? null : desks.of(req);
    ws.on('error', () => {});   // a malformed message closes that connection, not LAMP
    if (ws.desk) tellDesks(); ws.on('close', () => { if (ws.desk) tellDesks(); if (ws.main && live.padNow().on) tellPad({ type: 'pad', ...live.padNow() }); mic.gone(ws); if (ws.md) { if (ws.talks) voice.talk({ drop: true }); tellVoice(); } tellPhones(); }); setTimeout(tellPhones, 50);
    { const m = { type: 'state', ...live.view() }, d = decks(m); ws.send(d ? d.full : JSON.stringify(m)); if (d) ws.deckV = d.v; }
    for (const id of parts.running()) if (inPart(ws, id)) ws.send(JSON.stringify(parts.now(id)));
    const pace = local ? () => true : guard.bucket(400, 100);
    ws.on('pong', () => { ws.quiet = 0; }); ws.on('message', (data, bin) => { ws.quiet = 0; if (!pace(1) || (!local && !bin && data.length > 64e3)) return void (ws.close && ws.close()); hear(data, bin).catch(e => console.error('Message:', e.message)); });   // whatever a phone sends, LAMP carries on
    const hear = async (data, bin) => {
      if (bin) { if (ws.main) return mic.from(ws, data); await ws.asked; if (ws.mic && mds(ws)) voice.sound(data); return; }   // the MD's own microphone (public/ear.js)
      let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.type === 'time') return ws.send(JSON.stringify({ type: 'time', t: m.t, now: Date.now() }));   // any screen may ask the time, to keep the beat
      // the music director's page: signs in with the PIN, then says when the voice button goes down and up. Everything else it asks goes through /api/remote
      if (m.type === 'md') { ws.asked = (async () => { ws.lead = m.lead === true; ws.md = typeof m.pin === 'string' && m.pin && !(await remote.answer({ as: ws.lead ? 'lead' : 'md', pin: m.pin, do: 'here' }, req.socket.remoteAddress)).denied ? String(m.pin) : ''; ws.mic = !!m.mic; ws.away = !!m.away; tellVoice(); tellDesks(); })().catch(() => {}); return; }
      if (m.type === 'rm') { ws.rm = typeof m.pin === 'string' && remote.isRemote(m.pin) ? m.pin : ''; tellDesks(); return; }   // the remote's page says which pass it has
      if (m.type === 'dot') { const at = v => typeof v === 'number' && v >= 0 && v <= 1; if (ws.rm && remote.isRemote(ws.rm)) send({ type: 'dot', ...(at(m.x) && at(m.y) ? { x: m.x, y: m.y } : {}) }, c => c.screen); return; }   // the remote's pointer; without a place it goes
      if (m.type === 'talk') { await ws.asked;   // pressed while the PIN was still being checked
        if (mds(ws)) { ws.talks = !!m.on && !m.tap; voice.talk({ ...m, lead: ws.lead }); } return; }
      if (m.type === 'unvoice') { if (mds(ws)) voice.undo(); return; }
      if (m.type === 'got') { if (mds(ws) && !ws.lead) band.got(m.n); return; }   // the MD's device has it
      if (m.type === 'once') { ws.keeps = true; return; }   // this page keeps the slides of the live presentation
      if (m.type === 'find') return band.look(ws, m);
      if (['say', 'who', 'reply'].includes(m.type)) return band.hear(ws, m, req.socket.remoteAddress);   // team messages
      if (m.type === 'part') { if (typeof m.part !== 'string' || !inPart(ws, m.part)) return; if ('watch' in m) { ws.watch = m.watch ? m.part : ''; if (m.watch) parts.ask(m.part, { see: 1 }); } else parts.ask(m.part, m.do); return; }
      if (local || ws.desk && ws.desk.parts.includes('slides')) {   // practising: this window's presses go to a stage of its own (practice.js)
        if (m.type === 'practice') { if (!!m.on === !!ws.practice) return; ws.practice = m.on ? require('./practice')({ db, fonts, tell: s => { if (ws.readyState === 1 && ws.practice) ws.send(JSON.stringify(s)); } }) : null; if (ws.practice) ws.practice.bcast(); else ws.send(JSON.stringify({ type: 'state', ...live.view() })); return; }
        if (ws.practice && ['go', 'metro', 'vpos'].includes(m.type)) { if (local || !require('./shapes').check('POST /api/go', m)) try { if (m.type === 'go') ws.practice.go(m); else if (m.type === 'metro') { ws.practice.setMetro(!!m.on); ws.practice.bcast(); } } catch (e) { console.error('Practice:', e.message); } return; }
      }
      if (ws.desk && ws.desk.parts.includes('slides') && !require('./shapes').check('POST /api/go', m)) {   // a joined computer: what is live, and nothing else on this line
        try { if (m.type === 'go') live.go(m); else if (m.type === 'metro') { live.setMetro(!!m.on); live.bcast(); } } catch (e) { console.error('Go:', e.message); } return; }
      if (!local) return;   // only the host computer can control the slides
      if (m.type === 'main') { ws.main = true; if (live.padNow().on) tellPad({ type: 'pad', ...live.padNow() }); return; } if (m.type === 'padok') return live.padHeard(!!m.ok); if (m.type === 'mic') return mic.says(ws, m.error);   // LAMP's main window, and its microphone (public/mic.js)
      if (m.type === 'metro') { live.setMetro(!!m.on); live.bcast(); return; }
      try { if (m.type === 'vpos') live.videoAt(m.t); else if (m.type === 'go') live.go(m); } catch (e) { console.error('Go:', e.message); }
    };
  };
  wss.on('connection', join);
  // the Mac joined another network, or its own Wi-Fi started: the main window shows the new address at once
  let at = addresses().join(); setInterval(() => { const now = addresses().join(); if (now !== at) { at = now; send({ type: 'net', ips: addresses() }, windows); } }, 2000).unref();

  return new Promise((resolve, reject) => {
    const tryPort = p => { server.once('error', e => (e.code === 'EADDRINUSE' && p < base + 20) ? tryPort(p + 1) : reject(e)); server.listen(p, '0.0.0.0'); };
    server.once('listening', () => resolve(port()));   // the port actually in use, after any busy ones
    tryPort(base);
  });
}
module.exports = { start };
