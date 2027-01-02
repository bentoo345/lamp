// Part of `npm test`: attacks on the real server, on an empty library in a temporary folder. Each check is something that must not work (v3.0.0).
// "A phone" is a request that does not name this computer as its address, which is how LAMP tells the two apart.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), zlib = require('zlib');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-sec-')), file = path.join(home, 'lamp.db'), ROOT = path.join(__dirname, '..');
process.env.HOME = process.env.USERPROFILE = home;
const WebSocket = require('ws'), openDb = require('../lib/db'), wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.error('FAIL  the security checks took too long'); process.exit(1); }, 60000).unref();
process.on('unhandledRejection', e => { console.error('FAIL  LAMP would have stopped: ' + (e && e.message)); process.exitCode = 1; });
let n = 0;
(async () => {
  { const db = openDb(file); db.setSet('gemini', { key: 'old-gemini-key' }); db.close && db.close(); }
  // stands in for a part of LAMP that is still to come, such as Lights (server/parts.js)
  const lights = path.join(home, 'lights.js'); fs.writeFileSync(lights, 'module.exports = ({ state, tell }) => { let s = { level: 0, starts: 0, ...state }; s.starts++; tell(s); return { do(m) { if (m.crash) process.exit(1); if ("level" in m) tell(s = { ...s, level: m.level }); } }; };');
  const parts = [{ id: 'slides', name: 'Presentation', page: 'operator.html', ready: true }, { id: 'lights', name: 'Lights', page: 'lights.html', ready: true, run: lights }, { id: 'sound', name: 'Mixer', page: 'mixer.html' }];
  const port = await require('../server').start(file, 8700, { parts }), HOST = '127.0.0.1:' + port, PHONE = '192.168.9.9:' + port, pass = require('./pass')(() => 'http://127.0.0.1:' + port);
  // one request, with whatever headers the check wants
  const ask = (p, { method = 'GET', body, host = HOST, ...headers } = {}) => new Promise((ok, no) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const q = http.request({ port, host: '127.0.0.1', path: p, method, agent: false, headers: { host, ...(data ? { 'content-length': data.length } : {}), ...headers } }, r => { const c = []; r.on('data', d => c.push(d)); r.on('error', () => {}); r.on('end', () => { const t = Buffer.concat(c); let j; try { j = JSON.parse(t); } catch {} ok({ status: r.statusCode, h: r.headers, t: t.toString(), j }); }); });
    q.on('error', e => ok({ status: 0, h: {}, t: e.code, j: null })); if (data) q.write(data); q.end();
  });
  const post = (p, body, o) => ask(p, { method: 'POST', body, ...o }), alive = async () => assert.strictEqual((await ask('/api/info')).status, 200, 'LAMP has stopped');
  const socket = (o = {}) => new Promise((ok, no) => { const w = new WebSocket('ws://127.0.0.1:' + port + (o.path || ''), { headers: { host: o.host || PHONE, ...(o.origin ? { origin: o.origin } : {}) } }); w.on('open', () => ok(w)); w.on('error', no); });
  const t = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + String(e.message).slice(0, 400)); process.exitCode = 1; } };

  await t('phones reach only what is meant for phones', async () => {
    for (const p of ['/api/songs', '/api/songs/1', '/api/services', '/api/remote/setup', '/api/gemini', '/api/settings', '/api/drive', '/api/canva/status', '/api/net', '/api/info']) assert.strictEqual((await ask(p, { host: PHONE })).status, 403, p);
    for (const p of ['/api/songs', '/api/shell', '/api/go', '/api/remote/setup', '/api/songs/delete']) assert.strictEqual((await post(p, {}, { host: PHONE })).status, 403, p);
    assert.strictEqual((await ask('/api/songs', { host: 'evil.example:' + port })).status, 403);   // a website that points its own name at this computer
  });
  await t('another computer gets in only with its PIN, does only what it is allowed, and can be sent out at once (v3.3.0)', async () => {
    const join = (b, o) => post('/api/join', b, { host: PHONE, ...o }), desks = async b => (b ? await post('/api/desks', b) : await ask('/api/desks')).j; assert.ok(/switched off/.test((await join({ pin: '123456' })).j.error), 'off until switched on');
    const { pin } = await desks({ on: true, parts: ['slides'] }); assert.ok(/^\d{6}$/.test(pin)); assert.ok((await join({ pin: pin === '111111' ? '222222' : '111111' })).j.error); for (const x of [{ pin: { a: 1 } }, { pin: null }, {}, { pin: ['1'] }]) assert.ok((await join(x)).status === 400 || (await join(x)).j.error);
    assert.strictEqual((await join({ pin }, { origin: 'https://evil.example' })).status, 403);
    const r = await join({ pin, name: '<b>Desk</b>' }), set = String(r.h['set-cookie']); assert.ok(r.j.ok && /HttpOnly/.test(set) && /SameSite=Strict/.test(set)); const cookie = set.split(';')[0], as = { host: PHONE, cookie }, token = cookie.split('=')[1];
    const saved = JSON.stringify(fs.readdirSync(home).filter(f => /\.(db|json|db-wal)$/.test(f)).map(f => fs.readFileSync(path.join(home, f), 'latin1'))); assert.ok(!saved.includes(token), 'the pass itself is not kept'); assert.ok(!JSON.stringify(await desks()).includes(token));
    const songId = (await post('/api/songs', { title: 'Desk song', body: 'x' })).j.id; for (const p of ['/api/songs', '/api/songs/' + songId, '/api/services', '/api/settings', '/api/media', '/api/pres', '/api/info', '/api/parts', '/operator.html']) assert.strictEqual((await ask(p, as)).status, 200, p);
    assert.strictEqual((await post('/api/go', { songId }, as)).status, 200); assert.strictEqual((await post('/api/songs', { title: 'Added', body: 'y' }, as)).status, 200);
    // every route there is: what is not on the short list is refused
    const YES = /^(GET |POST |)\/api\/(go|msg|songs|services|services\/(open|add|new|items|check)|settings|general|facets|media|fonts|pres|deck\/frames|live|history|songs\/(like|index|words|named|\*)|pres\/(\*|:id)|songs\/:id|bible\/\*)$/;
    for (const k of require('../server/api').routes()) { const [m, p] = k.includes(' ') ? k.split(' ') : ['POST', k]; if (YES.test(k) && m !== 'DELETE') continue; if (['GET /api/qr', 'GET /api/folders'].includes(k)) continue; const s = (await ask(p.replace(':id', '1').replace('*', 'x'), { method: m, body: m === 'GET' ? undefined : {}, ...as })).status; assert.strictEqual(s, 403, k + ' gave ' + s); }
    for (const [m, p] of [['POST', '/api/general'], ['POST', '/api/history'], ['POST', '/api/media'], ['POST', '/api/pres'], ['POST', '/api/bible/import'], ['POST', '/api/bible/delete'], ['DELETE', '/api/songs/' + songId], ['POST', '/api/desks'], ['POST', '/api/msg/quick']]) assert.strictEqual((await ask(p, { method: m, body: {}, ...as })).status, 403, m + ' ' + p);
    assert.strictEqual((await post('/api/go', { songId }, { ...as, origin: 'https://evil.example' })).status, 403); assert.strictEqual((await ask('/api/songs', { host: PHONE, cookie: 'lamp_desk=' + '0'.repeat(64) })).status, 403); assert.strictEqual((await ask('/operator.html', { host: PHONE })).status, 302);
    const line = c => new Promise((ok, no) => { const w = new WebSocket('ws://127.0.0.1:' + port + '/?desk', { headers: { host: PHONE, ...(c ? { cookie: c } : {}) } }); w.got = []; w.on('message', d => w.got.push(JSON.parse(d))); w.on('close', () => { w.shut = true; }); w.on('open', () => ok(w)); w.on('error', no); });
    const w = await line(cookie), bad = await line(); await post('/api/go', { blank: false }); w.send(JSON.stringify({ type: 'go', blank: true })); await wait(150); assert.strictEqual((await ask('/api/live')).j.blank, true, 'its open line shows and hides'); bad.send(JSON.stringify({ type: 'go', blank: false })); w.send(JSON.stringify({ type: 'go', slide: { a: 1 } })); await wait(150); assert.strictEqual((await ask('/api/live')).j.blank, true, 'without the pass it does not');
    // a part in a process of its own: only those let into it; it comes back after a crash with what it knew, and the slides go on
    assert.ok(!w.got.some(m => m.type === 'part'), 'not let into Lights yet'); w.send(JSON.stringify({ type: 'part', part: 'lights', do: { level: 9 } })); const seat = (await desks()).seats[0]; assert.strictEqual(seat.name, '<b>Desk</b>'); assert.ok(seat.here); await desks({ seat: seat.id, parts: ['slides', 'lights'] }); await wait(150); assert.ok(w.shut, 'connects again when its parts change');
    const v = await line(cookie), last = () => v.got.filter(m => m.type === 'part').pop(); await wait(100); assert.strictEqual(last().state.level, 0); v.send(JSON.stringify({ type: 'part', part: 'lights', do: { level: 7 } })); await wait(150); assert.strictEqual(last().state.level, 7);
    for (const x of [null, 5, 'x', [], { __proto__: 1 }]) v.send(JSON.stringify({ type: 'part', part: 'lights', do: x })); v.send(JSON.stringify({ type: 'part', part: 'nothing', do: {} })); v.send(JSON.stringify({ type: 'part', part: 'lights', do: { crash: 1 } })); await wait(150); assert.strictEqual(last().up, false); for (let i = 0; i < 40 && !last().up; i++) await wait(50); assert.ok(last().up && last().state.level === 7 && last().state.starts === 2, JSON.stringify(last())); await alive();
    await desks({ remove: seat.id }); await wait(150); assert.ok(v.shut); assert.strictEqual((await ask('/api/songs', as)).status, 403, 'removed'); const again = String((await join({ pin })).h['set-cookie']).split(';')[0]; assert.strictEqual((await ask('/api/songs', { host: PHONE, cookie: again })).status, 200); await desks({ newPin: true }); assert.strictEqual((await ask('/api/songs', { host: PHONE, cookie: again })).status, 403, 'a new PIN'); bad.terminate();
    let locked; for (let i = 0; i < 11; i++) locked = (await join({ pin: '000000' })).j.error; assert.ok(/Too many/.test(locked)); await desks({ on: false }); await post('/api/go', { blank: false });
  });
  await t('each phone has a pass of its own: the PIN only signs in, a pass opens one role, signing out works at once on an open line, and no pass is ever shown or kept in clear', async () => {
    const c = (await post('/api/remote/setup', { on: true, md: true, lead: true })).j, rm = b => post('/api/remote', b, { host: PHONE }).then(r => r.j), sign = (as, pin, dev) => rm({ as, pin, sign: true, dev, do: 'here' }).then(r => r.pass), list = async () => (await ask('/api/remote/setup')).j.passes;
    assert.ok((await rm({ pin: c.pin, do: 'state' })).denied, 'the PIN alone does nothing'); assert.ok((await rm({ pin: c.pin, do: 'go', blank: true })).denied); assert.strictEqual((await ask('/api/live')).j.blank, false); const a = await sign('md', c.mdPin, 'iPhone'), b = await sign('md', c.mdPin, '<img src=x>'), r = await sign(undefined, c.pin, 'iPad'); assert.ok([a, b, r].every(x => /^[0-9a-f]{64}$/.test(x)) && a !== b);
    for (const [as, p] of [['lead', a], [undefined, a], ['md', r], ['lead', r]]) assert.ok((await rm({ as, pin: p, do: 'here' })).denied, 'a pass opens its own role only'); { const w = await socket({ path: '/?light' }); let d; w.on('message', x => { d = JSON.parse(x); }); w.send(JSON.stringify({ type: 'light', pin: a })); await wait(120); assert.ok(d.denied); w.close(); }
    const w = await socket(), got = []; w.on('message', d => got.push(JSON.parse(d))); w.send(JSON.stringify({ type: 'md', pin: a })); await wait(150); let l = (await list()).filter(x => x.role === 'md' && ['iPhone', '<img src=x>'].includes(x.name)); assert.deepStrictEqual(l.map(x => [x.name, x.here]), [['iPhone', true], ['<img src=x>', false]]); assert.ok(!/"h"|[0-9a-f]{64}/.test(JSON.stringify(await list())));
    await post('/api/remote/setup', { out: l[0].id }); await wait(150); assert.ok(got.some(m => m.type === 'out'), 'told at once'); const no = await rm({ as: 'md', pin: a, do: 'here' }); assert.ok(no.denied && /signed out/.test(no.error)); assert.ok(!(await rm({ as: 'md', pin: b, do: 'here' })).denied, 'the other phone stays'); w.close();
    for (let i = 0; i < 11; i++) await rm({ as: 'md', pin: '000000', sign: true }); assert.ok(/Too many/.test((await rm({ as: 'md', pin: c.mdPin, sign: true })).error)); assert.ok(!(await rm({ as: 'md', pin: b, do: 'here' })).denied, 'somebody else’s guessing does not lock out who is signed in');
    { const z = await sign(undefined, c.pin, 'Leaving'); await rm({ pin: z, do: 'leave' }); assert.ok((await rm({ pin: z, do: 'here' })).denied, 'Sign out on the phone ends its pass too'); assert.ok(!(await rm({ pin: r, do: 'here' })).denied, 'and no other'); }
    await post('/api/remote/setup', { newMdPin: true }); assert.ok((await rm({ as: 'md', pin: b, do: 'here' })).denied, 'a new PIN signs everybody out'); assert.ok(!(await rm({ pin: r, do: 'here' })).denied, 'of that role only'); await post('/api/remote/setup', { on: false }); assert.ok((await rm({ pin: r, do: 'here' })).denied, 'switched off'); const files = fs.readdirSync(home, { recursive: true }).map(f => path.join(home, String(f))).filter(f => fs.statSync(f).isFile() && fs.statSync(f).size < 2e7).map(f => fs.readFileSync(f, 'latin1')).join(''); for (const x of [a, b, r]) assert.ok(!files.includes(x), 'a pass is not kept');
    for (const h of [PHONE]) assert.strictEqual((await post('/api/remote/setup', { out: l[1].id }, { host: h })).status, 403); await post('/api/remote/setup', { on: false, md: false, lead: false });
  });
  await t('only people with the code: nothing that is live goes to others, the code is not told, guessing is stopped, a PIN is enough, and a new code sends everybody out', async () => {
    const id = (await post('/api/songs', { title: 'Behind the door', body: 'x' })).j.id; await post('/api/go', { songId: id, blank: false }); const g = (p, cookie) => ask(p, { host: PHONE, ...(cookie ? { cookie } : {}) }), line = (path, cookie) => new Promise(ok => { const w = new WebSocket('ws://127.0.0.1:' + port + path, { headers: { host: PHONE, ...(cookie ? { cookie } : {}) } }); let first = ''; w.on('message', d => { first = first || String(d); ok({ w, first }); }); w.on('error', () => ok(null)); setTimeout(() => ok({ w, first }), 900).unref(); });
    const before = await line('/'); assert.ok(before.first.includes('Behind the door')); const { code } = (await post('/api/remote/setup', { only: true, on: true })).j; assert.ok(/^\d{8}$/.test(code)); await wait(150); assert.ok(before.w.readyState > 1, 'who is in without it goes out');
    assert.strictEqual(await line('/'), null); assert.strictEqual(await line('/?remote'), null); assert.strictEqual(await line('/?screen'), null); assert.strictEqual((await g('/api/setlist')).status, 403); assert.strictEqual((await g('/media/x.png')).status, 403); for (const p of ['/app.json', '/', '/stage.html', '/app', '/remote.html', '/app.webmanifest']) { const r = await g(p); assert.ok(!r.t.includes(code) && !JSON.stringify(r.h).includes(code) && !r.t.includes('Behind the door'), p); } assert.strictEqual((await g('/app.json')).j.in, false);
    const ok = await g('/app.json?k=' + code), cookie = String(ok.h['set-cookie']).split(';')[0]; assert.ok(/HttpOnly/.test(ok.h['set-cookie']) && ok.j.in !== false); const w = await line('/', cookie); assert.ok(w.first.includes('Behind the door')); assert.strictEqual((await g('/api/setlist', cookie)).status, 200); assert.ok((await g('/app.webmanifest', cookie)).j.start_url.endsWith(code)); assert.ok((await line('/?light')).w, 'the lights have a PIN of their own');
    const c = (await ask('/api/remote/setup')).j, s = await post('/api/remote', { pin: c.pin, sign: true, do: 'here' }, { host: PHONE }); assert.ok(String(s.h['set-cookie']).includes(code)); const bad = await post('/api/remote', { pin: c.pin === '111111' ? '222222' : '111111', sign: true }, { host: PHONE }); assert.ok(!bad.h['set-cookie']);
    await post('/api/remote/setup', { newCode: true }); await wait(150); assert.ok(w.w.readyState > 1); assert.strictEqual(await line('/', cookie), null); const next = (await ask('/api/remote/setup')).j.code; for (let i = 0; i < 11; i++) await g('/app.json?k=' + (next === '00000000' ? '11111111' : '00000000')); assert.strictEqual((await g('/app.json?k=' + next)).j.in, false, 'guessing is stopped'); await post('/api/remote/setup', { only: false, on: false }); assert.ok(await line('/'));
  });
  await t('the lighting remote and the music side are kept apart, both ways (v4.2)', async () => {
    for (const m of ['GET', 'POST']) assert.strictEqual((await ask('/api/lights/remote', { method: m, host: PHONE, ...(m === 'POST' ? { body: { on: true } } : {}) })).status, 403); const c = (await post('/api/remote/setup', { on: true, md: true, lead: true })).j, setup = async b => (await post('/api/lights/remote', b)).j;
    const line = async pin => { const w = await socket({ path: '/?light' }); w.got = []; w.on('message', d => w.got.push(JSON.parse(d))); w.on('close', () => { w.shut = true; }); if (pin !== undefined) w.send(JSON.stringify({ type: 'light', pin })); await wait(120); return w; }, level = () => new Promise((ok, no) => { const w = new WebSocket('ws://' + HOST); setTimeout(() => no(new Error('the lights say nothing')), 2000).unref(); w.on('error', no); w.on('message', d => { const m = JSON.parse(d); if (m.type === 'part') { w.close(); ok(m.state); } }); });
    const off = await line('123456'); assert.ok(off.got[0].denied && /switched off/.test(off.got[0].error)); off.close(); const { pin } = await setup({ on: true }); assert.ok(/^\d{6}$/.test(pin) && ![c.pin, c.mdPin, c.leadPin].includes(pin));
    for (const x of [c.pin, c.mdPin, c.leadPin]) { const w = await line(x); assert.ok(w.got.length === 1 && w.got[0].denied, 'a PIN of the music side opens nothing here'); w.close(); } for (const as of [undefined, 'md', 'lead']) assert.ok((await post('/api/remote', { as, pin, do: 'state' }, { host: PHONE })).j.error, 'and the other way round');
    for (const x of [{ a: 1 }, null, ['1'], 5]) { const w = await line(x); assert.ok(w.got[0].denied); w.close(); }
    const mute = await line(); mute.send(JSON.stringify({ type: 'light', do: { master: .1 } })); await wait(100); assert.ok(mute.shut, 'nothing without a PIN');
    const was = await level(), id = (await post('/api/songs', { title: 'Kept apart', body: 'x' })).j.id, w = await line(pin); assert.ok(w.got.length === 2 && /^[0-9a-f]{64}$/.test(w.got[0].pass) && w.got[1].s); await post('/api/go', { songId: id, blank: false });
    for (const m of [{ type: 'go', blank: true }, { type: 'md', pin: await pass('md', c.mdPin) }, { type: 'remote', pin: c.pin }, { type: 'team', text: 'x' }, { type: 'part', part: 'lights', do: { level: 9 } }, { type: 'light', do: { level: 9 } }, { type: 'light', do: { crash: 1 } }, { type: 'light', do: { power: true, out: { ip: '1.2.3.4' }, add: {}, remove: ['f1'], room: {}, strobe: true, __proto__: { crash: 1 } } }, { type: 'light', do: 'x' }, { type: 'light' }, 5, null]) w.send(JSON.stringify(m)); w.send('{'); await wait(200);
    assert.strictEqual((await ask('/api/live')).j.blank, false, 'the slides do not hear it'); assert.ok(!w.got.some(m => m.type !== 'light'), 'and it hears nothing of them'); assert.ok(!JSON.stringify(w.got).includes('"ip"')); const now = await level(); assert.deepStrictEqual([now.level, now.starts], [was.level, was.starts], 'only what is on the list'); assert.ok(!w.shut);
    w.send(JSON.stringify({ type: 'light', do: { level: { ids: ['f1'], v: .5 } } })); await wait(150); assert.deepStrictEqual((await level()).level, { ids: ['f1'], v: .5 }); assert.strictEqual((await ask('/api/lights/remote')).j.here, 1); const next = await setup({ newPin: true }); await wait(120); assert.ok(w.shut && next.pin !== pin, 'a new PIN sends everybody out');
    let locked; for (let i = 0; i < 11; i++) { const x = await line(next.pin === '000000' ? '111111' : '000000'); locked = x.got[0].error; x.close(); } assert.ok(/Too many/.test(locked)); await setup({ on: false }); const kept = fs.readdirSync(home).filter(f => /\.db(-wal)?$/.test(f)).map(f => fs.readFileSync(path.join(home, f), 'latin1')).join(''); assert.ok(!kept.includes(next.pin) || !kept.includes('lightremote'), 'the PIN is not in the library'); await post('/api/remote/setup', { on: false, md: false, lead: false });
  });
  await t('other websites cannot use LAMP through the browser', async () => {
    assert.strictEqual((await post('/api/songs', { title: 'x' }, { origin: 'https://evil.example' })).status, 403);
    assert.strictEqual((await post('/api/songs', { title: 'x' }, { origin: 'null' })).status, 403);
    for (const p of ['/api/songs', '/api/youtube/search?q=x', '/media/x.png']) assert.strictEqual((await ask(p, { 'sec-fetch-site': 'cross-site' })).status, 403, p);
    assert.strictEqual((await ask('/api/songs', { 'sec-fetch-site': 'same-origin' })).status, 200);
    assert.notStrictEqual((await ask('/api/drive/callback?state=x', { 'sec-fetch-site': 'cross-site' })).status, 403);   // Google sends the browser back here
    await assert.rejects(socket({ host: HOST, origin: 'https://evil.example' }));
  });
  await t('every page says what it may load, and cannot be framed by another site', async () => {
    for (const p of ['/', '/stage.html', '/remote.html', '/light', '/app', '/screen.html', '/output.html']) {
      const h = (await ask(p)).h, c = h['content-security-policy'] || ''; assert.ok(/frame-ancestors 'self'/.test(c) && /object-src 'none'/.test(c) && /base-uri 'none'/.test(c), p + ': ' + c);
      const s = /script-src ([^;]*)/.exec(c)[1]; assert.ok((['/', '/light', '/app'].includes(p) || /'sha256-/.test(s)) && !/'unsafe-inline'|'unsafe-eval'|https?:/.test(s), p + ': ' + s); assert.strictEqual(h['x-content-type-options'], 'nosniff'); assert.strictEqual(h['referrer-policy'] ? 1 : 0, 1);
    }
  });
  await t('an uploaded picture or a synced file cannot act as a page of LAMP', async () => {
    const id = (await ask('/api/media?name=x.svg&scope=media', { method: 'POST', body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' })).j.id, f = (await ask('/api/media')).j.find(m => m.id === id).file, h = (await ask('/media/' + f)).h;
    assert.ok(/sandbox/.test(h['content-security-policy'] || ''), 'svg: ' + h['content-security-policy']); assert.strictEqual(h['x-content-type-options'], 'nosniff');
    for (const x of ['evil.html', 'evil.js']) { fs.writeFileSync(path.join(home, 'lamp-media', x), '<script>1</script>'); const r = await ask('/media/' + x); assert.ok(r.status === 404 || !/html|javascript/.test(r.h['content-type']), x + ' came as ' + r.h['content-type']); }
  });
  await t('files outside LAMP’s folders cannot be fetched', async () => {
    fs.writeFileSync(path.join(home, 'secret.txt'), 'SECRET');
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/media/..%2fsecret.txt', '/media/%2e%2e%2fsecret.txt', '/media/..%5csecret.txt', '/media/../../lamp.db', '/fonts/../../lamp.db', '//etc/passwd', '/media/%00', '/%'])
      for (const host of [HOST, PHONE]) { const r = await ask(p, { host }); assert.ok(r.status !== 200, p + ' gave ' + r.status); }
    await alive();
  });
  await t('odd messages from a phone do not stop LAMP', async () => {
    await post('/api/remote/setup', { on: true, md: true });
    const odd = [{ type: 'md', pin: { toString: 1 } }, { type: 'md', pin: ['a'] }, { type: 'md', pin: { a: 1 } }, { type: 'talk', on: { a: 1 } }, { type: 'unvoice' }, { type: 'go', songId: 1 }, { type: { a: 1 } }, { type: 'time', t: 'x' }];
    const w = await socket(); for (const m of odd) w.send(JSON.stringify(m)); w.send(Buffer.alloc(100)); await wait(200); w.terminate(); await alive();
    for (const b of [{ pin: { toString: 1 } }, { as: 'md', pin: { toString: null } }, { pin: 1, do: '__proto__' }, { pin: 1, do: 'constructor' }, [], 'x']) { const r = await post('/api/remote', b, { host: PHONE }); assert.ok(r.status < 500, JSON.stringify(b) + ' gave ' + r.status + ' ' + r.t); }
    const c = (await ask('/api/remote/setup')).j, W = await socket(); W.send(JSON.stringify({ type: 'md', pin: await pass('md', c.mdPin) })); await wait(100);   // and from somebody who does have the PIN
    for (const m of [{ type: 'talk', on: true, tap: { a: 1 }, lang: { toString: 1 } }, { type: 'unvoice', x: 1 }]) W.send(JSON.stringify(m));
    for (const [d, x] of [['chords', { list: [{ toString: 1 }] }], ['swap', { from: { toString: 1 }, to: 'G' }], ['keep', { order: [{ toString: 1 }], notes: { __proto__: 1 } }], ['item', { k: { a: 1 } }], ['cue', { tok: { toString: 1 } }]]) { const r = await post('/api/remote', { as: 'md', pin: await pass('md', c.mdPin), do: d, ...x }, { host: PHONE }); assert.ok(r.status < 500, d + ' gave ' + r.status + ' ' + r.t); }
    await wait(100); W.terminate(); await alive();
  });
  await t('a phone cannot fill the memory of this computer', async () => {
    const r = await post('/api/remote', Buffer.alloc(3e6, 32), { host: PHONE }); assert.ok([0, 413].includes(r.status), 'took 3 MB before asking for the PIN: ' + r.status); await alive();
  });
  await t('errors do not tell a phone about this computer', async () => {
    const r = await ask('/media/%', { host: PHONE }); assert.ok(!/URI|Error:|\/Users|\n\s+at /.test(r.t), r.t);
  });
  await t('a phone that keeps asking is slowed down, and the main window is not', async () => {
    const l = await Promise.all(Array.from({ length: 200 }, () => post('/api/remote', { pin: '000000' }, { host: PHONE }))); assert.ok(l.some(r => r.status === 429), 'never told to wait');
    const s = []; for (let i = 0; i < 10; i++) s.push(...await Promise.all(Array.from({ length: 20 }, () => ask('/api/live')))); assert.ok(s.every(r => r.status === 200), s.filter(r => r.status !== 200).map(r => r.status + ' ' + r.t).slice(0, 3).join('; '));
  });
  await t('PINs cannot be guessed from many devices at once, and a phone already in stays in', () => {
    const G = require('../server/guard'), p = G.pins(), at = 1e6; assert.ok(p.wait('good', at) === 0); p.right('good');
    let tried = 0; for (let i = 0; i < 1000; i++) for (let k = 0; k < 9; k++) if (!p.wait('a' + i, at)) { tried++; p.wrong('a' + i, at); }
    assert.ok(tried <= 200, tried + ' guesses were let through'); assert.strictEqual(p.wait('good', at), 0); assert.strictEqual(p.wait('new', at + 11 * 60000), 0);
    const q = G.pins(); for (let k = 0; k < 10; k++) q.wrong('x', at); assert.ok(q.wait('x', at) > 0); assert.strictEqual(q.wait('y', at), 0);
  });
  await t('services that cost something or have a daily allowance are limited', async () => {
    const l = []; for (let i = 0; i < 40; i++) l.push(await ask('/api/youtube/search?q=')); assert.ok(l.some(r => r.status === 429 && /wait|moment/i.test(r.j.error)), 'never limited');
  });
  await t('every request that changes something has its values checked first', async () => {
    const S = require('../server/shapes'), miss = require('../server/api').routes().filter(k => !/^GET /.test(k) && !S.has(k)); assert.deepStrictEqual(miss, [], 'no rules for these');
    for (const [p, b] of [['/api/songs', { title: { a: 1 } }], ['/api/songs', { title: 'x', body: ['a'] }], ['/api/songs/bulk', { ids: 'x' }], ['/api/pres', { title: 'x', slides: 'no' }], ['/api/services', { items: 'no' }], ['/api/shell', { cmd: { a: 1 } }], ['/api/gemini', { key: { a: 1 } }], ['/api/songs/delete', { ids: { a: 1 } }], ['/api/settings', { songId: '__proto__', songBg: 1 }], ['/api/songs', { title: 'x'.repeat(5000) }]]) { const r = await post(p, b); assert.strictEqual(r.status, 400, p + ' ' + JSON.stringify(b).slice(0, 60) + ' gave ' + r.status + ' ' + r.t.slice(0, 80)); assert.ok(r.j.error); }
    assert.strictEqual((await post('/api/songs', '{"title":')).status, 400);   // cut off on the way: not saved as an empty song
  });
  await t('a library from Google Drive cannot reach other tables or settings, or put code in a page', async () => {
    const db = openDb(path.join(home, 'two.db')); db.setSet('remote', { on: false, pin: '111111' }); const id = db.save({ title: 'Mine', body: 'x' }), lib = db.exportLib('core');
    const evil = { ...lib, settings: [...lib.settings, { k: 'remote', v: '{"on":true,"pin":"000000"}' }, { k: 'gemini', v: '{"key":"theirs"}' }], media: [{ id: 5, name: 'a', type: 'youtube', file: 'x" onload="alert(1)', scope: 'media' }, { id: 6, name: 'b', type: 'image', file: '../../x.html', scope: 'media' }, { id: 7, name: 'c', type: 'image', file: 'good.png', scope: 'media' }] };
    db.importLib(evil); assert.strictEqual(db.setGet('remote', {}).pin, '111111'); assert.ok(!db.setGet('gemini', {}).key); assert.deepStrictEqual(db.mediaList().map(m => m.file), ['good.png']);
    try { db.importLib({ ...lib, 'services WHERE 1=1; --': [], bin: [] }); } catch {} assert.strictEqual(db.get(id).title, 'Mine');
    db.saveService({ uid: 'keep-this-one', name: 'Keep', items: [] }); try { db.importLib({ services: [] }); } catch {} assert.ok(db.service('keep-this-one'), 'a table that is not part of the library was emptied');
  });
  await t('links to this network are refused, however they are written', async () => {
    const W = require('../lib/webimport'); assert.ok(W.isPrivate, 'not there to test');
    for (const a of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '172.16.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:c0a8:101', '64:ff9b::7f00:1', 'fe80::1', 'fd00::1', 'fec0::1', '2002:7f00:1::', '198.18.0.1', '255.255.255.255']) assert.ok(W.isPrivate(a), a + ' was allowed');
    for (const a of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '172.32.0.1']) assert.ok(!W.isPrivate(a), a + ' was refused');
    for (const u of ['http://[::ffff:127.0.0.1]:8080/', 'http://2130706433/', 'http://0x7f.1/', 'http://localhost./', 'file:///etc/passwd']) await assert.rejects(W.checkUrl(u), u);
  });
  await t('a PowerPoint that unpacks to something enormous is refused', async () => {
    const z = zlib.deflateRawSync(Buffer.alloc(400e6)), name = Buffer.from('ppt/presentation.xml'), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(name.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(name.length, 28); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(1, 10); e.writeUInt32LE(30 + name.length + z.length, 16);
    const was = process.memoryUsage().rss, r = await post('/api/pptx?name=a.pptx', Buffer.concat([l, name, z, c, name, e])); assert.ok(/large/.test((r.j || {}).error || ''), r.t.slice(0, 200)); await alive();
  });
  await t('keys and PINs are kept apart from the library, readable by this person only', async () => {
    const k = path.join(home, 'lamp-keys.json'); await post('/api/youtube/key', { key: 'yt-test-key' }); assert.ok(fs.existsSync(k), 'no separate file');
    const all = fs.readFileSync(k, 'utf8'); for (const x of ['old-gemini-key', 'yt-test-key']) assert.ok(all.includes(x), x);
    const raw = new (require('better-sqlite3'))(file, { readonly: true }), rows = raw.prepare('SELECT k FROM settings').pluck().all(); raw.close(); for (const x of ['gemini', 'ytKey', 'canva', 'remote']) assert.ok(!rows.includes(x), x + ' is still in the library');
    if (process.platform !== 'win32') for (const f of [k, file, path.join(home, 'lamp-backups'), path.join(home, 'lamp-media')]) assert.strictEqual(fs.statSync(f).mode & 0o077, 0, path.basename(f) + ' can be read by others');
    for (const p of ['/api/gemini', '/api/canva/status', '/api/drive', '/api/youtube/status']) assert.ok(!/old-gemini-key|yt-test-key/.test((await ask(p)).t), p);
  });
  await t('nothing secret is in the project', () => {
    const git = require('child_process').spawnSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }), files = (git.stdout || '').split('\n').filter(f => f && !/\.(png|svg|ico|icns|woff2|dat|lock)$/.test(f) && fs.existsSync(path.join(ROOT, f)));
    const KEYS = new RegExp(['AIza[0-9A-Za-z_-]{35}', 'GOCSPX-[A-Za-z0-9_-]{20}', 'gh[pousr]_[A-Za-z0-9]{30}', 'sk-(ant-|proj-)?[A-Za-z0-9_-]{24}', 'AKIA[0-9A-Z]{16}', '-{5}BEGIN [A-Z ]*PRIVATE KEY', '[0-9]{8,}-[a-z0-9]{20,}\\.apps\\.googleusercontent\\.com', 'cnvca[A-Za-z0-9_-]{10}'].join('|'));
    for (const f of files) assert.ok(!KEYS.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), 'a key is in ' + f);
    if (files.length) assert.deepStrictEqual(files.filter(f => /(^|\/)(\.env(\.(?!example).*)?|client_secret.*\.json|lamp-keys\.json|lamp-drive\.json)$|\.(pem|key|p12)$/.test(f)), []);
  });
  console.log(n + ' security checks passed'); try { fs.rmSync(home, { recursive: true, force: true }); } catch {} process.exit();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
