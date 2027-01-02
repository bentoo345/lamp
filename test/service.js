// Part of `npm test`: song order, saved services, timers, Recently deleted, song history and music, and two laptops that share them through a stand-in for Google Drive. Temporary folders only.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-svc-'));
process.env.HOME = process.env.USERPROFILE = home; process.env.LAMP_PLAY_MS = '150';
const WebSocket = require('ws'), merge = require('../lib/merge'), { C } = require('../lib/pdf');
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.error('FAIL  the service checks took too long'); process.exit(1); }, 60000).unref();
let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };
const BODY = '{c: Verse 1}\none a\none b\n\n{c: Chorus}\n[G]chorus a\nchorus b\n\n{c: Verse 2}\ntwo a\n\n{c: Bridge}\nbridge a';

// ---- a small Google Drive: files with properties, resumable uploads
const files = new Map(); let during = null; const meanwhile = async on => { if (during && during.on === on) { const f = during.fn; during = null; await f(); } }; let id = 0; const pending = new Map();   // during: something the person does while a file is on its way
const google = http.createServer(async (q, r) => {
  const c = []; for await (const x of q) c.push(x); const b = Buffer.concat(c), u = new URL(q.url, 'http://x'), js = o => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)); }, m = /\/files\/([^/?]+)/.exec(u.pathname);
  if (/token/.test(q.url)) return js({ access_token: 'x', expires_in: 3600 }); if (/about/.test(q.url)) return js({ user: {} });
  if (u.pathname.startsWith('/upload/')) { const meta = JSON.parse(b), k = String(++id); pending.set(k, { old: m && m[1], meta }); r.setHeader('location', `http://127.0.0.1:${google.address().port}/put/${k}`); return js({}); }
  if (u.pathname.startsWith('/put/')) { const p = pending.get(u.pathname.slice(5)); if (/core\.json/.test(JSON.stringify(p.meta))) await meanwhile('put'); const k = p.old || 'f' + (++id), f = files.get(k) || {}; files.set(k, { ...f, ...p.meta, id: k, data: b, modifiedTime: new Date(Date.now() + id).toISOString() }); return js({ id: k }); }
  if (m && q.method === 'DELETE') { files.delete(m[1]); return js({}); }
  if (m && u.searchParams.get('alt') === 'media') { if (/core\.json/.test(JSON.stringify(files.get(m[1]).appProperties))) await meanwhile('get'); return r.end(files.get(m[1]).data); }
  if (m && q.method === 'PATCH') { Object.assign(files.get(m[1]), JSON.parse(b)); return js({}); }
  js({ files: [...files.values()].map(({ data, ...f }) => f) });
});

(async () => {
  await new Promise(r => google.listen(0, '127.0.0.1', r)); process.env.LAMP_DRIVE_API = 'http://127.0.0.1:' + google.address().port; process.env.LAMP_DRIVE_TOKEN = process.env.LAMP_DRIVE_API + '/token';
  const { start } = require('../server');
  const laptop = async (name, base) => {
    const dir = path.join(home, name); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'lamp-drive.json'), JSON.stringify({ refresh: 'r', clientId: 'c', clientSecret: 's', mode: 'hidden' }));
    const port = await start(path.join(dir, 'lamp.db'), base), B = 'http://127.0.0.1:' + port;
    const api = async (u, b, method) => (await fetch(B + u, b === undefined && !method ? {} : { method: method || 'POST', body: b === undefined ? undefined : JSON.stringify(b) })).json();
    const state = () => new Promise((ok, no) => { const w = new WebSocket('ws://127.0.0.1:' + port); w.on('error', no); w.on('message', d => { const m = JSON.parse(d); if (m.type === 'state') { w.close(); ok(m); } }); });
    const sync = async (o = { pull: true }) => { const was = (await api('/api/drive')).last; await api('/api/drive/sync', o); for (let i = 0; i < 100; i++) { await wait(30); const s = await api('/api/drive'); if (s.state !== 'syncing' && (s.last !== was || ['conflict', 'error', 'newer'].includes(s.state))) return s; } throw new Error('sync did not finish'); };
    return { dir, B, api, state, sync, song: async (title, o) => (await api('/api/songs', { title, body: BODY, ...o })).id };
  };
  const A = await laptop('a', 8700), D = await laptop('d', 8730), api = A.api;
  const where = async () => { const s = await A.state(), sl = C.live(s.song.body, 2); return { s, sl, name: sl[s.slide].name, line: sl[s.slide].lines[0], next: (sl[s.slide + 1] || {}).name, all: C.sections(sl).filter(x => !x.empty).map(x => x.name).join() }; };

  await t('song order: short forms, repeats and mistakes are read', () => {
    const r = C.readOrder(BODY, 'v1 c V2, C b Cx2 q'); assert.deepStrictEqual([...r.order], ['Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge', 'Chorus', 'Chorus']); assert.deepStrictEqual([...r.bad], ['q']);
    assert.strictEqual(C.arrange(BODY, []), BODY); assert.strictEqual(C.arrange(BODY, ['Gone']), BODY); assert.strictEqual(C.live(C.arrange(BODY, C.parts(BODY).map(p => p.tok)), 2).length, C.live(BODY, 2).length);
    const two = '{c: Chorus}\nx\n\n{c: Verse}\ny\n\n{c: Chorus}\nz'; assert.deepStrictEqual([...C.parts(two).map(p => p.tok)], ['Chorus', 'Verse', 'Chorus~2']); assert.ok(/z/.test(C.arrange(two, ['Chorus~2'])) && !/x/.test(C.arrange(two, ['Chorus~2'])));
  });
  const s1 = await A.song('Ordered'), order = ['Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge', 'Chorus', 'Chorus'];
  await t('a song goes live in the order of the open service, for every way of sending it', async () => {
    const sv = await api('/api/services', { name: 'Sunday', day: '2030-01-06', open: true, items: [{ t: 'head', title: 'Worship' }, { t: 'song', id: s1, title: 'Ordered', order, note: 'wait' }] }); assert.ok(sv.uid && sv.items.every(x => x.k));
    await api('/api/go', { songId: s1 }); let w = await where(); assert.strictEqual(w.all, order.join()); assert.ok(w.sl[0].empty);
    await api('/api/go', { songId: s1, order: null }); w = await where(); assert.strictEqual(w.all, 'Verse 1,Chorus,Verse 2,Bridge'); assert.ok(!w.s.song.order);
  });
  await t('on the spot: a section can be sung next, or at once, and the plan goes on after it', async () => {
    await api('/api/go', { songId: s1 }); const ch = (await where()).sl.findIndex(x => x.name === 'Chorus'); await api('/api/go', { slide: ch }); await api('/api/go', { insert: 'Chorus' });
    let w = await where(); assert.strictEqual(w.all, 'Verse 1,Chorus,Chorus,Verse 2,Chorus,Bridge,Chorus,Chorus'); assert.strictEqual(w.s.slide, ch); assert.strictEqual(w.name, 'Chorus'); assert.strictEqual(w.next, 'Chorus');
    await api('/api/go', { insert: 'Bridge', jump: true }); w = await where(); assert.strictEqual(w.name, 'Bridge'); assert.strictEqual(w.next, 'Chorus');
    await api('/api/go', { songId: s1, order: null }); await api('/api/go', { slide: 1 }); await api('/api/go', { insert: 'Bridge' }); w = await where(); assert.strictEqual(w.all, 'Verse 1,Bridge,Chorus,Verse 2,Bridge'); assert.strictEqual(w.name, 'Verse 1');
    await api('/api/go', { insert: 'Nothing' }); assert.strictEqual((await where()).all, w.all);
  });
  await t('changing the order, or the song, keeps the words that are live', async () => {
    await api('/api/go', { songId: s1 }); const w0 = await where(), at = C.sections(w0.sl).filter(x => x.name === 'Chorus')[1].i; await api('/api/go', { slide: at });
    await api('/api/go', { order: ['Chorus', 'Verse 2', 'Chorus', 'Bridge'] }); let w = await where(); assert.strictEqual(w.s.slide, C.sections(w.sl).filter(x => x.name === 'Chorus')[1].i); assert.strictEqual(w.next, 'Bridge');
    await api('/api/songs', { ...(await api('/api/songs/' + s1)), body: BODY.replace('bridge a', 'new bridge') }); w = await where(); assert.strictEqual(w.all, 'Chorus,Verse 2,Chorus,Bridge'); assert.ok(/new bridge/.test(w.s.song.body)); assert.strictEqual(w.name, 'Chorus');
  });
  await t('phones may read the open service and its songs, and nothing else; the operator can switch that off', async () => {
    const lan = Object.values(os.networkInterfaces()).flat().find(x => x.family === 'IPv4' && !x.internal), P = lan ? A.B.replace('127.0.0.1', lan.address) : A.B, get = async u => (await fetch(P + u)).json();
    const l = await get('/api/setlist'), it = l.items.find(x => x.t === 'song'); assert.strictEqual(l.name, 'Sunday'); assert.strictEqual(it.order, 'V1 C V2 C B C×2'); assert.ok(!JSON.stringify(l).includes('wait'), 'notes stay private');
    const s = (await get('/api/setlist?k=' + it.k)).song; assert.strictEqual(C.sections(C.live(s.body)).filter(x => !x.empty).length, 7); assert.deepStrictEqual(await get('/api/setlist?k=none'), {}); if (lan) assert.strictEqual((await fetch(P + '/api/songs/' + s1)).status, 403);
    await api('/api/phone', { setlist: false }); assert.deepStrictEqual(await get('/api/setlist'), { items: [] }); assert.deepStrictEqual(await get('/api/setlist?k=' + it.k), { items: [] }); await api('/api/phone', { setlist: true });
  });
  await t('templates: headings, countdowns and slides without songs and passages; the same name replaces; the list of services does not show them', async () => {
    const at = (await api('/api/services')).open.uid, sv = await api('/api/services', { name: 'Usual', day: '2030-02-03', items: [{ t: 'head', title: 'Worship', note: 'stand' }, { t: 'song', id: s1, title: 'Ordered' }, { t: 'pres', id: 9, title: 'John 1', sub: 'Bible' }, { t: 'timer', title: 'Starts in', mins: 5 }] });
    await api('/api/services/template', { uid: sv.uid, name: 'Weekly' }); const d = await api('/api/services/template', { uid: sv.uid, name: 'Weekly' }); assert.strictEqual(d.templates.length, 1); assert.ok(!d.list.some(s => s.tpl || s.name === 'Weekly'));
    const made = await api('/api/services/new', { name: 'Next week', day: '2030-02-10', from: d.templates[0].uid }), o = (await api('/api/services')).open; assert.strictEqual(o.uid, made.uid); assert.strictEqual(o.items.map(x => x.t).join(), 'head,timer'); assert.strictEqual(o.items[0].note, 'stand'); assert.ok(!o.tpl && o.day === '2030-02-10');
    const M = require('../lib/merge'), T = { uid: 'a', name: 'W', day: '', items: [], tpl: true, updated: 1 }; assert.strictEqual(M.extra({ services: { a: T } }, { services: { a: { ...T, name: 'X', updated: 2 } } }, { services: { a: { ...T, updated: 3, bg: 4 } } }).services.a.tpl, true);
    for (const u of [made.uid, sv.uid]) await api('/api/services/delete', { uid: u }); await api('/api/services/open', { uid: at });
  });
  await t('assistants see the song in the order it is sung', async () => { const l = await api('/api/live'); assert.deepStrictEqual(l.item.order, ['Chorus', 'Verse 2', 'Chorus', 'Bridge']); });
  await t('a countdown: minutes, a time of day, one more minute, and the time on its slide', async () => {
    const t0 = Date.now(); await api('/api/go', { timer: { k: 'x', title: 'Starts <in>', mins: 5 } }); let p = (await A.state()).pres; assert.ok(Math.abs(p.timer.end - t0 - 300000) < 1500); assert.ok(p.slides[0].els[0].paras[1].runs[0].cd === p.timer.end);
    const h = C.richBox(p.slides[0], () => '', 1.7); assert.ok(/class="cd"[^>]*>5:00</.test(h) && /Starts &lt;in&gt;/.test(h) && /background-color:transparent/.test(h));
    const end = p.timer.end; await api('/api/go', { timer: { add: 60 } }); assert.strictEqual((await A.state()).pres.timer.end, end + 60000);
    const d = new Date(Date.now() + 2 * 3600e3), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); await api('/api/go', { timer: { k: 'y', until: hm } }); p = (await A.state()).pres; const e = new Date(p.timer.end); assert.ok(e.getHours() === d.getHours() && e.getMinutes() === d.getMinutes() && e > Date.now());
    assert.strictEqual((await api('/api/live')).item.type, 'countdown'); assert.deepStrictEqual([C.left(-61000), C.left(0), C.left(299500), C.left(3661000)], ['+1:01', '0:00', '5:00', '1:01:01']);
  });
  await t('the speaker’s timer runs, pauses, carries on, changes length and resets, whatever is live', async () => {
    const talk = async o => (await api('/api/go', { talk: o }), (await A.state()).talk); let k = await talk({ mins: 20 }); assert.deepStrictEqual(k, { secs: 1200, end: 0, left: 0 });
    k = await talk({ on: true }); assert.ok(Math.abs(k.end - Date.now() - 1200000) < 1500); const e = k.end; await api('/api/go', { songId: s1 }); assert.strictEqual((await A.state()).talk.end, e);
    k = await talk({ mins: 25 }); assert.strictEqual(k.end, e + 300000); await wait(60); k = await talk({ on: false }); assert.ok(!k.end && k.left > 1490000 && k.left < 1500000); const l = k.left; await wait(60); k = await talk({ on: true }); assert.ok(Math.abs(k.end - Date.now() - l) < 1000); k = await talk({ reset: true }); assert.ok(!k.end && !k.left);
    k = await talk({ add: 60 }); assert.strictEqual(k.secs, 1560); k = await talk({ on: true }); const f = k.end; k = await talk({ add: -120 }); assert.strictEqual(k.end, f - 120000); await talk({ on: false }); const q = (await A.state()).talk.left; k = await talk({ add: 60 }); assert.strictEqual(k.left, q + 60000);   // v4.5.0
    const d = new Date(Date.now() + 90 * 60000), hm = x => String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); k = await talk({ until: hm(d) }); assert.ok(k.end && !k.left && hm(new Date(k.end)) === hm(d) && k.secs === 1560); const e2 = k.end; for (const u of [hm(new Date(Date.now() - 120000)), '25:00', 'x', {}, 7]) assert.strictEqual((await talk({ until: u })).end, e2);
    k = await talk({ warn: 2 }); assert.deepStrictEqual([C.talkLook(k, 121000), C.talkLook(k, 119000), C.talkLook(k, -1), C.talkLook({ secs: 1200 }, 299000), C.talkLook({ secs: 600 }, 61000)], ['', 'soon', 'over', 'soon', '']); for (const bad of [NaN, 'x', {}, null]) await talk({ add: bad }); k = await talk({ reset: true }); assert.deepStrictEqual(k, { secs: 1560, warn: 120, end: 0, left: 0 }); k = await talk({ warn: null }); assert.ok(!('warn' in k));
  });
  await t('a heading with minutes starts the speaker’s timer with its first item, runs on when a song interrupts it, and ends with the next heading (v4.5)', async () => {
    await api('/api/go', { talk: { mins: 30, reset: true } }); const id = await A.song('Timed'), sv = await api('/api/services', { name: 'Timed', day: '', open: true, items: [{ t: 'song', id, k: 'a' }, { t: 'head', title: 'Worship', k: 'h1' }, { t: 'song', id, k: 'b' }, { t: 'head', title: 'Sermon', k: 'h2', mins: 25 }, { t: 'song', id, k: 'c' }, { t: 'song', id, k: 'd' }, { t: 'head', title: 'Empty', k: 'h3', mins: 5 }] });
    const on = async part => { await api('/api/go', { songId: id, part }); return (await A.state()).talk; }, near = (k, secs) => assert.ok(Math.abs(k.end - Date.now() - secs * 1000) < 1500, JSON.stringify(k)); let k = await on('a'); assert.ok(!k.end); k = await on('b'); assert.ok(!k.end);
    k = await on('c'); near(k, 1500); assert.strictEqual(k.head, 'h2'); await api('/api/go', { talk: { add: -300 } }); const e = (await A.state()).talk.end; k = await on('d'); assert.strictEqual(k.end, e); k = await on('b'); assert.deepStrictEqual(k, { secs: 1800, end: 0, left: 0 }); k = await on('c'); assert.strictEqual(k.end, e);   // back in the sermon
    await api('/api/go', { talk: { head: 'h2' } }); near((await A.state()).talk, 1500); await api('/api/go', { talk: { head: 'h3' } }); k = (await A.state()).talk; near(k, 300); assert.strictEqual(k.head, 'h3'); await api('/api/go', { talk: { head: 'no' } }); assert.strictEqual((await A.state()).talk.end, k.end);
    await on('b'); await api('/api/go', { talk: { mins: 10, on: true } }); const own = (await A.state()).talk; await api('/api/go', { songId: id }); k = await on('a'); assert.strictEqual(k.end, own.end); await api('/api/go', { talk: { mins: 30, reset: true } });   // started by hand: left alone
  });
  await t('Recently deleted gives a song back with its number, background and style', async () => {
    const id = await A.song('Lost'); await api('/api/settings', { songId: id, songBg: 'none', style: { scope: id, value: { size: 70 } } }); await api('/api/songs/' + id, undefined, 'DELETE'); assert.ok(!(await api('/api/songs/' + id)).id);
    const b = (await api('/api/deleted'))[0]; assert.strictEqual(b.title, 'Lost'); assert.strictEqual((await api('/api/deleted', { restore: b.id })).id, id); assert.strictEqual((await api('/api/songs/' + id)).title, 'Lost');
    const s = await api('/api/settings'); assert.ok(s.songBg[id] === 'none' && s.styles.songs[id].size === 70); assert.ok((await api('/api/deleted', { restore: b.id })).error);
  });
  await t('Recently deleted gives a presentation and a picture back with their files; for good means for good', async () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex'), up = async (scope, name = 'p.png') => (await (await fetch(`${A.B}/api/media?scope=${scope}&name=${name}`, { method: 'POST', body: png })).json()).id, got = async f => (await fetch(A.B + '/media/' + f)).status, file = async i => (await api('/api/media')).find(m => m.id === i);
    const im = await up('pres'), p = (await api('/api/pres', { title: 'Deck', slides: [{ text: '', img: im }] })).id, f = (await file(im)).file; await api('/api/pres/delete', { ids: [p] }); assert.ok(!(await file(im))); assert.strictEqual(await got(f), 200);
    await api('/api/deleted', { restore: (await api('/api/deleted'))[0].id }); assert.strictEqual((await api('/api/pres/' + p)).slides[0].img, im); assert.ok(await file(im));
    const m = await up('media'), mf = (await file(m)).file; await api('/api/media/delete', { ids: [m] }); const b = (await api('/api/deleted'))[0]; assert.strictEqual(b.kind, 'media'); await api('/api/deleted', { forget: [b.id] }); await wait(50); assert.strictEqual(await got(mf), 404);
  });
  await t('a deleted service can be restored', async () => { const s = await api('/api/services', { name: 'Old', day: '2030-02-01', items: [{ t: 'song', id: s1, title: 'Ordered' }] }); await api('/api/services/delete', { uid: s.uid }); const b = (await api('/api/deleted'))[0]; assert.strictEqual(b.kind, 'service'); await api('/api/deleted', { restore: b.id }); assert.ok((await api('/api/services')).list.some(x => x.uid === s.uid && x.n === 1)); });
  await t('song history: once a day, only after it has been live a while; a day can be taken out; exported as a table', async () => {
    const id = await A.song('Used', { ccli: '123', author: 'Someone, Other' }), of = async () => (await api('/api/history')).find(x => x.id === id); await api('/api/go', { songId: id }); await api('/api/go', { songId: s1 }); await wait(200); assert.ok(!await of());
    await api('/api/go', { songId: id }); await api('/api/go', { slide: 1 }); await wait(250); await api('/api/go', { songId: id }); await wait(200); const h = await of(); assert.ok(h.n === 1 && h.ccli === '123' && h.days.length === 1);
    const x = await api('/api/history', { export: true }); assert.ok(x.path.startsWith(home)); const csv = fs.readFileSync(x.path, 'utf8'); assert.ok(/Used,"Someone, Other",123,1,/.test(csv)); await api('/api/history', { remove: id, day: h.days[0] }); assert.ok(!await of());
  });
  await t('music: sound files and links are kept apart from media, and odd links are refused', async () => {
    const r = await (await fetch(A.B + '/api/media?scope=music&name=Offering.mp3', { method: 'POST', body: Buffer.alloc(50) })).json(); assert.ok(r.id); assert.ok((await (await fetch(A.B + '/api/media?scope=music&name=x.png', { method: 'POST', body: 'x' })).json()).error);
    const l = await api('/api/music/link', { url: 'https://open.spotify.com/intl-de/track/abc123?si=zzz', name: 'Song' }), all = await api('/api/media'), m = all.find(x => x.id === l.id); assert.ok(m.type === 'link' && m.scope === 'music' && m.file === 'https://open.spotify.com/track/abc123');
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'http://x.com/a', 'spotify:user:x', '-a Calculator', '']) assert.ok((await api('/api/music/link', { url, name: 'n' })).error, url);
  });

  // ---- two laptops
  await t('merging: both sides add, move, change and delete, and nothing is lost', () => {
    const it = (k, o) => ({ k, title: k, ...o }), base = [it('a'), it('b'), it('c')], ks = l => l.map(x => x.k).join('');
    assert.strictEqual(ks(merge.list(base, [it('a'), it('x'), it('b'), it('c')], [it('c'), it('a'), it('b'), it('y')])), 'caxby'); assert.strictEqual(ks(merge.list(base, [it('a'), it('c')], base)), 'ac');
    const r = merge.list(base, [it('a', { note: 'hi' }), it('b'), it('c')], [it('a', { order: ['C'] }), it('c')]); assert.deepStrictEqual(r, [it('a', { note: 'hi', order: ['C'] }), it('c')]);
    assert.strictEqual(ks(merge.list(base, [it('a'), it('b', { note: 'n' }), it('c')], [it('a'), it('c')])), 'abc');   // a change beats a deletion
  });
  const songs = async L => (await L.api('/api/songs?all=1&q=')).map(s => s.title).sort().join(), svcs = async L => (await L.api('/api/services')).list.map(s => s.name).sort().join();
  await t('a new laptop takes the shared library and its services', async () => { await api('/api/go', { songId: 0 }); assert.strictEqual((await A.sync()).state, 'ok'); assert.strictEqual((await D.sync()).state, 'ok'); assert.strictEqual(await songs(D), await songs(A)); assert.strictEqual(await svcs(D), await svcs(A)); });
  await t('two people add songs and plan the same service at the same time: both keep everything, and nobody is asked', async () => {
    const uid = (await api('/api/services')).list.find(s => s.name === 'Sunday').uid, get = async L => { await L.api('/api/services/open', { uid }); return (await L.api('/api/services')).open; };
    const a = await get(A), d = await get(D); assert.deepStrictEqual(a.items, d.items); const x = await A.song('From A'), y = await D.song('From D'); assert.notStrictEqual(x, y);
    await A.api('/api/services', { uid, items: [...a.items, { t: 'song', id: x, title: 'From A' }] }); await D.api('/api/services', { uid, items: [{ t: 'head', title: 'Welcome' }, ...d.items.map(i => i.t === 'song' ? { ...i, note: 'softly' } : i), { t: 'song', id: y, title: 'From D' }] });
    await A.api('/api/services', { name: 'Next week', day: '2030-01-13', items: [] });
    for (const L of [A, D, A, D]) assert.strictEqual((await L.sync()).state, 'ok');
    assert.ok(/From A/.test(await songs(D)) && /From D/.test(await songs(A))); assert.strictEqual(await songs(A), await songs(D)); assert.strictEqual(await svcs(A), await svcs(D)); assert.ok(/Next week/.test(await svcs(D)));
    const l = (await get(A)).items; assert.deepStrictEqual(l, (await get(D)).items); assert.deepStrictEqual(l.map(i => i.title).sort(), ['From A', 'From D', 'Ordered', 'Welcome', 'Worship']); assert.strictEqual(l.find(i => i.title === 'Ordered').note, 'softly'); assert.ok(l.find(i => i.title === 'Ordered').order);
  });
  await t('a service’s background travels between laptops and stays when the other one changes something else', async () => {
    const uid = (await api('/api/services')).list.find(s => s.name === 'Sunday').uid, of = async L => (await L.api('/api/services')).list.find(s => s.uid === uid); await A.api('/api/services', { uid, bg: 'none' }); await D.api('/api/services', { uid, name: 'Sunday again' }); for (const L of [A, D, A, D]) assert.strictEqual((await L.sync()).state, 'ok');
    for (const L of [A, D]) { const s = await of(L); assert.strictEqual(s.bg, 'none'); assert.strictEqual(s.name, 'Sunday again'); } await A.api('/api/services', { uid, bg: null }); for (const L of [A, D, A]) await L.sync(); assert.ok(!(await of(D)).bg && !(await of(A)).bg);
  });
  await t('looking at another service does not change the background of what is live', async () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex'), m = await (await fetch(A.B + '/api/media?scope=bg&name=x.png', { method: 'POST', body: png })).json(), id = await A.song('Lit'), a = await api('/api/services', { name: 'Lit', items: [{ t: 'song', id, title: 'Lit', k: 'lit1' }], bg: m.id, open: true }), b = await api('/api/services', { name: 'Other', items: [], bg: 'none' });
    await api('/api/go', { songId: id, part: 'lit1' }); const f = (await A.state()).bg.file; await api('/api/services/open', { uid: b.uid }); await api('/api/go', { slide: 1 }); assert.strictEqual((await A.state()).bg.file, f); await api('/api/go', { songId: id }); assert.strictEqual((await A.state()).bg, null); await api('/api/go', { songId: 0 }); for (const s of [a, b]) await api('/api/services/delete', { uid: s.uid });
  });
  await t('backgrounds: the part, the song’s own, its heading, the service, then the default of the tab', async () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex'), up = async n => (await (await fetch(`${A.B}/api/media?scope=bg&name=${n}.png`, { method: 'POST', body: png })).json()).id, [d, s, h, own] = [await up('d'), await up('s'), await up('h'), await up('own')], id = await A.song('Parts'), bib = (await api('/api/pres', { title: 'John 3', bible: true, slides: [{ text: 'x' }] })).id;
    const song = (k, o) => ({ t: 'song', id, title: 'Parts', k, ...o }); await api('/api/settings', { bg: d });
    const sv = await api('/api/services', { name: 'Parts', open: true, bg: s, items: [song('a'), song('b', { bg: own }), { t: 'head', title: 'Sermon', k: 'h1', bg: h }, song('c'), song('e', { bg: 'none' }), { t: 'pres', id: bib, title: 'John 3', sub: 'Bible', k: 'f' }, { t: 'head', title: 'After', k: 'h2' }, song('g')] });
    const see = async m => { await api('/api/go', m); const { bg, base } = await A.state(); assert.strictEqual((bg || {}).id, (base || {}).id); return bg ? { [d]: 'default', [s]: 'service', [h]: 'heading', [own]: 'own' }[bg.id] : 'none'; }, part = k => see(k === 'f' ? { presId: bib, part: k } : { songId: id, part: k });
    const r = []; for (const k of ['a', 'b', 'c', 'e', 'f', 'g']) r.push(await part(k)); assert.strictEqual(r.join(), 'service,own,heading,none,heading,service'); assert.strictEqual(await see({ songId: id }), 'default'); assert.strictEqual(await see({ presId: bib }), 'default');
    await part('a'); await api('/api/services', { uid: sv.uid, items: sv.items.map(x => x.k === 'a' ? { ...x, bg: h } : x) }); assert.strictEqual((await A.state()).bg.id, h);   // changed while it is live
    await api('/api/services', { uid: sv.uid, bg: 'none' }); assert.strictEqual(await part('g'), 'none'); assert.strictEqual(await see({ songId: id }), 'default');   // a service without backgrounds does not reach the song list
    await api('/api/settings', { bibleBg: false }); assert.strictEqual(await see({ presId: bib }), 'none'); assert.strictEqual(await part('f'), 'heading'); await api('/api/settings', { bibleBg: true, songId: id, songBg: own }); assert.strictEqual(await see({ songId: id }), 'own'); assert.strictEqual(await part('c'), 'own'); assert.strictEqual(await part('e'), 'none'); await api('/api/settings', { bibleBg: h, bg: null, songId: id, songBg: null }); assert.strictEqual(await see({ presId: bib }), 'heading'); await api('/api/settings', { bibleBg: true }); await api('/api/go', { songId: 0 }); await api('/api/services/delete', { uid: sv.uid });
  });
  await t('a background on one slide: live, in Recently deleted, and gone with a new one for the song', async () => {
    const m = async n => (await fetch(A.B + '/api/media?scope=bg&name=' + n, { method: 'POST', body: 'x' }).then(r => r.json())).id, one = await m('one.png'), two = await m('two.png'), id = await A.song('Slides'), bgOf = async slide => { await api('/api/go', { slide }); return ((await A.state()).bg || {}).id; };
    const { body } = await api('/api/songs/' + id), sl = C.live(body, 2), key = C.slideKey(sl, 1);
    await api('/api/settings', { songId: id, songBg: one }); await api('/api/settings', { songId: id, slides: { [key]: two } }); await api('/api/go', { songId: id, slide: 0 });
    assert.strictEqual(await bgOf(0), one); assert.strictEqual(await bgOf(1), two); assert.strictEqual(await bgOf(sl.length - 1), two);
    await api('/api/songs/' + id, undefined, 'DELETE'); assert.ok(!(await api('/api/settings')).slideBg[id]); await api('/api/deleted', { restore: (await api('/api/deleted')).find(x => x.title === 'Slides').id }); assert.deepStrictEqual((await api('/api/settings')).slideBg[id], { [key]: two });
    await api('/api/settings', { songId: id, songBg: two, keep: 1 }); assert.ok((await api('/api/settings')).slideBg[id]); await api('/api/settings', { songId: id, songBg: one }); assert.ok(!(await api('/api/settings')).slideBg[id]); await api('/api/go', { songId: 0 });
  });
  await t('+ can add to a service that is not the open one', async () => {
    const id = await A.song('Added'), a = await api('/api/services', { name: 'One', open: true, items: [] }), b = await api('/api/services', { name: 'Two', items: [{ t: 'head', title: 'H' }] }); const r = await api('/api/services/add', { uid: b.uid, items: [{ t: 'song', id, title: 'Added' }] });
    assert.deepStrictEqual(r.items.map(x => x.title), ['H', 'Added']); assert.ok(r.items[1].k); assert.strictEqual((await api('/api/services')).open.uid, a.uid); assert.ok((await api('/api/services/add', { uid: 'gone', items: [] })).error); for (const s of [a, b]) await api('/api/services/delete', { uid: s.uid });
  });
  if (process.platform !== 'win32') await t('Spotify: only links to it are passed on, as one plain address, and what it answers is understood', async () => {
    const log = path.join(home, 'spotify.log'), say = path.join(home, 'say'), fake = path.join(home, 'osascript'); fs.writeFileSync(say, 'playing\n61500\n240000\nA Song\nSomeone'); fs.writeFileSync(fake, `#!/bin/sh\nshift 2\nif [ $# -gt 0 ]; then echo "$@" >> "${log}"; fi\n[ -f "${say}" ] && cat "${say}" || { echo "Not authorised (-1743)" >&2; exit 1; }\n`, { mode: 0o755 }); process.env.LAMP_OSASCRIPT = fake;
    const sp = (await api('/api/music/link', { url: 'https://open.spotify.com/track/abc123?si=x', name: 'S' })).id, web = (await api('/api/music/link', { url: 'https://example.com/a', name: 'W' })).id, act = b => api('/api/music/spotify', b);
    const r = await act({ do: 'play', id: sp }); assert.deepStrictEqual(r, { app: true, state: 'playing', pos: 61.5, dur: 240, name: 'A Song', artist: 'Someone' }); assert.ok((await act({ do: 'play', id: web })).error && (await act({ do: 'play', id: 1e6 })).error && (await act({ do: 'say hi' })).error); assert.ok((await act({ do: 'seek', to: '12.4; quit' })).error); await act({ do: 'seek', to: 90.2 });
    assert.strictEqual(fs.readFileSync(log, 'utf8'), 'spotify:track:abc123\n90\n'); fs.writeFileSync(say, 'closed'); assert.strictEqual((await act()).state, 'closed'); fs.unlinkSync(say); assert.ok(/Automation/.test((await act({ do: 'pause' })).error)); delete process.env.LAMP_OSASCRIPT;
    const U = require('../lib/spotify').uri; for (const x of ['https://open.spotify.com/user/x', 'spotify:track:a"b', 'https://evil.com/track/a', '']) assert.strictEqual(U(x), '');
  });
  await t('the same song edited on both: the later one stays, the other goes to Recently deleted', async () => {
    const id = (await A.api('/api/songs?q=From A'))[0].id, was = await A.api('/api/songs/' + id); await A.api('/api/songs', { ...was, author: 'Early' }); await wait(15); await D.api('/api/songs', { ...was, author: 'Late' }); for (const L of [A, D, A]) await L.sync();
    for (const L of [A, D]) assert.strictEqual((await L.api('/api/songs/' + id)).author, 'Late'); const b = [...await A.api('/api/deleted'), ...await D.api('/api/deleted')]; assert.ok(b.some(x => x.title === 'From A'));
  });
  await t('a deletion reaches the other laptop, and can be undone there', async () => { const id = (await A.api('/api/songs?q=From D'))[0].id; await A.api('/api/songs/' + id, undefined, 'DELETE'); await A.sync(); await D.sync(); assert.ok(!(await D.api('/api/songs/' + id)).id); const b = (await D.api('/api/deleted')).find(x => x.title === 'From D'); assert.strictEqual((await D.api('/api/deleted', { restore: b.id })).id, id); await D.sync(); await A.sync(); assert.strictEqual((await A.api('/api/songs/' + id)).title, 'From D'); });
  await t('a song edited while an upload or a download is under way is never overwritten by the older copy', async () => {
    const id = await A.song('Race'); await A.sync(); await D.sync(); const was = await api('/api/songs/' + id), edit = (L, o) => L.api('/api/songs', { ...was, ...o }), author = async L => (await L.api('/api/songs/' + id)).author;
    await edit(A, { author: 'one' }); during = { on: 'put', fn: () => edit(A, { author: 'two' }) }; await A.sync(); assert.ok(!during, 'the edit was made during the upload'); await A.sync(); assert.strictEqual(await author(A), 'two');
    during = { on: 'get', fn: () => D.song('Written meanwhile') }; await D.sync(); assert.ok(!during, 'the edit was made during the download'); for (const L of [D, A, D]) await L.sync();
    for (const L of [A, D]) { assert.strictEqual(await author(L), 'two'); assert.ok(/Written meanwhile/.test(await songs(L))); }
  });
  await t('the languages of a song reach the other laptop, survive other edits, and come back from Recently deleted', async () => {
    const L1 = { on: 'zh', last: 'zh', t: { zh: [['Verse 1', '一']], ms: [['Verse 1', 'satu']] } }, plain = await A.song('No languages'), id = +(await A.api('/api/songs', { title: 'Languages', body: BODY, langs: L1 })).id, get = L => L.api('/api/songs/' + id);
    for (const L of [A, D]) await L.sync(); assert.deepStrictEqual((await get(D)).langs, L1); assert.deepStrictEqual((await D.api('/api/songs/' + plain)).langs, {});
    const { langs, ...rest } = await get(D); await D.api('/api/songs', { ...rest, author: 'New' }); await D.api('/api/songs/bulk', { ids: [id], add: ['grace'] }); for (const L of [D, A]) await L.sync(); const a = await get(A); assert.deepStrictEqual([a.author, a.langs], ['New', L1]);
    await A.api('/api/songs/delete', { ids: [id] }); const b = (await A.api('/api/deleted')); const x = (b.list || b).find(x => x.title === 'Languages'); await A.api('/api/deleted', { restore: x.id }); assert.deepStrictEqual((await get(A)).langs, L1);
    const row = { id: 1, title: 'a', updated: 1 }, lib = s => ({ songs: [s], media: [], pres: [], settings: [] }), mine = { ...row, langs: '{"t":{}}' }, base = merge.rowsBase(lib(mine));   // a laptop with an older LAMP sends the song without them
    assert.deepStrictEqual(merge.core(base, lib(mine), lib({ ...row, title: 'b', updated: 2 })).lib.songs, [{ ...row, title: 'b', updated: 2, langs: mine.langs }]);
    assert.strictEqual(merge.core(base, lib(mine), lib({ ...mine, langs: '{"t":{"ms":[]}}', updated: 2 })).lib.songs[0].langs, '{"t":{"ms":[]}}');
  });
  await t('folders from two laptops are put together: what either put in, took out or renamed counts, and an older LAMP does not lose them (v3.4)', async () => {
    const f = o => ({ songs: [], media: [], pres: [], settings: o === null ? [] : [{ k: 'folders', v: JSON.stringify(o) }] }), x = (name, ...i) => ({ kind: 'songs', name, items: Object.fromEntries(i.map(n => [n, 1])) }), got = (b, m, t) => JSON.parse((merge.core(merge.rowsBase(f(b)), f(m), f(t)).lib.settings.find(s => s.k === 'folders') || { v: 'null' }).v);
    const base = { aaaa: x('A', 1, 2, 3), bbbb: x('B', 1) }; assert.deepStrictEqual(got(base, { aaaa: x('New', 1, 2, 3, 4), bbbb: x('B', 1) }, { aaaa: x('A', 1, 3, 5), cccc: x('C', 9) }), { aaaa: x('New', 1, 3, 4, 5), cccc: x('C', 9) }); assert.deepStrictEqual(got(base, base, null), base);
    const { folders, id } = await A.api('/api/folders', { kind: 'songs', name: 'Kept' }); assert.ok(id && folders.length); const db = require('../lib/db')(path.join(home, 'old.db')); db.setSet('folders', base); db.importLib({ songs: [], settings: [{ k: 'bg', v: 'null' }] }); assert.deepStrictEqual(db.setGet('folders'), base); db.importLib({ settings: [{ k: 'folders', v: '{}' }] }); assert.deepStrictEqual(db.setGet('folders'), {});
    db.setSet('folders', { '__proto__x': 5, ok11: { kind: 'songs', name: 7, items: { 'x"': 1, 4: 1 } }, bad1: { kind: 'nope' } }); assert.deepStrictEqual(require('../server/folders')(db).ids('ok11'), [4]); assert.strictEqual(require('../server/folders')(db).list().length, 1);
  });
  await t('the lights show goes to the other computer through Google Drive; the newest wins, the old one is kept, and the light box stays as it is there (v4.1.1)', async () => {
    const file = c => path.join(c.dir, 'lamp-lights.json'), read = c => JSON.parse(fs.readFileSync(file(c), 'utf8')), tell = async (c, ...l) => { const w = new (require('ws'))(c.B.replace('http', 'ws')); await new Promise(r => { w.onopen = r; }); for (const o of l) w.send(JSON.stringify({ type: 'part', part: 'lights', do: o })); await wait(900); w.close(); };
    await A.api('/api/go', { songId: 0 }); await D.api('/api/go', { songId: 0 }); await tell(D, { out: { ip: '127.0.0.9' } }); await tell(A, { example: 1 }, { out: { ip: '127.0.0.7' } }); const n = read(A).rig.length; assert.ok(n > 5); await A.sync(); await D.sync(); let d = read(D); assert.strictEqual(d.rig.length, n); assert.strictEqual(d.out.ip, '127.0.0.9', 'its own light box'); assert.notStrictEqual(d.cid, read(A).cid);
    await tell(D, { look: { id: 'verse', name: 'Calm blue' } }); await D.sync(); await A.sync(); assert.strictEqual(read(A).looks.find(l => l.id === 'verse').name, 'Calm blue'); assert.ok(fs.existsSync(file(A) + '.before-sync')); await tell(A, { master: 1 }); assert.strictEqual(read(A).looks.find(l => l.id === 'verse').name, 'Calm blue', 'the running program read it again'); assert.strictEqual(read(A).out.ip, '127.0.0.7');
  });
  await t('nothing changes under a service that is live', async () => { const id = (await D.api('/api/songs?q=Ordered'))[0].id; await D.api('/api/go', { songId: id }); await A.api('/api/services', { name: 'While live', day: '', items: [] }); await A.sync(); await D.api('/api/drive/sync', { pull: true }); await wait(400); assert.ok(!/While live/.test(await svcs(D))); await D.api('/api/go', { songId: 0 }); await D.sync(); assert.ok(/While live/.test(await svcs(D))); });
  console.log(n + ' service checks passed'); google.close(); try { fs.rmSync(home, { recursive: true, force: true }); } catch {} process.exit();   // Windows keeps the open library locked
})();
