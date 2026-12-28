// Part of `npm test`: the real server and library, on an empty library in a temporary folder. A crash of the server fails the run.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), net = require('net');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-test-')), file = path.join(home, 'lamp.db');
process.env.HOME = process.env.USERPROFILE = home;   // nothing touches the real library, backups or settings
const WebSocket = require('ws'), openDb = require('../db');
const wait = ms => new Promise(r => setTimeout(r, ms));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
setTimeout(() => { console.error('FAIL  the server checks took too long'); process.exit(1); }, 60000).unref();
let n = 0;
(async () => {
  const port = await require('../server').start(file, 8600), B = 'http://127.0.0.1:' + port;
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
  await t('quick phrases are edited on the computer and offered on the phone remote', async () => {
    const { pin } = await api('/api/remote/setup', { on: true }), phone = () => api('/api/remote', { do: 'msginfo', pin });
    assert.ok((await phone()).quick.includes('Last time'));
    assert.deepStrictEqual((await api('/api/msg/quick', { list: [' Softer ', '', 'Softer', 'Key  change'] })).quick, ['Softer', 'Key change']);
    assert.deepStrictEqual((await phone()).quick, ['Softer', 'Key change']); assert.deepStrictEqual((await api('/api/msg')).quick, ['Softer', 'Key change']);
    assert.strictEqual((await fetch(B + '/api/msg/quick', { method: 'POST', body: '{}' })).status, 400); assert.strictEqual((await phone()).quick.length, 2);
  });
  await t('only slides that exist can go live, and a cut-off upload leaves no file', async () => {
    const songId = (await api('/api/songs', { title: 'S', body: '{c: Verse 1}\na\nb\nc\n\nd' })).id; await api('/api/go', { songId, lps: 2 });
    assert.strictEqual((await api('/api/go', { slide: 99 })).slide, 2); assert.strictEqual((await api('/api/go', { slide: -4 })).slide, 0); assert.strictEqual((await api('/api/go', { slide: 'x' })).slide, 0);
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
  console.log(n + ' server checks passed' + (process.exitCode ? ' (with failures)' : ''));
  try { fs.rmSync(home, { recursive: true, force: true }); } catch {}   // Windows keeps the open library locked
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
