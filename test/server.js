// Part of `npm test`: the real server and library, on an empty library in a temporary folder. A crash of the server fails the run.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), net = require('net');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-test-')), file = path.join(home, 'lamp.db');
process.env.HOME = process.env.USERPROFILE = home;   // nothing touches the real library, backups or settings
const WebSocket = require('ws'), openDb = require('../lib/db');
const wait = ms => new Promise(r => setTimeout(r, ms));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
setTimeout(() => { console.error('FAIL  the server checks took too long'); process.exit(1); }, 60000).unref();
let n = 0;
(async () => {
  // a stand-in for Google, and a sign-in that is already there
  const google = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(/token/.test(q.url) ? { access_token: 'x', expires_in: 3600 } : /about/.test(q.url) ? { user: { displayName: 'Test Person', emailAddress: 'person@example.com', photoLink: 'javascript:x' } } : { files: [] })); });
  await new Promise(r => google.listen(0, '127.0.0.1', r)); process.env.LAMP_DRIVE_API = 'http://127.0.0.1:' + google.address().port; process.env.LAMP_DRIVE_TOKEN = process.env.LAMP_DRIVE_API + '/token';
  fs.writeFileSync(path.join(home, 'lamp-drive.json'), JSON.stringify({ refresh: 'r', clientId: 'c', clientSecret: 's' }));
  const port = await require('../server').start(file, 8600), B = 'http://127.0.0.1:' + port, pass = require('./pass')(() => 'http://127.0.0.1:' + port);
  const api = async (u, b, method) => (await fetch(B + u, b === undefined && !method ? {} : { method: method || 'POST', body: b === undefined ? undefined : JSON.stringify(b) })).json();
  const upload = async (name, scope) => (await (await fetch(`${B}/api/media?scope=${scope}&name=${name}`, { method: 'POST', body: PNG })).json()).id;
  const live = async () => (await api('/api/live')).item, alive = async () => assert.ok((await api('/api/info')).port);
  const state = () => new Promise((ok, no) => { const w = new WebSocket('ws://127.0.0.1:' + port); w.on('error', no); w.on('message', d => { const m = JSON.parse(d); if (m.type === 'state') { w.close(); ok(m); } }); });
  const t = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };

  await t('a malformed message from a phone does not stop LAMP', async () => {
    const s = net.connect(port, '127.0.0.1'); s.on('error', () => {});
    s.write(`GET / HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    await wait(150); s.write(Buffer.from([0xff, 0x80, 0, 0, 0, 0])); await wait(150); s.destroy(); await alive();
  });
  await t('empty and odd messages do not stop LAMP', async () => {
    const w = new WebSocket('ws://127.0.0.1:' + port); await new Promise(r => w.on('open', r));
    for (const m of ['null', '5', '{', '{"type":"go","songId":{}}']) w.send(m); await wait(150); w.close(); await alive();
    await api('/api/remote/setup', { on: true });
    assert.ok((await api('/api/remote', null)).denied); await alive();
  });
  await t('extra files: fetched, checked, carried on after a break, taken away again (v2.16.0)', async () => {
    const P = require('../lib/packs'), zlib = require('zlib'), crypto = require('crypto'), sha = (b, k, e) => crypto.createHash(k).update(b).digest(e), wait4 = async f => { for (let i = 0; i < 80; i++) { const s = await api('/api/extras'); if (f(s)) return s; await wait(100); } throw Error('waited too long: ' + JSON.stringify(await api('/api/extras'))); };
    const h = Buffer.alloc(512); h.write('package/../../evil.node'); h.write('00000000005\0', 124); h[156] = 48; const tgz = zlib.gzipSync(Buffer.concat([h, Buffer.from('hello'), Buffer.alloc(507 + 1024)])), big = crypto.randomBytes(3e6); let cut = true, asked = [];
    const files = http.createServer((q, r) => { asked.push(q.url + (q.headers.range || '')); const b = q.url === '/e' ? tgz : q.url === '/bad' ? Buffer.alloc(10) : big, at = +(/\d+/.exec(q.headers.range || '') || [0])[0]; r.writeHead(at ? 206 : 200); if (cut && q.url === '/m') { cut = false; r.write(b.subarray(0, 1e6), () => setTimeout(() => r.destroy(), 50)); } else r.end(b.subarray(at)); });
    await new Promise(r => files.listen(0, '127.0.0.1', r)); const F = 'http://127.0.0.1:' + files.address().port; P.fake({ engine: [['engine.tgz', F + '/e', tgz.length, sha(tgz, 'sha512', 'base64')]], small: [['m', F + '/m', big.length, sha(big, 'sha256', 'hex')]], best: [['b', F + '/bad', 10, 'ab'.repeat(32)]] });
    assert.strictEqual((await api('/api/extras', { add: '../x' })).busy, null); assert.ok((await api('/api/extras', { add: 'small' })).busy); await wait4(s => !s.busy && s.model === 'small'); assert.ok(asked.some(x => /^\/mbytes=[1-9]/.test(x)), asked.join());   // the second part only
    assert.ok(fs.existsSync(path.join(P.dir('engine'), 'evil.node')) && !fs.existsSync(path.join(home, 'evil.node'))); assert.deepStrictEqual(fs.readFileSync(path.join(P.dir('small'), 'm')), big);
    await api('/api/extras', { add: 'best' }); assert.strictEqual((await wait4(s => !s.busy)).why, 'check'); assert.strictEqual((await api('/api/extras')).model, 'small');
    const s = await api('/api/extras', { remove: 'small' }); assert.ok(!s.model && !fs.existsSync(path.join(home, 'lamp-extras')), 'left behind: ' + (fs.existsSync(path.join(home, 'lamp-extras')) && fs.readdirSync(path.join(home, 'lamp-extras')))); files.close();
  });
  await t('a damaged presentation gives an error, not a crash', async () => {
    const id = (await api('/api/pres', { title: 'P', slides: [{ els: [{ t: 'box', x: 1, y: 1, w: 1, h: 1, paras: [{}] }] }] })).id;
    assert.strictEqual((await fetch(B + '/api/deck?pres=' + id)).status, 500); await alive();
    const good = (await api('/api/pres', { title: 'Q', slides: [{ text: 'a' }] })).id, r = await fetch(B + '/api/deck?pres=' + good);
    assert.strictEqual(r.status, 200); assert.strictEqual(Buffer.from(await r.arrayBuffer()).toString('latin1', 0, 2), 'PK');
  });
  await t('letters are never broken by the way a save arrives', async () => {
    const body = '[Verse 1]\n奇異恩典 ’', data = Buffer.from(JSON.stringify({ title: 'x', body })), cut = data.indexOf(Buffer.from('奇')) + 1;
    const id = await new Promise(ok => { const q = http.request({ port, path: '/api/songs', method: 'POST' }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok(JSON.parse(b).id)); }); q.setNoDelay(); q.write(data.subarray(0, cut)); setTimeout(() => q.end(data.subarray(cut)), 60); });
    assert.strictEqual((await api('/api/songs/' + id)).body, body);
  });
  await t('filters by chords and BPM, bulk edit and export', async () => {
    const ids = []; for (const [title, tempo, body] of [['F1', '60', 'words'], ['F2', '120', '[G]words'], ['F3', '', '[C]words']]) ids.push((await api('/api/songs', { title, tempo, body, tags: 'Old, Keep' })).id);
    const find = async q => (await api('/api/songs?q=' + q)).map(s => s.title).filter(t => /^F\d$/.test(t)).join();
    assert.strictEqual(await find('&chords=no'), 'F1'); assert.strictEqual(await find('&chords=yes'), 'F2,F3'); assert.strictEqual(await find('&min=100'), 'F2'); assert.strictEqual(await find('&max=100'), 'F1');
    assert.strictEqual((await api('/api/songs/bulk', { ids: [...ids, 9999], add: 'New, keep', drop: 'old', set: { tempo: '90' } })).n, 3);
    const s = await api('/api/songs/' + ids[0]); assert.deepStrictEqual([s.tags, s.tempo, s.title, s.body], ['Keep, New', '90', 'F1', 'words']);
    for (const format of ['csv', 'pdf', 'openlp']) { const r = await api('/api/songs/export', { ids, format }); assert.ok(r.path.startsWith(path.join(home, 'Downloads')) && fs.existsSync(r.path), JSON.stringify(r)); if (format === 'openlp') assert.strictEqual(fs.readdirSync(r.path).length, 3); }
    assert.ok((await api('/api/songs/export', { ids: [], format: 'pdf' })).error);
    await api('/api/songs/delete', { ids }); assert.strictEqual(await find(''), '');
  });
  await t('key for the band: only when ticked, never in the middle of a part, held by a musician, put back with the next song (v3.5)', async () => {
    const id = (await api('/api/songs', { title: 'Lift', key: 'G', tempo: '90', timesig: '4/4', body: '{c: Verse 1}\n[G]one\n\n[D/F#]more\n\n{c: Chorus}\n[C]two\n\n[Em]four' })).id, S0 = state; await api('/api/go', { songId: id, lps: 0 });
    let c = await api('/api/remote/setup', { md: true }); const md = async o => api('/api/remote', { ...o, as: 'md', pin: await pass('md', c.mdPin) }), at = async () => { const s = await S0(); return [s.song.key, s.rise && s.rise.key, s.slide].join(); };
    assert.ok(/switched off/.test((await md({ do: 'key', by: 2 })).error)); assert.strictEqual(await at(), 'G,,0'); c = await api('/api/remote/setup', { keys: true });
    await md({ do: 'key', by: 2 }); assert.strictEqual(await at(), 'A,,0', 'nobody sings yet: at once'); await md({ do: 'key', home: true }); assert.strictEqual(await at(), 'G,,0');
    await api('/api/go', { slide: 1 }); await md({ do: 'swap', sec: 'Chorus', from: 'C', to: 'Am' }); await md({ do: 'key', by: 2 }); assert.strictEqual(await at(), 'G,A,1'); await api('/api/go', { slide: 2 }); assert.strictEqual(await at(), 'G,A,2', 'not in the middle of the verse');
    await api('/api/go', { slide: 3 }); assert.strictEqual(await at(), 'A,,3'); let s = await S0(); assert.ok(s.song.body.includes('[D]two') && s.song.body.includes('[E/G#]more') && !s.song.body.includes('[G]')); assert.deepStrictEqual(s.swaps, [{ sec: 'Chorus', from: 'D', to: 'Bm' }]);
    await md({ do: 'key', to: 'C' }); assert.strictEqual(await at(), 'A,C,3'); await md({ do: 'key' }); assert.strictEqual(await at(), 'A,,3'); await md({ do: 'key', by: 1 }); await md({ do: 'again' }); assert.strictEqual(await at(), 'Bb,,3', 'the same part once more is a beginning too');
    assert.ok((await api('/api/songs/' + id)).body.includes('[G]one'), 'the library keeps its key'); await api('/api/remote/setup', { keys: false }); assert.strictEqual(await at(), 'Bb,G,3'); await api('/api/go', { slide: 1 }); assert.strictEqual(await at(), 'G,,1');
    await api('/api/remote/setup', { keys: true }); await md({ do: 'key', by: 1 }); await api('/api/go', { songId: id }); assert.strictEqual(await at(), 'G,,0'); await api('/api/remote/setup', { keys: false, md: false });
  });
  await t('loop and count-in: a part goes round until let go or another is cued, also the last one; one bar is counted (v3.5)', async () => {
    const id = (await api('/api/songs', { title: 'Round', key: 'G', tempo: '240', timesig: '4/4', body: '{c: Verse 1}\none\n\n{c: Chorus}\ntwo\n\nthree\n\n{c: Tag}\nfour' })).id, c = await api('/api/remote/setup', { md: true }), md = async o => api('/api/remote', { ...o, as: 'md', pin: await pass('md', c.mdPin) }), S0 = state;
    await api('/api/go', { songId: id, lps: 0 }); const go = async n => { await api('/api/go', { slide: n }); const s = await S0(); return s.slide + (s.loop ? s.loop.name : ''); };
    assert.ok(/not begun/.test((await md({ do: 'loop', on: true })).error)); await go(2); await md({ do: 'loop', on: true }); assert.strictEqual(await go(3), '3Chorus'); assert.strictEqual(await go(4), '2Chorus'); await md({ do: 'step', d: 1 }); await md({ do: 'step', d: 1 }); assert.strictEqual((await S0()).slide, 2);
    await md({ do: 'cue', tok: 'Tag' }); await md({ do: 'loop', on: true }); assert.ok(!(await S0()).cued, 'the last press counts'); await md({ do: 'cue', tok: 'Tag' }); await go(3); assert.strictEqual(await go(4), '4'); let s = await S0(); assert.ok(!s.cued && s.song.body.split('\n\n').length);
    await api('/api/go', { songId: id }); await go(4); await md({ do: 'loop', on: true }); await md({ do: 'step', d: 1 }); s = await S0(); assert.strictEqual(s.slide + s.loop.name, '4Tag'); assert.strictEqual(await go(1), '1'); 
    await md({ do: 'countin' }); s = await S0(); assert.ok(s.count.beats === 4 && s.count.end - s.count.t0 === 1000 && s.count.t0 === s.metro.t0 && s.count.t0 > s.now); await wait(1700); assert.strictEqual((await S0()).count, null);
    const x = (await api('/api/songs', { title: 'No tempo', body: 'x' })).id; await api('/api/go', { songId: x }); assert.ok(/no tempo/.test((await md({ do: 'countin' })).error)); await api('/api/remote/setup', { md: false });
  });
  await t('team messages: everyone sees who said what, the first answer ends it, only the MD and the computer take away or mute, and nobody learns another one’s id (v3.6.1)', async () => {
    const id = (await api('/api/songs', { title: 'Ask', key: 'G', body: '{c: Verse 1}\none\n\n{c: Chorus}\ntwo' })).id, nx = (await api('/api/songs', { title: 'Lantern Hill', key: 'D', body: 'x' })).id; await api('/api/services', { name: 'Team', day: '2031-01-05', open: true, items: [{ t: 'song', id, title: 'Ask', k: 'q1' }, { t: 'song', id: nx, title: 'Lantern Hill', k: 'q2' }] });
    await api('/api/go', { songId: id, part: 'q1', lps: 0 }); await api('/api/go', { slide: 1 }); const c = await api('/api/remote/setup', { md: true, keys: true, band: true }), md = async o => api('/api/remote', { ...o, as: 'md', pin: await pass('md', c.mdPin) }); assert.ok((await api('/api/remote', { as: 'lead', do: 'list', pin: c.mdPin })).denied, 'off until it is ticked'); { const d = await api('/api/remote/setup', { lead: true }), L = async o => api('/api/remote', { as: 'lead', pin: await pass('lead', d.leadPin), ...o }); assert.ok(new Set([d.pin, d.mdPin, d.leadPin]).size > 1 && d.leadPin !== d.mdPin); assert.ok((await L({ do: 'list' })).items && (await L({ do: 'list', pin: c.mdPin })).denied); for (const x of [{ do: 'metro', bpm: 199 }, { do: 'chords', key: 'C', list: ['C'] }, { do: 'key', by: 2 }, { do: 'pad', on: true }, { do: 'countin' }]) assert.deepStrictEqual(await L(x), { ok: 1 }); const st = await api('/api/live'); assert.ok(st.metro.bpm !== 199); await api('/api/remote/setup', { lead: false }); assert.ok((await L({ do: 'list' })).denied); }
    const WS = require('ws'), ph = require('os').networkInterfaces(), ip = (Object.values(ph).flat().find(x => x.family === 'IPv4' && !x.internal) || {}).address, join = async (local, q = '') => { const w = new WS('ws://' + (local || !ip ? '127.0.0.1' : ip) + ':' + port + '/' + q); w.got = []; w.on('message', d => { const m = JSON.parse(d); if (['band', 'answer', 'told', 'said', 'found', 'log'].includes(m.type)) w.got.push(m); if (m.type === 'band' && w.acks) w.say({ type: 'got', n: m.n }); }); await new Promise(r => w.on('open', r)); w.say = o => w.send(JSON.stringify(o)); w.all = t => w.got.filter(m => m.type === t); w.line = () => (w.all('band').pop() || { list: [] }).list; w.names = () => w.line().map(x => x.name + ':' + x.t).join(); return w; };
    const boss = await join(), keys = await join(), drums = await join(), pc = await join(true), wall = await join(false, '?screen'); boss.acks = true; boss.say({ type: 'md', pin: await pass('md', c.mdPin) }); await wait(80); const A = 'aaaaaaaa', D = 'dddddddd', P = 'pppppppp';
    keys.say({ type: 'say', id: A, tag: 'tagtagta', name: 'Keys\u0000 <b>', n: 6 }); await wait(80); for (const w of [boss, drums, pc]) assert.strictEqual(w.names(), 'Keys <b>:What song?'); assert.strictEqual(wall.got.length, 0, 'never on a screen'); assert.ok(!JSON.stringify(drums.got).includes(A), 'an id is not told'); assert.deepStrictEqual(drums.line()[0].r, ['Lantern Hill', 'Wait']); assert.deepStrictEqual(keys.all('told'), [{ type: 'told', md: true, plan: 'Lantern Hill' }]);
    boss.say({ type: 'find', q: 'lant' }); drums.say({ type: 'find', q: 'lant' }); await wait(60); assert.deepStrictEqual(boss.all('found')[0].l, ['Lantern Hill']); assert.strictEqual(ip ? drums.all('found').length : 0, 0, 'a phone without the PIN does not search the library');
    const i = drums.line()[0].i; if (ip) { drums.say({ type: 'reply', id: D, name: 'Drums', i }); drums.say({ type: 'reply', id: D, name: 'Drums', i, mute: true }); await wait(60); assert.strictEqual(drums.names(), 'Keys <b>:What song?', 'a musician cannot take it away'); }
    drums.say({ type: 'reply', id: D, name: 'Drums', i, text: 'Something new' }); pc.say({ type: 'reply', id: P, name: 'Projection', i, text: 'Too late' }); await wait(80); assert.deepStrictEqual(keys.all('answer'), [{ type: 'answer', name: 'Drums', text: 'Something new' }]); assert.strictEqual(pc.names(), ''); assert.ok(pc.all('said').some(m => m.name === 'Drums' && m.to === 'Keys <b>' && m.t === 'Something new'));
    const late = await join(); late.say({ type: 'who', id: 'eeeeeeee' }); late.say({ type: 'who', id: 'eeeeeeee' }); await wait(80); assert.strictEqual(late.all('log').length, 1, 'once, however often it asks'); assert.deepStrictEqual(late.all('log')[0].l.map(e => [e.name, e.to, e.t].join('|')), ['Keys <b>||What song?', 'Drums|Keys <b>|Something new'], 'who joins later can read what was said'); assert.ok(!/aaaaaaaa|dddddddd/.test(JSON.stringify(late.got))); late.close();
    drums.say({ type: 'say', id: D, name: 'MD', n: 0 }); await wait(60); assert.deepStrictEqual(pc.all('said').pop(), { type: 'said', name: ip ? '“MD”' : pc.all('said').pop().name, t: 'Ready', tag: '' }); assert.strictEqual(pc.names(), '', '"Ready" passes by');
    pc.say({ type: 'say', id: P, name: 'Projection', n: 4 }); await wait(60); assert.deepStrictEqual(keys.line()[0].r, ['Chorus', 'Verse 1', 'Wait']); await md({ do: 'say', n: 9 }); pc.say({ type: 'say', id: P, name: 'Projection', text: 'Is this right?' }); await wait(60); assert.strictEqual(keys.names(), 'Projection:Is this right?', 'one for each person'); pc.say({ type: 'reply', id: P, i: keys.line()[0].i, name: 'Projection' }); await wait(60); assert.strictEqual(keys.names(), '');
    boss.say({ type: 'md', pin: await pass('md', c.mdPin), away: true }); boss.acks = false; await wait(2100); keys.say({ type: 'say', id: A, name: 'Keys', n: 2 }); await wait(2700); assert.strictEqual(keys.all('told').pop().md, false, 'an open line is no proof that the MD has it'); boss.acks = true; boss.say({ type: 'reply', id: 'bbbbbbbb', name: 'Leader', i: boss.line()[0].i, text: 'OK' }); await wait(60); assert.deepStrictEqual(keys.all('answer').pop(), { type: 'answer', name: 'Leader', text: 'OK' });
    await md({ do: 'key', by: 2 }); drums.say({ type: 'say', id: D, name: 'Drums', n: 1 }); await wait(60); assert.strictEqual((await state()).rise.hold, 'Drums'); await api('/api/go', { slide: 2 }); assert.strictEqual((await state()).song.key, 'G', 'somebody is not ready'); await md({ do: 'key', go: true }); await wait(40); assert.strictEqual(pc.names(), ''); await api('/api/go', { slide: 1 }); assert.strictEqual((await state()).song.key, 'A');
    for (let n = 0; n < 30; n++) keys.say({ type: 'say', id: A, name: 'Keys', n: 0 }); for (const m of [{ type: 'say' }, { type: 'say', id: { a: 1 }, name: ['x'], n: 1 }, { type: 'say', id: A, name: 'K', n: 99 }, { type: 'who', id: 5 }, { type: 'reply', id: A, name: 'K', i: {} }, { type: 'find', q: [] }]) keys.say(m); await wait(80); assert.ok(keys.all('told').length < 14, 'a phone that keeps tapping is slowed down');
    await wait(4200); keys.say({ type: 'say', id: A, name: 'Keys', n: 5 }); await wait(80); assert.strictEqual(pc.names(), 'Keys:Which key?'); pc.say({ type: 'reply', id: P, name: 'Projection', h: pc.all('log').pop().l[0].h, mute: true }); await wait(60); keys.say({ type: 'say', id: A, name: 'Keys', n: 5 }); await wait(60); assert.strictEqual(pc.names(), '', 'muted'); await api('/api/remote/setup', { band: false }); assert.strictEqual((await state()).asks, false); drums.say({ type: 'say', id: D, name: 'Drums', n: 4 }); await wait(60); assert.strictEqual(pc.names(), '');
    assert.ok(pc.all('log').some(m => m.l[0].name === 'Drums' && m.l[0].to === 'Keys <b>' && m.l[0].t === 'Something new'), 'the answer is in the chat');
    for (const w of [boss, keys, drums, pc, wall]) w.close(); await api('/api/remote/setup', { md: false, keys: false, band: true }); await api('/api/services', { close: true }).catch(() => {});
  });
  await t('music director: its own PIN and switch; cues wait, change and are taken back; chords are called and end with the song', async () => {
    const mk = async (title, body, key) => (await api('/api/songs', { title, body, key })).id, body = '{c: Verse 1}\n[G]one\n\n{c: Chorus}\n[C]two\n\n{c: Bridge}\n[D]three', a = await mk('MD one', body, 'G'), b = await mk('MD two', body, 'D');
    assert.ok((await api('/api/remote', { do: 'list', as: 'md', pin: '' })).denied);
    const c = await api('/api/remote/setup', { md: true, on: true }), md = async o => api('/api/remote', { ...o, as: 'md', pin: await pass('md', c.mdPin) }); assert.ok(/^\d{6}$/.test(c.mdPin) && c.mdPin !== c.pin);
    assert.ok((await api('/api/remote', { do: 'list', as: 'md', pin: c.pin })).denied); assert.ok((await api('/api/remote', { do: 'now', pin: c.mdPin })).denied);
    await api('/api/services', { name: 'MD', day: '', open: true, items: [{ t: 'song', id: a }, { t: 'head', title: 'Word' }, { t: 'song', id: b }] });
    const l = await md({ do: 'list' }); assert.deepStrictEqual(l.items.map(x => x.title), ['MD one', 'Word', 'MD two']);
    const { C } = require('../lib/pdf'), S0 = state;
    await md({ do: 'item', k: l.items[0].k }); await md({ do: 'step', d: 1 }); let s = await S0(); assert.strictEqual(s.slide, 1); const plain = s.song.body;
    await md({ do: 'cue', tok: 'Bridge' }); s = await S0(); assert.strictEqual(s.cued.name, 'Bridge'); assert.strictEqual(s.slide, 1);
    await md({ do: 'cue', tok: 'Chorus' }); s = await S0(); assert.strictEqual(s.cued.name, 'Chorus'); await md({ do: 'cue', tok: 'Chorus' }); s = await S0(); assert.strictEqual(s.cued, null); assert.strictEqual(s.song.body, plain);
    await md({ do: 'cue', tok: 'Bridge' }); await md({ do: 'step', d: 1 }); s = await S0(); assert.strictEqual(s.cued, null); assert.ok(C.live(s.song.body)[s.slide].name === 'Bridge');
    await md({ do: 'cue', tok: 'Chorus', now: true }); s = await S0(); assert.strictEqual(C.live(s.song.body)[s.slide].name, 'Chorus');
    await md({ do: 'chords', key: 'G', list: ['Em'] }); await md({ do: 'chords', key: 'G', list: ['C/E', '<b>'] }); s = await S0(); assert.deepStrictEqual([s.call.list, s.call.was], [['C/E'], 'Em']);
    await md({ do: 'chords', key: 'G', row: true, list: ['G', 'D', 'Em', 'C'] }); s = await S0(); assert.strictEqual(s.call.list.length, 4); await md({ do: 'item', k: l.items[2].k }); s = await S0(); assert.strictEqual(s.call, null); assert.strictEqual(s.song.title, 'MD two');
    // chords changed in the song's own chart: by section, one place only, as written again; gone with the song. Large chords end with the section
    await md({ do: 'item', k: l.items[0].k }); await md({ do: 'step', d: 1 }); await md({ do: 'swap', from: 'G', to: 'Em' }); s = await S0(); assert.deepStrictEqual(s.swaps, [{ sec: 'Verse 1', from: 'G', to: 'Em' }]); assert.strictEqual(s.song.body, plain);
    const swapped = C.swap(C.live(s.song.body), s.swaps); assert.ok(C.html(swapped[1], 2, true).includes('class="ch nw">F#m<')); assert.ok(!C.html(swapped[2], 0, true).includes('nw')); assert.ok((await md({ do: 'swap', from: 'A', to: 'Em' })).error);
    await md({ do: 'swap', from: 'G', to: 'G' }); s = await S0(); assert.deepStrictEqual(s.swaps, []); await md({ do: 'chords', key: 'G', list: ['Em'] }); await md({ do: 'step', d: 1 }); s = await S0(); assert.strictEqual(s.call, null);
    { const sl = C.live('{c: V}\n[G]a [C]b [G]c'), h = C.swap(sl, [{ sec: 'V', from: 'G', to: 'Em' }, { sec: 'V', from: 'G', to: 'D', at: 2 }])[1].lines[0]; assert.strictEqual(h.replace(/\u0002/g, '*'), '[*Em]a [C]b [*D]c'); }
    await md({ do: 'swap', from: 'C', to: 'Am' }); await md({ do: 'item', k: l.items[2].k }); s = await S0(); assert.deepStrictEqual(s.swaps, []);
    // the Rehearsal card (v2.14): chords, tempo, order and a note stay with the service, not with the song; back when it goes live again, transposed with it, and gone when taken out
    await md({ do: 'item', k: l.items[0].k }); await md({ do: 'step', d: 1 }); s = await S0(); const own = s.song.id, lib = JSON.stringify(await api('/api/songs/' + own)); await md({ do: 'swap', from: 'G', to: 'Em' }); s = await S0(); assert.strictEqual(s.kept, false);
    { const pl = await md({ do: 'plan' }); assert.ok(pl.sv && pl.order === null && pl.band === ''); assert.ok((await md({ do: 'keep', id: -1, band: 'x' })).error);
      await md({ do: 'keep', id: own, swaps: [...s.swaps, { sec: 'Verse 1', from: 'C', to: 'F' }], bpm: 77, order: ['Chorus', 'Gone', 'Verse 1'], band: '  Keys\nonly ' }); s = await S0(); assert.strictEqual(s.kept, true); assert.strictEqual(s.band, 'Keys only'); assert.deepStrictEqual(s.song.order, ['Chorus', 'Verse 1']);
      await md({ do: 'item', k: l.items[2].k }); s = await S0(); assert.deepStrictEqual([s.swaps, s.band], [[], '']); await md({ do: 'item', k: l.items[0].k }); s = await S0(); assert.deepStrictEqual(s.swaps, [{ sec: 'Verse 1', from: 'G', to: 'Em' }]); assert.strictEqual(s.metro.bpm, 77); assert.deepStrictEqual(s.song.order, ['Chorus', 'Verse 1']); assert.strictEqual(JSON.stringify(await api('/api/songs/' + own)), lib);
      await api('/api/go', { songId: l.items[2].id }); await api('/api/go', { songId: own }); s = await S0(); assert.strictEqual(s.swaps.length, 1);   // from the library too, while it is in the open service
      const pr = await api('/api/setlist?k=' + l.items[0].k); assert.deepStrictEqual([pr.swaps.length, pr.band], [1, 'Keys only']); assert.deepStrictEqual(C.moved([{ sec: 'V', from: 'G', to: 'Eb', at: 1 }], 'G', 'A'), [{ sec: 'V', from: 'A', to: 'F', at: 1 }]);
      await md({ do: 'keep', id: own, swaps: [], bpm: 0, order: C.parts(plain).map(p => p.tok), band: '' }); const it = (await api('/api/services')).open.items.find(x => x.k === l.items[0].k); assert.ok(!('swaps' in it) && !('bpm' in it) && !('order' in it) && !('band' in it)); s = await S0(); assert.deepStrictEqual([s.swaps, s.kept], [[], true]);
      await api('/api/services/open', { uid: '' }); await api('/api/go', { songId: own }); assert.ok((await md({ do: 'plan' })).error && (await md({ do: 'keep', band: 'x' })).error); }
    // the metronome: the MD's devices only
    { const WS = require('ws'), w = new WS(B.replace('http', 'ws'), { headers: { host: 'phone.test' } }); await new Promise(r => w.on('open', r)); w.send(JSON.stringify({ type: 'metro', on: false })); await new Promise(r => setTimeout(r, 120)); w.close(); s = await S0(); assert.strictEqual(s.metro.armed, true); await md({ do: 'metro', on: false }); s = await S0(); assert.strictEqual(s.metro.armed, false); await md({ do: 'metro', on: true }); }
    await md({ do: 'say', n: 0 }); s = await S0(); assert.strictEqual(s.msg.text, 'Lower');
    await md({ do: 'chords', key: 'D', list: ['Bm'] }); await api('/api/remote/setup', { md: false, on: false }); s = await S0(); assert.ok(!s.call && !s.md); assert.ok((await md({ do: 'step', d: 1 })).denied);
  });
  await t('MIDI: chords are named from the notes held down, in the spelling of the key', async () => {
    const { chordOf } = require('../server/midi'); for (const [notes, key, want] of [[[48, 64, 67], 'G', 'C'], [[52, 60, 67], 'G', 'C/E'], [[45, 60, 64, 67], 'C', 'Am7'], [[48, 67, 71, 74], 'G', 'G/C'], [[54, 57, 62], 'D', 'D/F#'], [[46, 50, 53], 'F', 'Bb'], [[44, 47, 51], 'E', 'G#m'], [[48, 60, 65, 67], 'C', 'Csus4'], [[48, 52, 57, 67], 'C', 'C'], [[60, 64], 'C', '']]) assert.strictEqual(chordOf(notes, key), want, notes.join());
  });
  await t('quick phrases are edited on the computer and offered on the phone remote', async () => {
    const { pin } = await api('/api/remote/setup', { on: true }), phone = async () => api('/api/remote', { do: 'msginfo', pin: await pass(undefined, pin) });
    assert.ok((await phone()).quick.includes('Last time'));
    assert.deepStrictEqual((await api('/api/msg/quick', { list: [' Softer ', '', 'Softer', 'Key  change'] })).quick, ['Softer', 'Key change']);
    assert.deepStrictEqual((await phone()).quick, ['Softer', 'Key change']); assert.deepStrictEqual((await api('/api/msg')).quick, ['Softer', 'Key change']);
    assert.strictEqual((await fetch(B + '/api/msg/quick', { method: 'POST', body: '{}' })).status, 400); assert.strictEqual((await phone()).quick.length, 2);
  });
  await t('only slides that exist can go live, and a cut-off upload leaves no file', async () => {
    const songId = (await api('/api/songs', { title: 'S', body: '{c: Verse 1}\na\nb\nc\n\nd' })).id; await api('/api/go', { songId, lps: 2 });
    assert.strictEqual((await api('/api/go', { slide: 99 })).slide, 3); assert.strictEqual((await api('/api/go', { slide: -4 })).slide, 0); assert.ok((await api('/api/go', { slide: 'x' })).error); assert.strictEqual((await api('/api/live')).slide, 0);
    const dir = path.join(home, 'lamp-media'), before = fs.readdirSync(dir).length;
    await new Promise(ok => { const q = http.request({ port, path: '/api/media?name=cut.mp4', method: 'POST', headers: { 'Content-Length': 5000 } }); q.on('error', () => {}); q.write(Buffer.alloc(1000)); setTimeout(() => { q.destroy(); setTimeout(ok, 200); }, 150); });
    assert.strictEqual(fs.readdirSync(dir).length, before); await alive();
  });
  await t('a new song does not take over the settings of a deleted one', async () => {
    const a = (await api('/api/songs', { title: 'Old' })).id; await api('/api/settings', { songId: a, songBg: 'none' }); await api('/api/settings', { style: { scope: String(a), value: { size: 200, on: true } } });
    await api('/api/songs/' + a, undefined, 'DELETE'); const b = (await api('/api/songs', { title: 'New' })).id, s = await api('/api/settings');
    assert.notStrictEqual(a, b); assert.ok(!(a in s.songBg) && !(a in s.styles.songs) && !(b in s.songBg));
  });
  await t('a new picture does not take the place of a deleted background', async () => {
    const m = await upload('sunset.png', 'bg'), s = (await api('/api/songs', { title: 'S', body: 'a' })).id; await api('/api/settings', { songId: s, songBg: m });
    const p = (await api('/api/pres', { title: 'R', slides: [{ text: 'a', bg: m }] })).id;
    await api('/api/media/delete', { ids: [m] }); assert.notStrictEqual(await upload('holiday.png', 'media'), m);
    await api('/api/go', { songId: s }); assert.strictEqual((await state()).bg, null); await api('/api/go', { presId: p }); assert.strictEqual((await state()).bg, null);
  });
  await t('ids still mentioned in an older library are not used again, also after a sync', async () => {
    const f = path.join(home, 'old.db'); let d = openDb(f); d.setSet('songBg', { 40: 70 }); d.setSet('lastIds', {}); d.presSave({ title: 'P', slides: [{ img: 90 }] });
    d = openDb(f); assert.strictEqual(d.save({ title: 'a' }), 41); assert.strictEqual(d.mediaAdd('a', 'image', 'a.png'), 91);
    d.importLib({ songs: [], media: [], pres: [], settings: [] }); assert.strictEqual(d.save({ title: 'b' }), 42); assert.strictEqual(d.mediaAdd('b', 'image', 'b.png'), 92);
    assert.ok(!d.exportLib('core').settings.some(x => x.k === 'lastIds'));
  });
  // a PowerPoint with something in it that LAMP cannot draw: a part named only by its slide
  const { unzip } = require('../lib/pptx'), { make, zip } = require('../lib/deckmake'), blank = fs.readFileSync(path.join(__dirname, '../public/blank-deck.dat'));
  const smart = words => { const z = unzip(make({ slides: words.map(w => ({ els: [{ t: 'box', x: 5, y: 5, w: 90, h: 20, paras: [{ runs: [{ t: w, sz: 40, c: '#ffffff' }] }] }], bgc: '#102030' })) }, () => null, blank)), f = Object.fromEntries(Object.entries(z).map(([k, d]) => [k, d()]));
    f['ppt/diagrams/data1.xml'] = Buffer.from('<smart>art</smart>'); const r = 'ppt/slides/_rels/slide2.xml.rels'; f[r] = Buffer.from(String(f[r]).replace('</Relationships>', '<Relationship Id="rId90" Type="http://x/diagramData" Target="../diagrams/data1.xml"/></Relationships>')); return zip(f); };
  const post = async (u, buf) => (await fetch(B + u, { method: 'POST', body: buf })).json(), deck = async id => Buffer.from(await (await fetch(B + '/api/deck?pres=' + id)).arrayBuffer());
  const inside = b => { const z = unzip(b), rel = String(z['ppt/_rels/presentation.xml.rels']()); return [...String(z['ppt/presentation.xml']()).matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => { const p = 'ppt/' + /slides\/[^"]+/.exec(new RegExp(`<Relationship\\b[^>]*Id="${m[1]}"[^>]*>`).exec(rel)[0])[0], x = String(z[p]()), l = String(z[p.replace('slides/', 'slides/_rels/') + '.rels']()); return [...x.matchAll(/<a:t>([^<]*)/g)].map(y => y[1]).join() + (/diagrams\/(\w+)/.test(l) && z['ppt/diagrams/' + /diagrams\/(\w+)/.exec(l)[1] + '.xml'] ? '+art' : '') + (/<p:push/.test(x) ? '+push' : ''); }); };
  const slides = async id => (await api('/api/pres/' + id)).slides;
  await t('moving, copying, adding and deleting slides outside the editor keeps the PowerPoint and what LAMP cannot draw', async () => {
    const got = await post('/api/pptx?name=Talk.pptx', smart(['One', 'Two', 'Three'])), [a, b, c] = got.slides;
    const id = (await api('/api/pres', { title: 'Talk', slides: [b, a, c], deck: got.deck })).id; assert.deepStrictEqual(inside(await deck(id)), ['Two+art', 'One', 'Three']);   // moved while it was looked over, before the first save
    let p = await api('/api/pres/' + id), s = p.slides; await api('/api/pres', { ...p, slides: [s[2], s[0], JSON.parse(JSON.stringify(s[0])), { text: 'New', img: null, bg: null }] });
    assert.deepStrictEqual(inside(await deck(id)), ['Three', 'Two+art', 'Two+art', 'New']); p = await api('/api/pres/' + id); const file = p.deck;
    p.slides[1].tr = 'push'; p.slides[3].text = 'Newer'; await api('/api/pres', p); assert.deepStrictEqual(inside(await deck(id)), ['Three', 'Two+art+push', 'Two+art', 'Newer']);
    p = await api('/api/pres/' + id); assert.notStrictEqual(p.deck, file); await api('/api/pres', { ...p, bg: null, slides: p.slides.map(x => ({ ...x, rv: true })) }); assert.strictEqual((await api('/api/pres/' + id)).deck, p.deck);   // LAMP's own settings leave the file alone
    assert.ok(require('../lib/pptx').parse(await deck(id), () => 1).slides.length === 4);
  });
  await t('a slide the editor did not touch stays as it was, and one that was keeps its LAMP settings', async () => {
    const m = await upload('pic.png', 'media'), id = (await api('/api/pres', { title: 'Own', slides: [{ text: 'A', bg: m }, { text: 'B', bg: m, rv: true, tr: 'zoom' }, { text: 'C' }] })).id, before = await slides(id), f = await deck(id);
    assert.ok((await post('/api/deck/base?id=' + id, f)).ok); const z = unzip(f), files = Object.fromEntries(Object.entries(z).map(([k, d]) => [k, d()])); files['ppt/slides/slide2.xml'] = Buffer.from(String(files['ppt/slides/slide2.xml']).replace('>B<', '>Better<'));
    await post(`/api/deck?id=${id}&name=Own&from=0,1,2`, zip(files)); const now = await slides(id), bare = x => ({ ...x, pn: 0 });
    assert.deepStrictEqual([now[0], now[2]].map(bare), [before[0], before[2]].map(bare)); assert.ok(now[1].els && now[1].text === 'Better' && now[1].clear && now[1].bg === m && now[1].rv && now[1].tr === 'zoom', JSON.stringify(now[1]));
    await api('/api/go', { presId: id, slide: 1 }); assert.strictEqual(((await state()).bg || {}).id, m);
  });
  await t('the slide on the screens stays there when slides are added before it', async () => {
    const id = (await api('/api/pres', { title: 'L', slides: ['a', 'b', 'c'].map(text => ({ text })) })).id; await api('/api/go', { presId: id, slide: 1 }); const p = await api('/api/pres/' + id);
    await api('/api/pres', { ...p, slides: [{ text: 'new' }, ...p.slides] }); assert.strictEqual((await state()).slide, 2);
  });
  await t('an unfinished edit is kept, opened again, and gone after saving', async () => {
    const id = (await api('/api/pres', { title: 'D', slides: [{ text: 'x' }] })).id, f = await deck(id); await post('/api/deck/base?id=' + id, f); await post(`/api/deck/draft?id=${id}&name=D2&from=0`, f);
    const d = await api('/api/deck/draft?id=' + id); assert.ok(Date.now() - d.at < 5000 && d.title === 'D2' && d.from[0] === 0); assert.ok((await api('/api/pres')).find(p => p.id === id).draft);
    const back = Buffer.from(await (await fetch(B + '/api/deck/draft?file=1&id=' + id)).arrayBuffer()); assert.ok(back.equals(f)); await post(`/api/deck?id=${id}&name=D2&from=0`, back); assert.deepStrictEqual(await api('/api/deck/draft?id=' + id), {}); assert.ok(!(await slides(id))[0].els);
    await post('/api/deck/draft?id=0&name=N&from=', f); await api('/api/deck/draft/drop', { id: 0 }); assert.deepStrictEqual(await api('/api/deck/draft?id=0'), {}); assert.ok((await post('/api/deck/draft?id=99999&name=N&from=', f)).error);
  });
  await t('saving a song or presentation that was deleted meanwhile keeps the work', async () => {
    const p = (await api('/api/pres', { title: 'P', slides: [{ text: 'a' }] })).id, s = (await api('/api/songs', { title: 'S', body: 'a' })).id;
    await api('/api/pres/delete', { ids: [p] }); await api('/api/songs/' + s, undefined, 'DELETE');
    assert.strictEqual((await api('/api/pres', { id: p, title: 'P', slides: [{ text: 'kept' }] })).id, p); assert.strictEqual((await api('/api/pres/' + p)).slides[0].text, 'kept');
    assert.strictEqual((await api('/api/songs', { id: s, title: 'S', body: 'kept' })).id, s); assert.strictEqual((await api('/api/songs/' + s)).body, 'kept');
    assert.ok((await api('/api/songs?q=kept')).some(x => x.id === s));   // and it can be found
  });
  await t('a deleted live song leaves the screens; a missing item leaves the live one alone', async () => {
    const a = (await api('/api/songs', { title: 'A', body: 'a' })).id, b = (await api('/api/songs', { title: 'B', body: 'b' })).id;
    await api('/api/go', { songId: a }); await api('/api/songs/' + b, undefined, 'DELETE'); assert.strictEqual((await live()).id, a);
    for (const m of [{ songId: b }, { presId: 9999 }, { mediaId: 9999 }]) { await api('/api/go', m); assert.strictEqual((await live()).id, a); }
    await api('/api/songs/' + a, undefined, 'DELETE'); assert.strictEqual(await live(), null);
  });
  await t('general settings are kept, checked and sent to the screens and phones', async () => {
    const r = await api('/api/general', { lang: 'vi', clock: '24', click: { s1: 'bell' } }); assert.deepStrictEqual([r.lang, r.clock, r.click.s1, r.click.s2], ['vi', '24', 'bell', 'beep']);
    assert.strictEqual((await state()).gen.lang, 'vi'); assert.strictEqual((await api('/api/general', { lang: '../x', clock: 'x' })).lang, ''); assert.strictEqual((await fetch(B + '/lang/vi.json')).status, 200);
    await api('/api/general', { click: null });
  });
  await t('the empty first slide has the background, and editing the live song keeps the slide', async () => {
    const bg = await upload('bg.png', 'bg'), body = '{c: Verse 1}\na\n\n{c: Chorus}\nb', id = (await api('/api/songs', { title: 'E', body })).id; await api('/api/settings', { bg });
    await api('/api/go', { songId: id }); let s = await state(); assert.deepStrictEqual([s.slide, s.bg && s.bg.id], [0, bg]);
    await api('/api/go', { slide: 2 }); s = await state(); assert.ok(s.bg && s.bg.id === bg, 'background'); const save = b => api('/api/songs', { id, title: 'E', body: b });
    await save('{c: Intro}\n[G]\n\n' + body); assert.strictEqual((await state()).slide, 1); await save(body); assert.strictEqual((await state()).slide, 2); await save('{c: Verse 1}\na'); assert.strictEqual((await state()).slide, 1);
    await api('/api/settings', { bg: null });
  });
  await t('a new song starts the metronome on beat one, a moment after it goes live', async () => {
    const a = (await api('/api/songs', { title: 'M1', body: 'a', tempo: '60', timesig: '4/4' })).id, b = (await api('/api/songs', { title: 'M2', body: 'b', tempo: '120', timesig: '3/4' })).id;
    await api('/api/go', { songId: a }); await new Promise(r => setTimeout(r, 400)); const at = Date.now(); await api('/api/go', { songId: b }); const m = (await state()).metro;
    assert.deepStrictEqual([m.bpm, m.beats], [120, 3]); assert.ok(m.t0 - at >= 200 && m.t0 - at < 600, String(m.t0 - at));
  });
  await t('a presentation goes to each page once; after that only its number, until it changes (v3.6)', async () => {
    const WS = require('ws'), join = async (q, once) => { const w = new WS(B.replace('http', 'ws') + '/' + q); w.got = []; w.on('message', d => { const m = JSON.parse(d); if (m.type === 'state') w.got.push(m); }); await new Promise(r => w.on('open', r)); if (once) w.send('{"type":"once"}'); await wait(60); return w; };
    const pid = (await api('/api/pres', { name: 'Big', title: 'Big', slides: Array.from({ length: 30 }, (_, i) => ({ text: 'Slide ' + i })) })).id; const a = await join('', true), b = await join(''), c = await join('?remote'), last = w => w.got[w.got.length - 1], full = w => (w.got.filter(m => m.pres && m.pres.slides).pop() || { pres: { slides: [] } }).pres.slides;
    await api('/api/go', { presId: pid }); await wait(60); assert.strictEqual(full(a).length, 30); await api('/api/go', { slide: 4 }); await wait(60);
    assert.deepStrictEqual([last(a).pres, last(a).slide, last(a).presV === last(b).presV], [{ same: 1 }, 4, true]); assert.strictEqual(last(b).pres.slides.length, 30, 'a page that did not ask still gets everything'); assert.deepStrictEqual(Object.keys(last(c)), ['type', 'build']);
    const C = require('../lib/pdf').C, m1 = JSON.parse(JSON.stringify(last(b))), m2 = JSON.parse(JSON.stringify(last(a))); assert.ok(!C.deck({ presV: 999, pres: { same: 1 } })); assert.ok(C.deck(m1) && C.deck(m2)); assert.strictEqual(m2.pres.slides[4].text, 'Slide 4'); assert.ok(C.deck({ song: {} }));
    const d = await join('', true); assert.strictEqual(full(d).length, 30, 'a page that joins late'); await api('/api/go', { slide: 5 }); await wait(60); assert.ok(last(d).pres.same); await api('/api/go', { timer: { k: 'x', title: 'Soon', mins: 1 } }); await wait(60); assert.strictEqual(full(a).length, 1, 'something else is live');
    for (const w of [a, b, c, d]) w.close(); await api('/api/go', { presId: null });
  });
  await t('Google sign-in shows whose account it is, and Disconnect forgets it', async () => {
    api('/api/drive/sync', {}); let u; for (let i = 0; i < 40 && !u; i++) { await wait(100); u = (await api('/api/drive')).user; }
    assert.deepStrictEqual(u, { name: 'Test Person', email: 'person@example.com', photo: '' });
    await api('/api/drive/disconnect', {}); assert.strictEqual((await api('/api/drive')).user, null); assert.ok(!/person@/.test(fs.readFileSync(path.join(home, 'lamp-drive.json'), 'utf8')));
  });
  console.log(n + ' server checks passed' + (process.exitCode ? ' (with failures)' : ''));
  try { fs.rmSync(home, { recursive: true, force: true }); } catch {}   // Windows keeps the open library locked
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
