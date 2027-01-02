// Quick checks that need no installs: node test/smoke.js  (or: npm test)
const assert = require('assert');
global.window = {};
require('../public/chords.js');
const C = window.Chords, P = require('../lib/pdf.js'), B = require('../lib/bible.js');
let n = 0;
const pending = [], fail = (name, e) => { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; };
const t = (name, fn) => { try { const r = fn(); if (r && r.then) pending.push(r.then(() => { n++; console.log('  ok  ' + name); }, e => fail(name, e))); else { n++; console.log('  ok  ' + name); } } catch (e) { fail(name, e); } };   // async tests are awaited before the summary

t('the packed LAMP starts server/index.js, also when a server.js of an older LAMP lies beside it (v3.6)', () => {
  const fs = require('fs'), path = require('path'), L = path.join(__dirname, '../lib'); for (const f of fs.readdirSync(L)) if (f.endsWith('.js')) assert.ok(!/require\('\.\.\/server'\)/.test(fs.readFileSync(path.join(L, f), 'utf8')), f); assert.ok(/server\/index\.js/.test(fs.readFileSync(path.join(L, 'desktop.js'), 'utf8')));
});
t('pasted chord chart becomes ChordPro', () => {
  const r = C.parseImport('CHORUS\nA        E\nBless the Lord O my soul\n', 'x.txt');
  assert.strictEqual(r.body, '{c: CHORUS}\n[A]Bless the [E]Lord O my soul');
});
t('N.C., bars and notes are dropped; N.C. is never transposed', () => {
  assert.strictEqual(C.tr('N.C.', 2, false), 'N.C.');
  const d = C.dropNotes('||: N.C. | N.C. :||\n6m 5 1 1/3 4maj7 (To Ch. 3)\n(Jesus) Your name\n1 (To Pre-Chorus)');
  assert.ok(!/N\.C/.test(d) && !/To Ch/.test(d) && !/Pre-Chorus/.test(d) && /\(Jesus\)/.test(d));
  assert.ok(!/\|/.test(C.parseImport('INTRO\n| A | Bm | D |\n', 'x.txt').body));
});
t('"(N.C. b65)" keeps its chords', () => {
  const d = C.dropNotes('15 b75 4/6 (N.C. b65)');
  assert.ok(C.isChordLine(d, true) && !/[()]/.test(d), d);
});
t('a song without an intro starts on an empty slide', () => {
  const n = (b, l = 0) => C.live(b, l).map(s => s.empty ? '-' : s.name);
  assert.deepStrictEqual(n('{c: Verse 1}\na\nb', 1), ['-', 'Verse 1', 'Verse 1']); assert.deepStrictEqual(n('{c: Intro 1}\n[G] [C]\n{c: Verse 1}\na'), ['Intro 1', 'Verse 1']);
  assert.deepStrictEqual(n('{c: Intro}\n\n{c: Verse 1}\na'), ['-', 'Verse 1']);   // an intro with nothing in it is no intro
  for (const l of [0, 1, 2]) assert.ok(!C.live('{c: Instrumental}\n[G] [C]\n[D]\n{c: Verse 1}\na', l)[0].empty);   // chords alone show no words already
  assert.deepStrictEqual(C.live('', 2), []); assert.strictEqual(C.matchSlide('{c: Verse 1}\na\n\n{c: Chorus}\nholy', 'holy'), 2);
});
t('Canva: the reason for a refusal is passed on, and only a canva.com link is opened', async () => {
  const was = global.fetch, make = require('../lib/canva.js'), db = { setGet: () => ({ id: 'i', secret: 's', refresh: 'r', access: 'a', expires: 9e15 }), setSet() {} };
  let edit = 'https://www.canva.com/design/x/edit'; global.fetch = async u => ({ ok: true, status: 200, json: async () => /exports/.test(u) ? { job: { id: '1', status: 'failed', error: { code: 'license_required', message: 'No' } } } : { design: { urls: { edit_url: edit } } } });
  try { const c = make(db, () => 1); await assert.rejects(c.export('d', 'pptx'), e => e.canva === 'license_required'); assert.strictEqual(await c.link('d'), edit); edit = 'file:///x'; await assert.rejects(c.link('d')); } finally { global.fetch = was; }
});
t('lines per slide are exact', () => assert.deepStrictEqual(C.slides('{c: V}\na\nb\nc\nd\ne', 2).map(s => s.lines.length), [2, 2, 1]));
t('split words are joined', () => assert.strictEqual(C.joinHyphens('And the angels cry Ho -          ly'), 'And the angels cry Holy'));

const OL = `<?xml version='1.0' encoding='UTF-8'?><song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8"><properties>
<titles><title>10000 Reasons</title><title>Bless the Lord</title></titles><ccliNo>6016351</ccliNo><authors><author>Matt Redman</author><author>Jonas Myrin</author></authors><verseOrder>v1 c1 v1</verseOrder></properties>
<lyrics><verse name="c1"><lines>[=E][]Bless the <chord name="A"/>Lord O my <chord name="E"/>soul<br/><p style="page-break-after: always;"/><br/>Sing &amp; sing</lines></verse>
<verse name="v1"><lines><chord root="A" structure="m7"/>The sun<br/>comes up</lines></verse></lyrics></song>`;
t('OpenLP file: title, authors, key, CCLI, chords, slide breaks, verse order', () => {
  const r = C.fromOpenLyrics(OL, 'x.xml');
  assert.strictEqual(r.title, '10000 Reasons (Bless the Lord)'); assert.strictEqual(r.author, 'Matt Redman, Jonas Myrin');
  assert.strictEqual(r.key, 'E'); assert.strictEqual(r.ccli, '6016351');
  assert.ok(r.body.includes('Bless the [A]Lord O my [E]soul\n\nSing & sing'), r.body);
  assert.deepStrictEqual(r.body.match(/\{c: [^}]+\}/g), ['{c: Verse 1}', '{c: Chorus 1}', '{c: Verse 1}']);
  assert.ok(r.body.includes('[Am7]The sun'));
});
t('a key is guessed from the chords when the file has none', () => assert.strictEqual(C.guessKey('[A]x [E]x [B]x [C#m]x [A]x [E]x'), 'E'));
t('the same song in two files is matched and combined', () => {
  const a = { title: '10,000 Reasons (Bless The Lord)', ccli: '6016351', author: 'Jonas Myrin, Matt Redman', key: '', body: '{c: V}\n[A]x', _pdf: 1 };
  const b = { title: '10000 Reasons', ccli: '', author: 'Matt Redman', key: 'E', tags: 'praise', body: '{c: V}\nplain' };
  assert.ok(C.sameSong(a, b)); { const q = '{c: Verse 1}\na\n\n{c: Spoken}\nb\n\n{c: Outro}\nc\n\n{c: Other 2}\nd\n\n{c: Vamp}\ne'; assert.deepStrictEqual(C.parts(q).map(p => p.code), ['V1', 'O1', 'Outro', 'O2', 'O3']); assert.deepStrictEqual(C.readOrder(q, 'V1 O1 spoken O2 vamp outro').order, ['Verse 1', 'Spoken', 'Spoken', 'Other 2', 'Vamp', 'Outro']); }
  const m = C.mergeSongs(a, b);
  assert.strictEqual(m.key, 'E'); assert.strictEqual(m.author, 'Jonas Myrin, Matt Redman'); assert.ok(m.body.includes('[A]')); assert.strictEqual(m.tags, 'praise');
});
t('SongSelect page items: wrapped line, page label, E(4) D2(no3)', () => {
  const it = [{ s: 'VERSE 1', x: 40, y: 640, w: 60, h: 10 }, { s: 'E', x: 100, y: 610, w: 8, h: 12 }, { s: '(4) D2(no3)', x: 108, y: 612, w: 60, h: 8 }, { s: 'How could I express', x: 64, y: 598, w: 200, h: 12 }];
  const out = P.pageToText(it); assert.ok(/\[E\(4\)\]/.test(out) && /\[D2\(no3\)\]/.test(out), out);
  const pg = P.cleanPage([{ s: 'Song - 2', x: 400, y: 830, w: 40, h: 9 }, { s: 'BRIDGE', x: 40, y: 800, w: 40, h: 10 }, { s: 'CCLI Song # 1', x: 200, y: 60, w: 80, h: 9 }, { s: '© 2020 x', x: 200, y: 50, w: 80, h: 9 }], 2, 'Song', 842);
  assert.deepStrictEqual(pg.map(i => i.s), ['BRIDGE', 'CCLI Song # 1']);
});

const BOOKS = 'book_id,testament_id,book_name,book_abbreviation\n43,2,John,Joh\n44,2,Acts,Act\n46,2,1 Corinthians,1Co\n19,1,Psalms,Psa\n';
t('Bible: CSV and references', () => {
  const idx = B.makeIndex(B.readBooks(BOOKS));
  const ref = q => { const r = B.parseRef(q, idx); return r && r.book ? r.book.name + ' ' + JSON.stringify(r.ranges) : r; };
  assert.ok(ref('Jn 3:16-18').startsWith('John ') && ref('Jn 3:16-18').includes('"v2":18'));
  assert.ok(ref('1 cor 13').startsWith('1 Corinthians') && ref('I Cor 13').startsWith('1 Corinthians'));
  assert.ok(ref('ps 23').startsWith('Psalms')); assert.strictEqual(B.parseRef('love one another', idx), null);
  assert.strictEqual(B.label('John', [{ chapter: 3, verse: 16 }, { chapter: 3, verse: 17 }]), 'John 3:16–17');
  assert.strictEqual(B.parseCsv('a,b\n"x, y","say ""hi"""\n')[1][1], 'say "hi"');
});
t('Bible: the Psalm heading "A Psalm of David" is removed, other text is untouched', () => {
  assert.strictEqual(B.clean('A Psalm of David. The LORD is my shepherd; I shall not want.'), 'The LORD is my shepherd; I shall not want.');
  assert.strictEqual(B.clean('A Psalm of David The LORD is my shepherd'), 'The LORD is my shepherd');
  assert.strictEqual(B.clean('For God so loved the world'), 'For God so loved the world');
  assert.strictEqual(B.clean('A Psalm of David.'), 'A Psalm of David.');   // never leaves a verse empty
  const v = B.readVerses('book_id,chapter,verse,text\n19,23,1,"A Psalm of David. The LORD is my shepherd"\n19,23,2,He makes me lie down\n');
  assert.deepStrictEqual(v.map(x => x.text), ['The LORD is my shepherd', 'He makes me lie down']);
  const one = B.readSingle('Book Name,Book Number,Chapter,Verse,Text\nPsalms,19,23,1,A Psalm of David. The LORD is my shepherd\n');
  assert.strictEqual(one.verses[0].text, 'The LORD is my shepherd');
});
t('network: addresses are found and phones are matched to their network', () => {
  const N = require('../lib/net.js');
  assert.strictEqual(N.kindOf('bridge100', '192.168.2.1'), 'share'); assert.strictEqual(N.kindOf('en0', '169.254.4.4'), 'linklocal');
  assert.strictEqual(N.kindOf('en0', '172.20.10.2'), 'hotspot'); assert.strictEqual(N.kindOf('en5', '10.0.0.5', 'iPhone USB'), 'usb');
  const nets = [{ name: 'bridge100', ip: '192.168.2.1', mask: '255.255.255.0', label: 'Internet Sharing' }, { name: 'en0', ip: '10.0.0.7', mask: '255.255.0.0', label: 'Wi-Fi' }];
  assert.strictEqual(N.via(nets, '::ffff:192.168.2.5').name, 'bridge100'); assert.strictEqual(N.via(nets, '10.0.3.9').name, 'en0'); assert.strictEqual(N.via(nets, '8.8.8.8'), null);
  assert.ok(Array.isArray(N.addresses()));
});
t('added screens always get safe settings', () => {
  const S = require('../public/screens.js'), c = S.clean({ id: 'a"<b', size: 9999, color: 'red', align: 'x', chords: 1, name: ' ' });
  assert.deepStrictEqual([c.id, c.size, c.color, c.align, c.chords, c.name], ['ab', 200, '#ffffff', 'center', true, 'Screen']);
  assert.deepStrictEqual([S.clean(S.PRESETS.stage).boxes.metro.on, S.clean(S.PRESETS.stage).fade, S.clean({ id: 'old', chords: true, next: false, clock: true, metro: 'flash' }).flash], [true, false, true]);
  const b = S.clean({ ...S.PRESETS.blank, boxes: { words: { on: 1, x: 90, y: -5, w: 50, h: 200 } } }).boxes.words;
  assert.deepStrictEqual([b.x, b.y, b.w, b.h], [50, 0, 50, 100]);
});
t('metronome counts beats and accents from a shared start time', () => {
  const S = require('../public/screens.js'), m = { bpm: 120, beats: 6, t0: 1000 };
  assert.deepStrictEqual([0, 1, 3, 6].map(n => S.beat(m, 1000 + n * 500).i), [0, 1, 3, 0]);
  assert.deepStrictEqual([0, 1, 3].map(n => S.beat(m, 1000 + n * 500).accent), [2, 0, 1]);
  assert.strictEqual(S.beat(m, 1200).wait, 300);
  assert.deepStrictEqual([S.bpmOf('72 bpm', 90), S.bpmOf('', 90), S.beatsOf('3/4', 4), S.beatsOf('', 4)], [72, 90, 3, 4]);
});

t('metronome: beat one is still to come before the start time, and click sounds are kept safe', () => {
  const S = require('../public/screens.js'), b = S.beat({ bpm: 120, beats: 4, t0: 1000 }, 850); assert.deepStrictEqual([b.i, b.wait], [-1, 150]);
  const c = S.clickCfg({ s1: 'drum', p1: 99999, v1: -5, s2: '<b>', x: 1 }); assert.deepStrictEqual([c.s1, c.p1, c.v1, c.s2, c.x], ['drum', 3000, 0, 'beep', undefined]);
});
t('own Wi-Fi: only the entry called LAMP network is added or removed, and one step switches sharing', () => {
  const { ownScript, natScript } = require('../lib/net.js'); assert.ok(/-createnetworkservice 'LAMP network' lo0 && .*-setmanual 'LAMP network' 10\.10\.10\.1 .* && echo \S+ \| \S+base64 -D/.test(ownScript('on', false, 'en0')));
  assert.ok(!/create/.test(ownScript('on', true, 'en0'))); assert.ok(/^\S+ -removenetworkservice 'LAMP network'$/.test(ownScript('remove', true))); assert.ok(!/networksetup/.test(ownScript('off', true, 'en0')));
  assert.ok(/on = true;/.test(natScript(true, 'en1')) && /\['en1'\]/.test(natScript(true, 'en1')) && /\['en0'\]/.test(natScript(true, "x'; bad")) && /on = false;/.test(natScript(false, 'en0')));
  for (const w of ['on', 'off', 'remove']) assert.ok(!/["\\]/.test(ownScript(w, false, 'en0')));   // it is put inside an AppleScript text
});
t('slide editor: every colour scheme gives a readable theme that fits in its place', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), D = require('../lib/decktheme.js'), src = fs.readFileSync(path.join(__dirname, '..', 'public', 'theme.js'), 'utf8'), looks = eval(/const LOOKS = (\[[\s\S]*?\n  \]);/.exec(src)[1]);
  const file = path.join(os.tmpdir(), 'lamp-wasm-' + process.pid), old = '{\n  "id": "craft.artcraft",\n' + ' '.repeat(6000) + '\n}\n'; fs.writeFileSync(file, 'HEAD' + old + 'TAIL');
  for (const l of looks) { const q = [...l.light, ...l.dark].map(c => c.slice(1)).join('-'), p = D.patch(file, q), th = JSON.parse(p.bytes); assert.deepStrictEqual([p.from, p.bytes.length], [4, old.length - 1]);
    for (const s of ['light', 'dark']) { const x = th[s]; assert.ok(D.contrast(x['text.normal'], x['surface.panel']) > 7 && D.contrast(x['text.muted'], x['surface.chrome']) > 4.5 && D.contrast(x['text.on_accent'], x['accent.solid']) > 3.4, l.id + ' ' + s); } }
  assert.strictEqual(D.patch(file, 'red'), null); fs.writeFileSync(file + 'b', 'another version'); assert.strictEqual(D.patch(file + 'b', Array(12).fill('ffffff').join('-')), null); fs.unlinkSync(file); fs.unlinkSync(file + 'b');
});
t('every language has the same texts, with the same gaps for numbers and names', () => {
  const fs = require('fs'), dir = require('path').join(__dirname, '..', 'public', 'lang'), all = fs.readdirSync(dir).map(f => [f, JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8'))]), keys = Object.keys(all[0][1]); assert.strictEqual(all.length, 7);
  for (const [f, w] of all) { assert.deepStrictEqual(Object.keys(w), keys, f); for (const k of keys) assert.ok(w[k] && (w[k].match(/\{\d?\}/g) || []).length === (k.match(/\{\}/g) || []).length, f + ': ' + k); }
});
t('import pattern: a split word is joined wherever the chord sits', () => {
  const cases = { 'all a [C]- lone': 'all a[C]lone', 'all a -[C] lone': 'all a[C]lone', 'all a - [C]lone': 'all a[C]lone', 'for - - ever': 'forever',
    'for [Gsus]- ever [G]- more': 'for[Gsus]ever[G]more', 'a life-giving word': 'a life-giving word', 'El - Shaddai': 'El - Shaddai', 'the [G]Lord': 'the [G]Lord' };
  for (const [from, to] of Object.entries(cases)) assert.strictEqual(C.joinHyphens(from), to, from);
});

// v0.10.3 screen layouts and phone settings
{
  const S = require('../public/screens'), a = require('assert');
  const old = S.clean({ id: 'a', type: 'stage', boxes: { title: { on: true, x: 3, y: 3, w: 72, h: 7 } } });
  a.strictEqual(old.boxes.key.on, true); a.ok(old.boxes.title.w + old.boxes.title.x <= old.boxes.key.x);
  const two = S.clean({ ...old, extras: [{ t: 'rect', w: 500 }], pres: { ...old, extras: [{ text: 'Notes' }] } });
  a.strictEqual(two.extras[0].w, 100); a.strictEqual(two.pres.extras[0].text, 'Notes'); a.strictEqual(S.clean(two).pres.name, undefined);
  a.strictEqual(S.phone({ key: false }).key, false); a.strictEqual(S.phone(null).metro, true);
  n++;
}

// v0.10.6 click stops, standardised formatting, main screen layout
{
  const S = require('../public/screens'), a = require('assert');
  const s = { hold: true, img: 1, stops: [0.8, 2.8, 4.8] };
  a.strictEqual(C.steps(s), 2); a.strictEqual(C.stopAt(s, 0), 0.8); a.strictEqual(C.stopAt(s, 9), 4.8); a.strictEqual(C.stopAt({ hold: true, img: 1 }, 1), -1);
  const p = { slides: [s, { text: 'x' }] };
  a.deepStrictEqual([C.upNext(p, 0, 1).i, C.upNext(p, 0, 1).step], [0, 2]); a.deepStrictEqual([C.upNext(p, 0, 2).i, C.upNext(p, 0, 2).step], [1, 0]); a.strictEqual(C.upNext(p, 1, 0), null);
  const c = S.clean({ type: 'stage', forceFont: 1 }); a.strictEqual(c.forceFont, true); a.strictEqual(c.forceSize, false);
  a.strictEqual(S.clean({ id: 'l', type: 'lower', boxes: S.PRESETS.lower.boxes }).videos, false);
  a.ok(S.speaker(false).includes('#e5484d') && !S.speaker(true).includes('#e5484d'));
  n++;
}

t('MCP server: tool list is well formed (v0.13)', () => {
  const { TOOLS } = require('../lib/mcp.js'), names = TOOLS.map(x => x.name);
  assert.strictEqual(new Set(names).size, names.length);
  assert.ok(names.every(x => /^lamp_[a-z_]+$/.test(x)) && TOOLS.every(x => x.description && typeof x.run === 'function'));
  assert.ok(TOOLS.every(x => (x.req || []).every(k => k in x.schema)));
});
t('Gemini helper: tools offered follow the live switch, and every schema is usable (v0.14)', () => {
  const g = require('../lib/gemini.js'), off = g.declarations(false), on = g.declarations(true), names = x => x.map(d => d.name);
  assert.ok(!names(off).includes('lamp_go_live') && names(on).includes('lamp_go_live'));
  assert.ok(['service_get', 'lamp_command', 'make_background', 'lamp_save_song'].every(n => names(off).includes(n)));
  assert.ok(!('show' in off.find(d => d.name === 'lamp_bible').parameters.properties) && 'show' in on.find(d => d.name === 'lamp_bible').parameters.properties);
  assert.ok(on.every(d => !d.parameters || Object.keys(d.parameters.properties).length));   // Gemini rejects an empty properties object
  assert.strictEqual(new Set(names(on)).size, on.length);
});
t('Gemini helper: errors say what happened (v0.14.1)', () => {
  const { friendly } = require('../lib/gemini.js');
  assert.ok(/ETIMEDOUT/.test(friendly(0, null, Object.assign(new Error('x'), { code: 'ETIMEDOUT' }))));
  assert.ok(/ENOTFOUND/.test(friendly(0, null, Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }))));
  assert.ok(/overloaded/.test(friendly(503, {})) && /free limit/.test(friendly(429, {})) && /key/i.test(friendly(400, { error: { message: 'API key not valid' } })));
});
t('Web import: finds a chord chart or lyrics in a page, ignores junk, refuses private addresses (v0.15)', async () => {
  const w = require('../lib/webimport.js');
  const chart = '<html><nav>Menu Search Login</nav><h1>Amazing Grace</h1><p>Original key: G</p><pre>[Verse 1]\n<span class="c">G</span>           <span class="c">C</span>        G\nAmazing grace how sweet the sound\nG                    D\nThat saved a wretch like me\nG            C         G\nI once was lost but now am found\nG        D       G\nWas blind but now I see\n\n[Chorus]\nC     G\nMy chains are gone\nD     G\nI have been set free</pre><footer>(c) site</footer></html>';
  const a = w.extract(chart); assert.strictEqual(a.kind, 'chords'); assert.ok(/^G\s+C\s+G/m.test(a.text) && !/<span/.test(a.text));
  assert.strictEqual(w.keyOf(chart), 'G');
  const lyr = '<body><div>Home | Login | Privacy</div><p>' + ['Amazing grace how sweet the sound','That saved a wretch like me','I once was lost but now am found','Was blind but now I see','','Twas grace that taught my heart to fear','And grace my fears relieved','How precious did that grace appear','The hour I first believed'].join('<br>') + '</p><footer>Copyright 2026 all rights reserved</footer></body>';
  const b = w.extract(lyr); assert.strictEqual(b.kind, 'lyrics'); assert.ok(/Amazing grace/.test(b.text) && !/Login|Copyright/.test(b.text));
  assert.strictEqual(w.extract('<html><body><p>Page not found. Try the search box.</p></body></html>'), null);
  for (const u of ['http://127.0.0.1:8000/', 'http://192.168.1.1/', 'http://10.0.0.5/x', 'http://[::1]/', 'http://localhost/', 'file:///etc/passwd', 'ftp://x.com/', 'http://user:pw@example.com/', 'http://169.254.169.254/latest/meta-data/']) await assert.rejects(() => w.checkUrl(u), u);
  assert.ok(w.isPrivate('172.16.4.4') && !w.isPrivate('8.8.8.8') && !w.isPrivate('172.32.0.1'));
});
t('Keys: the key is read from the chords and charts are moved to the key asked for (v0.15.1)', () => {
  const { keys, C } = require('../lib/mcp.js'), D = '{c: Verse 1}\n[D]What a beautiful [A]Name it [Bm]is\n[G]The Name of Jesus [D]Christ my [A]King\n\n{c: Chorus}\n[G]Worthy [D]is the [A]Lamb [Bm]\n[G/B]Love [D/F#]ever [A]after [D]';
  assert.strictEqual(keys.chartKey(D, 'E').label, 'D');   // a wrong label is overruled by the chords
  assert.strictEqual(keys.chartKey(D, 'Bm').label, 'Bm'); // a label that agrees (relative minor) is kept
  const e = keys.shiftKey(D, 'D', 'E'); assert.strictEqual(e.semitones, 2); assert.ok(e.checked);
  assert.ok(e.body.includes('[E]What a beautiful [B]Name it [C#m]is') && e.body.includes('[A]The Name of Jesus') && e.body.includes('[A/C#]Love [E/G#]ever'));
  const f = keys.shiftKey(D, 'D', 'Eb'); assert.ok(f.body.includes('[Eb]What a beautiful [Bb]Name it [Cm]is') && f.checked);   // flat keys spell with flats
  const g = keys.shiftKey(D, 'D', 'C'); assert.strictEqual(g.semitones, -2); assert.ok(g.body.includes('[C]What'));   // the short way down
  assert.strictEqual(keys.shiftKey(D, 'D', 'D').semitones, 0);
  assert.ok(keys.shiftKey(D, 'D', 'F#m').note && keys.shiftKey(D, 'D', 'nonsense').note);   // major to minor: refuses
  assert.deepStrictEqual([keys.parseKey('f#').label, keys.parseKey('Bbm').label, keys.parseKey('C minor').label, keys.parseKey('H')], ['F#', 'Bbm', 'Cm', null]);
});
t('Gemini limits: 429 details are read, paused models are skipped, the reset time is right (v0.16)', () => {
  const q = require('../lib/geminiquota.js'), mem = {}, db = { setGet: (k, d) => mem[k] || d, setSet: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); } };
  const day = { error: { code: 429, message: 'x', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'm', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaDimensions: { model: 'gemini-3.5-flash' }, quotaValue: '20' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '70236s' }] } };
  const min = { error: { message: 'Please retry in 36.4s.', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', quotaValue: '5' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '36s' }] } };
  const zero = { error: { details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '0' }] }] } };
  assert.deepStrictEqual([q.limitInfo(day).kind, q.limitInfo(day).value, q.limitInfo(min).kind, q.limitInfo(min).retry, q.limitInfo(zero).zero], ['day', 20, 'minute', 36, true]);
  const now = Date.now(), r = q.nextReset(now); assert.ok(r > now && r - now <= 25 * 3600e3 && q.pacificDay(r) !== q.pacificDay(r - 60000) && q.pacificDay(r) === q.pacificDay(r + 1000));   // the minute the Pacific date changes
  q.record(db, 'gemini-3.5-flash', { status: 429, json: day }); q.record(db, 'gemini-3.1-pro', { status: 429, json: zero });
  q.record(db, 'gemini-3.5-flash-lite', { status: 200, json: { usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 50, thoughtsTokenCount: 10 } } });
  assert.ok(q.isPaused(db, 'gemini-3.5-flash') && q.isPaused(db, 'gemini-3.1-pro') && !q.isPaused(db, 'gemini-3.5-flash-lite'));
  const sn = q.snapshot(db); assert.strictEqual(sn.total, 3); assert.strictEqual(sn.models['gemini-3.5-flash'].limit.day, 20); assert.strictEqual(sn.models['gemini-3.5-flash-lite'].tin, 1000); assert.strictEqual(sn.models['gemini-3.5-flash-lite'].tout, 60); assert.strictEqual(sn.models['gemini-3.1-pro'].paused.kind, 'none');
  const known = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-pro', 'gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-3.5-flash-image'];
  assert.deepStrictEqual(q.candidates('gemini-3.5-flash', known), ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash']);   // lite first, newest first, no aliases, previews or image models
  assert.strictEqual(q.suggest(known), 'gemini-3.5-flash-lite'); assert.ok(q.candidates('gemini-3.5-flash', []).includes('gemini-flash-lite-latest'));
  assert.ok(/ready in/.test(q.exhausted(db, ['gemini-3.5-flash', 'gemini-3.1-pro'])));
  q.reset(db); assert.strictEqual(q.snapshot(db).total, 0); assert.ok(!q.isPaused(db, 'gemini-3.5-flash'));
});
t('Gemini requests stay small: only the relevant guide sections, tools only for jobs (v0.16)', () => {
  const g = require('../lib/gemini.js'), all = require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/GUIDE.md'), 'utf8').length;
  const phones = g.guideFor('How do the musicians phones show chords?'), metro = g.guideFor('What does the metronome do?');
  assert.ok(/musicians.? phones/i.test(phones) && /metronome/i.test(metro));
  assert.ok(!/## Metronome/.test(phones) && !/## Animated Canva/.test(metro) && !/## YouTube/.test(phones));   // unrelated topics are left out
  assert.ok(phones.length < all * 0.6 && metro.length < all * 0.6, 'guide is trimmed (' + phones.length + ' of ' + all + ')');
  assert.ok(/Features|Add song|projector/i.test(phones));   // the overview is always there
  assert.ok(!g.wantsTools('Where is the metronome setting located?') && !g.wantsTools('What does the metronome tempo mean for musicians?'));
  assert.ok(g.wantsTools('Add Amazing Grace to the service') && g.wantsTools('yes') && g.wantsTools('transpose it to E') && g.wantsTools('https://example.com/song'));
});
t('songs from websites: no space before the lines, and chords start at the word (v2.11.2)', () => {
  const C = require('../lib/pdf').C;
  assert.strictEqual(C.parseImport('[Verse 1]\n E        A            B\nWe walk along and lift our hands\n E/G#        A            B\n for the joy of singing here', 'x.txt').body, '{c: Verse 1}\n[E]We walk al[A]ong and lift [B]our hands\n[E/G#]for the joy [A]of singing he[B]re');
  assert.strictEqual(C.parseImport('[Chorus]\n[E] made up [A]words\n and more', 'x.txt').body, '{c: Chorus}\n[E]made up [A]words\nand more');
});
t('listening: the next slide, a chorus sung again, another song, and small talk (v2.11.2)', () => {
  const F = require('../public/follow'), refs = require('../public/commands').refs, S = ['', 'We walk along the silver road\nand lift our hands to sing', 'Glory in the highest\nglory to the King', 'When the night is long and lonely\nyou are standing near'];
  const say = (t, at, others) => { const f = F.make(); f.hear(t, true); const r = f.look({ slides: S, at, others, refs }); return r && (r.ref || (r.kind === 'item' ? r.title : r.i + (r.sure ? '!' : ''))); };
  assert.deepStrictEqual([say('we walk along the silver', 1), say('we walked along the silver road and lift our hand to sing', 1), say('glory in the highest glory', 3), say('we walk along the', 0), say('good morning everyone there is coffee after the service please stay', 1), say('now lets sing paper crown', 1, [{ n: 1, title: 'Paper Crown', slides: [] }]), say('turn to first Corinthians chapter thirteen verse four', 1)],
    [null, '2!', '2!', '1!', null, 'Paper Crown', '1 Corinthians 13:4']);
  const C = require('../public/commands'), ask = (t, o = {}) => { const f = F.make(); f.hear(t, true); const r = f.look({ slides: ['a', 'b', 'c'], at: 1, refs: C.refs, asks: true, place: { ref: 'John 3', digits: C.digits }, ...o }); return r && (r.ref || r.i + (r.sure ? '!' : '')); };   // v2.15.1
  assert.deepStrictEqual(['next slide please', 'go to the next slide', 'could you show the next slide', 'as we see on the next slide', 'the next slide shows a map', 'previous slide please', 'look at verse eighteen', 'verses 18 to 20', 'chapter four verse two', 'John chapter 3 verse 16', 'Romans 8 verses 28 to 30', 'a verse for today'].map(x => ask(x)), ['2!', '2!', '2', null, null, '0!', 'John 3:18', 'John 3:18-20', 'John 4:2', 'John 3:16', 'Romans 8:28-30', null]);
  assert.deepStrictEqual(['turn on subtitles', 'hide the captions', 'subtitles'].map(x => (C.parse(x, { songs: [], pres: [], media: [], svc: [] }) || []).map(c => [c.do, c.subs, c.on])[0]).slice(0, 2), [['listen', true, true], ['listen', true, false]]);
  const Y = require('../public/screens'), L = Y.PRESETS.lower; assert.deepStrictEqual([Y.clean(L).subs, Y.clean(Y.PRESETS.audience).subs, Y.clean({ ...L, subs: false, pres: { ...L } }).pres.subs], [true, false, false]);
  assert.deepStrictEqual(['turn to John 316', 'John three sixteen', 'Romans 828', 'Psalm 119', 'John 1125', 'first Corinthians 134'].map(x => C.refs(x)[0]), ['John 3:16', 'John 3:16', 'Romans 8:28', 'Psalm 119', 'John 11:25', '1 Corinthians 1:34']); assert.strictEqual(C.written('John 316, page 316'), 'John 3:16, page 316'); assert.strictEqual(C.written('Turn to John 3.16.'), 'Turn to John 3:16.');   // v2.15.2
  { const f = F.make(); let at = 0; for (const [t, e] of [['now to the next slide', 0], ['Next slide.', 1], ['next flight', 0], ['Next flight.', 1], ['go to the next stride', 0]]) { f.hear(t, !!e); const r = f.look({ slides: ['a', 'b', 'c', 'd', 'e'], at, asks: true }); if (r && r.sure) { at = r.i; f.moved(); } } assert.strictEqual(at, 3); }
assert.strictEqual(ask('verse eighteen', { place: null }), null);
  assert.deepStrictEqual(require('../public/commands').parse('stop listening', { songs: [], pres: [], media: [], svc: [] }).map(c => [c.do, c.on]), [['listen', false]]);
});
t('requests in plain words are read without a model (v2.11.0)', () => {
  const C = require('../public/commands.js'), T = l => l.map((title, i) => ({ id: i + 1, title })), lib = { songs: T(['All Hail Morning', 'Silver Jar', 'Taste and Sing', 'Holy Holy', 'Holy Light', 'Grace']), pres: T(['Welcome']), media: [{ id: 1, name: 'Ocean waves' }], svc: T(['Welcome', 'Silver Jar', 'Holy Holy']) };
  const p = q => C.parse(q, lib).map(({ said, ask, ...x }) => JSON.stringify(x, (k, v) => k === 'sure' ? undefined : v).replace(/"/g, '')).join(' + ');
  for (const [q, want] of Object.entries({
    'add all hail morning and silver jar to the service. can you add Jeremiah 29:11 as well': '{do:add,items:[{name:all hail morning},{name:silver jar}]} + {do:add,items:[{ref:Jeremiah 29:11}]}',
    'please add taste and sing, holy holy and grace': '{do:add,items:[{name:taste and sing},{name:holy holy},{name:grace}]}',
    'add first Corinthians thirteen, verses four to seven': '{do:add,items:[{ref:1 Corinthians 13:4-7}]}',
    'remove silver jar and the third song from the service': '{do:remove,items:[{name:silver jar},{nth:3,kind:song}]}',
    'take off silver jar and put in psalm 23 instead': '{do:remove,items:[{name:silver jar}]} + {do:add,items:[{ref:Psalm 23}]}',
    'move holy holy to the top': '{do:move,a:{name:holy holy},at:start}', 'add psalm 23 after silver jar': '{do:add,items:[{ref:Psalm 23}],after:{name:silver jar}}',
    'set the metronome to seventy two and tell the band to slow down': '{do:metro,bpm:72} + {do:message,text:Slow down,all:false}',
    'tell the band to repeat the chorus and go to the bridge': '{do:message,text:Repeat the chorus and go to the bridge,all:false}',
    'go to the chorus': '{do:section,name:chorus}', 'black screen': '{do:screen,to:black}', 'the screen is black': '{do:check,about:screen}', 'clear the screen': '{do:screen,to:clear}', 'clear the service': '{do:clear}',
    'why can\'t the phones connect?': '{do:check,about:phones}', 'add three songs about grace': '{do:addTheme,n:3,about:grace}', 'change silver jar to the key of G': '{do:key,item:{name:silver jar},key:G}', 'find Bright Morning online and add it to the service': '{do:web,item:{name:Bright Morning}} + {do:add,items:[{it:true}]}',
    'label all my songs and sort them by theme': '{do:themes}', 'don\'t add grace': '{do:leave}', 'how do i add a song to the service?': '{do:}', 'can I remove a slide?': '{do:}', 'write a poem about sheep': '{do:}', 'delete grace from the library': '{do:refuse,why:delete}',
  })) assert.strictEqual(p(q), want, q);
  // v2.11.1: days and services, typing mistakes, loose wording. The day of the test is Tuesday 29 December 2026
  const L2 = { ...lib, now: new Date(2026, 11, 29, 15), services: [{ name: 'Youth service', day: '2027-01-08' }] }, p2 = q => C.parse(q, L2).map(({ said, ask, make, ...x }) => JSON.stringify(x, (k, v) => k === 'sure' ? undefined : v).replace(/"/g, '')).join(' + ');
  for (const [q, want] of Object.entries({
    'dd all morning and silver jar to a new service happening on 4th jan. can you add Jeremiah 29:11 as well': '{do:service,fresh:true,day:2027-01-04} + {do:add,items:[{name:all morning},{name:silver jar}]} + {do:add,items:[{ref:Jeremiah 29:11}]}',
    'make a service for next sunday with silver jar and psalm 23': '{do:service,fresh:true,day:2027-01-03} + {do:add,items:[{name:silver jar},{ref:Psalm 23}]}', 'add silver jar to the youth service': '{do:service,name:Youth service} + {do:add,items:[{name:silver jar}]}',
    'plan a service about grace for the 11th': '{do:service,day:2027-01-11} + {do:addTheme,n:4,about:grace}', 'open the service on 3/1': '{do:service,day:2027-01-03}', 'what\'s in sunday\'s service?': '{do:service,day:2027-01-03} + {do:tell,about:service}',
    'delete the youth service': '{do:refuse,why:service}', 'how do i make a new service?': '{do:}', 'tell the band rehearsal is on sunday': '{do:message,text:Rehearsal is on sunday,all:false}', 'make a service about grace': '{do:addTheme,n:4,about:grace}',
    'remvoe silver jar': '{do:remove,items:[{name:silver jar}]}', 'set the metrnome to 72': '{do:metro,bpm:72}', 'we won\'t be doing silver jar': '{do:remove,items:[{name:silver jar}]}', 'not silver jar but taste and sing': '{do:remove,items:[{name:silver jar}]} + {do:add,items:[{name:taste and sing}]}',
    'let\'s do taste and sing instead of silver jar': '{do:replace,a:{name:silver jar},items:[{name:taste and sing}]}', 'could we maybe have taste and sing before the sermon': '{do:add,items:[{name:taste and sing}],before:{name:the sermon}}',
    'the drummer thinks 68 would be better': '{do:maybe,options:[{do:metro,bpm:68}]}', 'people need to see psalm 23 now': '{do:maybe,options:[{do:live,item:{ref:Psalm 23}},{do:add,items:[{ref:Psalm 23}]}]}', 'the weather is nice': '{do:}',
  })) assert.strictEqual(p2(q), want, q);
  for (const [q, want] of Object.entries({   // v2.11.2: a list for any occasion
    'what if I have something on 4th january. add silver jar and psalm 23 to it': '{do:service,day:2027-01-04} + {do:add,items:[{name:silver jar},{ref:Psalm 23}]}', 'add silver jar to the 4th of january': '{do:service,day:2027-01-04} + {do:add,items:[{name:silver jar}]}', 'we have a youth camp on 8 jan, add silver jar': '{do:service,day:2027-01-08,name:Youth camp} + {do:add,items:[{name:silver jar}]}',
    'add silver jar to the wedding': '{do:service,name:Wedding} + {do:add,items:[{name:silver jar}]}', 'create an event on 4 jan called New Year Dinner': '{do:service,fresh:true,day:2027-01-04,name:New Year Dinner}', 'add come to the party': '{do:add,items:[{name:come to the party}]}',
  })) assert.strictEqual(p2(q), want, q);
  assert.deepStrictEqual(['4 january', 'jan 4th 2028', 'sunday the 3rd of january', 'tomorrow', '29 dec', 'christmas eve', '31 feb', 'tuesday', 'next tuesday'].map(x => C.day(x, L2.now)), ['2027-01-04', '2028-01-04', '2027-01-03', '2026-12-30', '2026-12-29', '2027-12-24', '', '2026-12-29', '2027-01-05']);
  const m = (q, by) => { const r = C.match(q, lib.songs, by); return r.hit ? r.hit.title : r.some.map(x => x.title).join('/'); };
  assert.deepStrictEqual(['silvr jar', 'holy', 'taste & sing', 'silverjar', 'something else'].map(x => m(x)), ['Silver Jar', 'Holy Holy/Holy Light', 'Taste and Sing', 'Silver Jar', '']);
});
t('several steps in one request, other services and groups of items (v3.1.0)', () => {
  const C = require('../public/commands.js'), T = l => l.map((title, i) => ({ id: i + 1, title })), lib = { songs: T(['Holy Light', 'Silver Jar', 'Morning Road', 'River Stone', 'Taste and Sing']), pres: T(['Notices']), media: [], svc: T(['Holy Light', 'Silver Jar', 'Notices']), now: new Date(2026, 11, 30, 12), services: [{ name: 'Sunday service', day: '2026-12-27' }, { name: 'Youth service', day: '2027-01-08' }] };
  const p = q => C.parse(q, lib).map(({ said, ask, make, ...x }) => JSON.stringify(x, (k, v) => k === 'sure' ? undefined : v).replace(/"/g, '')).join(' + ');
  for (const [q, want] of Object.entries({
    'build Sunday\'s service from last week\'s and swap the second song': '{do:service,from:{week:true},day:2027-01-03} + {do:replace,a:{nth:2,kind:song},items:[]}',
    'copy last Sunday\'s service to 10 January, then remove the last two songs and tell the band the list has changed': '{do:service,from:{day:2026-12-27},day:2027-01-10} + {do:remove,items:[{nth:-2,kind:song},{nth:-1,kind:song}]} + {do:message,text:The list has changed,all:false}',
    'use last week\'s service for this Sunday but replace Silver Jar with Morning Road': '{do:service,from:{week:true},day:2027-01-03} + {do:replace,a:{name:Silver Jar},items:[{name:Morning Road}]}',
    'same as last week but without Notices': '{do:service,from:{week:true}} + {do:remove,items:[{name:Notices}]}', 'do the same songs as last Sunday': '{do:service,from:{day:2026-12-27}}', 'duplicate this service for next Sunday': '{do:service,from:{now:true},day:2027-01-03}',
    'open last week\'s service': '{do:service,from:{week:true},open:true}', 'what did we sing last week?': '{do:tell,about:then,from:{week:true}}', 'add last week\'s songs to this service': '{do:addFrom,from:{week:true},kind:song}',
    'plan Sunday with Holy Light in G, Silver Jar at 72 bpm and John 3:16': '{do:service,day:2027-01-03} + {do:add,items:[{name:Holy Light,key:G},{name:Silver Jar,bpm:72},{ref:John 3:16}]}',
    'add Morning Road and River Stone, then put them after Holy Light and change them to G': '{do:add,items:[{name:Morning Road},{name:River Stone}]} + {do:move,items:[{it:true,all:true}],after:{name:Holy Light}} + {do:key,items:[{it:true,all:true}],key:G}',
    'add three songs about grace, a welcome slide and John 3:16': '{do:add,items:[{about:grace,n:3},{welcome:true},{ref:John 3:16}]}', 'add three songs about grace and truth': '{do:addTheme,n:3,about:grace and truth}',
    'give the speaker 5 more minutes': '{do:talk,add:5}', 'add two minutes to the speaker\'s timer': '{do:talk,add:2}', 'take 3 minutes off the timer': '{do:talk,add:-3}', 'finish the speaker\'s timer at 11:30': '{do:talk,until:11:30}', 'give the speaker 20 minutes': '{do:talk,mins:20,on:true}',
    'add John 3:16 after the second song and a countdown of 5 minutes at the start': '{do:add,items:[{ref:John 3:16}],after:{nth:2,kind:song}} + {do:add,items:[{timer:5,until:}],at:start}',
    'swap the first two songs': '{do:swap,a:{nth:1,kind:song},b:{nth:2,kind:song}}', 'remove the first and third songs': '{do:remove,items:[{nth:1,kind:song},{nth:3,kind:song}]}', 'remove everything after Notices': '{do:remove,items:[{all:true,kind:,after:{name:Notices}}]}',
    'take every song down a tone': '{do:key,items:[{all:true,kind:song}],by:-2}', 'transpose Silver Jar up 2': '{do:key,item:{name:Silver Jar},by:2}', 'move Silver Jar up 2': '{do:move,a:{name:Silver Jar},by:-2}', 'replace the second song with something about hope': '{do:replace,a:{nth:2,kind:song},items:[{about:hope,n:1}]}',
    'add Morning Road, set its tempo to 72 and make it second': '{do:add,items:[{name:Morning Road}]} + {do:tempo,item:{it:true},bpm:72} + {do:move,a:{it:true},at:2}', 'make Silver Jar the opening song and end with Holy Light': '{do:move,a:{name:Silver Jar},at:start} + {do:move,a:{name:Holy Light},at:end}',
    'add a note to Silver Jar: start softly': '{do:note,item:{name:Silver Jar},text:Start softly}', 'rename this service to Carols and move it to 24 December': '{do:rename,name:Carols} + {do:redate,day:2027-12-24}', 'reverse the order of the service': '{do:reverse}',
    'loop the section': '{do:loop,on:true}', 'stop looping': '{do:loop,on:false}', 'count the band in': '{do:countin}', 'take the band up a tone': '{do:bandkey,by:2}', 'take the band back to the original key': '{do:bandkey,home:true}', 'set the metronome to 72 and start it': '{do:metro,bpm:72} + {do:metro,on:true}', 'tell the band we start in 5 minutes and start a 5 minute countdown': '{do:message,text:We start in 5 minutes,all:false} + {do:countdown,mins:5,until:}', 'undo the last two things': '{do:undo,n:2}',
    'put the first song in D and the second in G': '{do:key,items:[{nth:1,kind:song,key:D},{nth:2,kind:song}],key:G}', 'remove Silver Jar and put Morning Road in its place': '{do:replace,a:{name:Silver Jar},items:[{name:Morning Road}]}', 'remove all the songs except Holy Light': '{do:remove,items:[{all:true,kind:song,but:[{name:Holy Light}]}]}',
    'move the second song after Notices and the first one to the end': '{do:move,a:{nth:2,kind:song},after:{name:Notices}} + {do:move,a:{nth:1,kind:},at:end}', 'copy the youth service to 15 January and call it Youth night': '{do:service,from:{name:Youth service},day:2027-01-15} + {do:rename,name:Youth night}', 'add Holy Light twice': '{do:add,items:[{name:Holy Light},{name:Holy Light}]}',
    'next slide': '{do:slide,by:1}', 'next song': '{do:item,by:1}', 'how do i copy a service?': '{do:}', 'can I open last week\'s service?': '{do:}', 'tell the band we will do the same as last week': '{do:message,text:We will do the same as last week,all:false}', 'add taste and sing': '{do:add,items:[{name:taste and sing}]}',
  })) assert.strictEqual(p(q), want, q);
});
t('Apple’s model may only name actions from the list, about things that were said (v2.11.0)', () => {
  const { planned } = require('../lib/localllm.js'), l = a => JSON.stringify({ actions: a });
  assert.deepStrictEqual(planned(l([{ do: 'add_to_service', what: 'Silver Jar' }, { do: 'add_to_service', what: 'Invented Song' }, { do: 'delete_library', what: 'silver' }, { do: 'none', what: '' }, { do: 'black_screen', what: '' }]), 'could we have silver jar'), [{ do: 'add_to_service', what: 'Silver Jar' }, { do: 'black_screen', what: '' }]);
  assert.deepStrictEqual(planned('sorry', 'x'), []);
});
t('themes are suggested from the words, and help is found in the guide without a model (v2.11.0)', () => {
  const T = require('../public/themes.js'), g = require('../lib/gemini.js');
  assert.deepStrictEqual(T.suggest({ title: 'At the Manger', body: '{c: Verse 1}\n[G]Bethlehem is quiet\nthe manger holds a newborn' }).slice(0, 1), ['Christmas']); assert.deepStrictEqual(T.suggest({ title: 'La', body: 'la la la' }), []);
  assert.strictEqual(T.named('the blood'), 'Cross'); assert.strictEqual(T.named('easter'), 'Resurrection'); assert.strictEqual(T.named('sheep'), ''); assert.deepStrictEqual(['something for a funeral', 'songs for a wedding', 'my friend is in hospital', 'new year'].map(q => Object.keys(T.meant(q)).sort().join()), ['Heaven,Hope', 'Love of God', 'Healing', 'Faithfulness']);
  const h = q => (g.help(q)[0] || {}).text || ''; assert.ok(/QR code/.test(h('how do musicians join with the QR code?'))); assert.ok(/speaker/i.test(h('where is the speaker\'s timer?'))); assert.strictEqual(h('zebra'), ''); assert.ok(/Aa Text/.test(h('how do I make the words bigger?')) && /Metronome/.test(h('can the drummer have a click?')));   // v2.15.2: words people use
});
t('Song search: results are read from the search page, video and social pages skipped (v0.17)', () => {
  const w = require('../lib/webimport.js'), html = '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.chordsite.com%2Famazing-grace&amp;rut=abc">Amazing Grace <b>Chords</b> &amp; Lyrics</a><a class="result__a" href="https://www.youtube.com/watch?v=1">video</a><a class="result__a" href="https://max.com/song">max</a><a class="result__a" href="https://www.chordsite.com/amazing-grace">dup</a>';
  assert.deepStrictEqual(w.parseResults(html).map(r => r.site + ' ' + r.title), ['chordsite.com Amazing Grace Chords & Lyrics', 'max.com max']);
});
t('Slide editor fonts: copies kept by several Office apps are sent once (v2.5.2)', () => {
  const f = (file, style) => ({ file, at: 0, family: 'Arial', style, full: 'Arial' + (style === 'Regular' ? '' : ' ' + style) });
  const all = ['word/', 'excel/', 'system/'].flatMap(d => [f(d + 'a.ttf', 'Regular'), f(d + 'b.ttf', 'Bold')]);
  assert.deepStrictEqual(require('../lib/deckfonts.js').pick(all, ['Arial'], '').map(x => x.key), ['word/a.ttf', 'word/b.ttf']);
});
t('changing only the words keeps every chord over its word (v2.10.3)', () => {
  const v = '[G]Morning is [D]here\n[C] [D]\nLight on the [Em]hill\n\nlast', b = C.bare(v); assert.strictEqual(b, 'Morning is here\nLight on the hill\n\nlast'); assert.strictEqual(C.reword(v, b), v);
  assert.strictEqual(C.reword(v, 'A morning is here\nLight on the hill\n\nlast'), 'A [G]morning is [D]here\n[C] [D]\nLight on the [Em]hill\n\nlast');
  assert.strictEqual(C.reword(v, 'Morning is here\nnew line\nLight on that high hill\n\nlast'), '[G]Morning is [D]here\n[C] [D]\nnew line\nLight on that high [Em]hill\n\nlast'.replace('new line\nLight on that high [Em]hill', 'new [Em]line\nLight on that high hill'));
  assert.strictEqual(C.reword(v, 'Evening is near\nLight on the hill'), '[G]Evening is [D]near\n[C] [D]\nLight on the [Em]hill'); assert.strictEqual(C.reword('[G]ab[D]cd', 'abcd ef'), '[G]ab[D]cd ef'); assert.strictEqual(C.reword('one [G]', 'two'), 'two[G]');
});
t('SongSelect PDF: words past the column edge, shared headings, medley notes and the last chords (v2.6.0)', () => {
  const { pageToText } = require('../lib/pdf.js'), i = (s, x, y, w, h = 9) => ({ s, x, y, w, h });
  // left column: a verse whose last word ends in "ending"; the word sits further right than any heading
  const a = pageToText([i('VERSE 1', 40, 700, 34), i('G', 40, 686, 6), i('Em', 200, 686, 14), i('We walk un -', 40, 676, 158), i('ending', 200, 676, 29),
    i('CHORUS / BRIDGE', 310, 700, 79), i('C', 310, 686, 6), i('Here ____ we go', 310, 676, 70),
    i('VERSE 2', 310, 640, 34), i('D', 330, 626, 7), i('A', 383, 626, 6), i('(To "Another Song" 1234567)', 430, 627, 114), i('So ', 310, 616, 15), i('morning', 330, 616, 40), i('is', 372, 616, 7), i('near', 383, 616, 20),
    i('ENDING', 310, 580, 30), i('| Am | C2(no3) |', 310, 566, 80), i('CCLI Song # 1234567', 320, 548, 88, 7)]);
  assert.ok(/We walk un\[Em\]ending/.test(a) && !/^ending$/m.test(a), a);
  assert.ok(/^CHORUS \/ BRIDGE$/m.test(a) && /\[C\]Here we go/.test(a), a);
  assert.ok(/So \[D\]morning is \[A\]near/.test(a) && !/Another Song/.test(a), a);
  assert.ok(/^\[Am\] \[C2\(no3\)\]$/m.test(a), a);
  { const s = C.fromSongSelect('Harbour Hymn\r\n\r\nVerse 1\r\nMorning on the wall\r\n\r\nChorus\r\nSing it over\r\n\r\nAda Example | Bo Sample\r\nCCLI Song # 1234567\r\n© 2020 Example Music\r\n', 't.txt'); assert.deepStrictEqual([s.title, s.author, s.ccli], ['Harbour Hymn', 'Ada Example, Bo Sample', '1234567']); assert.ok(!/Ada|2020/.test(s.body)); }   // a lyrics file
  { const b = '{c: Verse 1}\na\nb\nc\nd\n\n{c: Chorus}\ne\nf\ng\nh\n\n{c: Verse 2}\ni\nj', at = (n, m, has = () => true) => { const sl = C.live(b, n); return sl.map((x, i) => (C.slideBg(sl, i, m, has) || {}).bg || 0).join(''); };   // a background on one slide goes on until the next
    assert.strictEqual(at(2, { 'Chorus|0|2': 7 }), '000077'); assert.strictEqual(at(4, { 'Chorus|0|2': 7 }), '0077'); assert.strictEqual(at(2, { 'Verse 1|0|0': 3, 'Chorus|0|0': 7 }), '033777'); assert.strictEqual(at(2, { 'Verse 1|0|0': 3, 'Chorus|0|0': 7 }, x => x !== 7), '033333'); }
  assert.ok(/\{c: Chorus \/ Bridge\}[^]*\{c: Ending\}/.test(C.fromSongSelect('T\nX\nKey - G\n' + a, 't.pdf').body));
});
t('Whole-song text and OpenLP export keep every section, chord and slide break (v2.6.0)', () => {
  const body = '{c: Intro}\n[G] [C]\n\n{c: Verse 1}\nOne [G]line & <two>\nnext\n\nnew [D/F#]slide\n\n{c: Chorus}\nLa [C]la\n\n{c: Bridge}\n[A]\nx\n\n{c: Chorus}\nLa [C]la', s = C.parseSections(body);
  assert.deepStrictEqual(C.fromWhole(C.toWhole(s)), s);
  assert.ok(C.toWhole(s).startsWith('[Intro]\n[G] [C]\n\n[Verse 1]\n'));
  const ex = require('../lib/export.js'), song = { title: 'A & B', author: 'X, Y', key: 'G', tempo: '72', timesig: '4/4', tags: 'one, two', ccli: '123', body }, back = C.fromOpenLyrics(ex.openLyrics(song), 'x.xml');
  assert.deepStrictEqual(back, { ...song, body: body.replace(/\{c: (Intro|Chorus|Bridge)\}/g, '{c: $1 1}') });   // OpenLP numbers every section
  assert.ok(/<verseOrder>i1 v1 c1 b1 c1<\/verseOrder>/.test(ex.openLyrics(song)));
  assert.ok(ex.csv([song]).startsWith('\ufeffTitle,') && ex.csv([{ title: 'a "b", c', body: '' }]).includes('"a ""b"", c"'));
});
t('a second language: under each line, matched by slide, heading or order, and kept when edited (v2.9)', () => {
  const { C } = require('../lib/pdf'), secs = [{ label: 'Verse 1', text: '[G]one\ntwo\n\nthree\nfour', second: '一\n二\n\n-\n四' }, { label: 'Chorus', text: '[G] [C]\nla' }], body = C.fromSections(secs), back = C.parseSections(body);
  assert.strictEqual(C.fromSections(back), body); assert.strictEqual(back[0].second, '一\n二\n\n-\n四'); assert.ok(!('second' in back[1])); assert.ok(!/tr:/.test(C.toWhole(back)));
  const sl = C.slides(body, 2); assert.strictEqual(JSON.stringify(sl.map(s => s.two || 0)), '[[["一"],["二"]],[[],["四"]],0]'); assert.strictEqual(sl[0].lines.length, 2);
  assert.ok(/one<\/div><div class="ln l2">一</.test(C.html(sl[0], 0, false, false, '', true)) && !/一/.test(C.html(sl[0], 0, false)));
  const give = t => C.giveSecond(secs.map(({ label, text }) => ({ label, text })), t).map(x => x.second).join('/');
  assert.strictEqual(give('[Chorus]\n啦\n\n[Verse 1]\n一'), '一/啦'); assert.strictEqual(give('[主歌]\n一\n\n[副歌]\n啦'), '一/啦'); assert.strictEqual(give('一\n二\n\n三\n\n啦'), '一\n二\n\n三/啦');
  assert.ok(/\{tr: 二\}/.test(C.arrange(body, ['Chorus', 'Verse 1']))); assert.strictEqual(C.matchSlide(body, '四'), 2);
  const ol = C.fromOpenLyrics('<song><properties><titles><title>T</title></titles></properties><lyrics><verse name="v1" lang="en"><lines>one<br/>two</lines></verse><verse name="v1" lang="zh"><lines>一<br/>二</lines></verse></lyrics></song>', 'a.xml'); assert.strictEqual(C.parseSections(ol.body)[0].second, '一\n二');
});
t('two Bible versions share a slide, and a long passage is cut in both alike (v2.9)', () => {
  const { slides } = require('../lib/bible'), vs = n => t => [1, 2].map(v => ({ chapter: 3, verse: v, text: t.repeat(n) })), a = slides('John', 'EN', vs(1)('words '), 'auto', true, { ver: 'ZH', vs: vs(1)('句子') });
  assert.strictEqual(a.length, 1); assert.strictEqual(a[0].text, '¹ words ² words\n\n¹ 句子 ² 句子\n\n— John 3:1–2 (EN / ZH)');
  const long = slides('John', 'EN', vs(90)('words ').slice(0, 1), 'auto', true, { ver: 'ZH', vs: vs(90)('句子').slice(0, 1) }); assert.ok(long.length > 1 && long.every(s => /words/.test(s.text) && /句子/.test(s.text)));
});
{ const p = (async () => {
  const { translate, syllables } = require('../lib/translate'), db = c => ({ setGet: (k, d) => c[k] || d }), G = db({ gemini: { key: 'x' } }), asked = [];
  assert.deepStrictEqual(['Morning is here and we sing to you', 'amazing grace', '早晨来到', 'Pagi tiba'].map(syllables), [9, 4, 4, 4]);
  const song = { title: 'T', lang: 'zh', sections: [{ label: 'Verse 1', lines: ['Morning is here', 'Hills shine'] }, { label: 'Chorus', lines: ['Hills shine'] }] }, answers = ['1. (4) 早晨来到\n2. Still English', '1. 山光（2）'];
  const r = await translate(G, song, { gemini: async q => { asked.push(q.text); return { by: 'Gemini', text: answers.shift() }; } });
  assert.deepStrictEqual(r, { sections: [['早晨来到', '山光'], ['山光']], by: 'Gemini', off: 0 }); assert.strictEqual(asked.length, 2); assert.ok(/1\. \(2\) Hills shine/.test(asked[1]));   // the count is taken off, English is refused, and a repeated line is asked for once
  assert.ok(/lines missing/.test((await translate(G, song, { gemini: async () => ({ text: 'Sorry, no.' }) })).error)); assert.ok(/no words/.test((await translate(G, { lang: 'zh', sections: [] })).error)); assert.ok(/Choose a language/.test((await translate(G, { ...song, lang: 'xx' })).error));
  assert.ok(/not know this language/.test((await translate(db({ llm: { model: 'apple' } }), { ...song, lang: 'ta' }, { local: async () => { throw Error('asked'); } })).error));
  n++; console.log('  ok  translation: fits the tune, refuses a bad draft (v2.9.1)');
  const M = require('../lib/meaning'), rows = [['Anchor', '70', 'When the storm is raging\nYou are my anchor, I will trust you', 'Kaulah sauhku dalam badai'], ['The Tree', '68', 'They nailed him to the cross, thorns upon his head\nCrucified for sinners', ''], ['Shout', '132', 'Hallelujah, sing to the Lord\nShout and dance and praise', ''], ['Falling Chains', '76', 'My chains are gone and I am free\nGrace has set me free', '']].map(([title, tempo, b, more], id) => ({ id, title, tempo, more, author: '', tags: '', key: 'G', body: '{c: Verse 1}\n[G]' + b })), X = M.index(rows), like = q => { const w = M.read(q); return M.worth(w) ? X.find(w).map(s => rows[s.id].title).join() : '-'; };
  assert.deepStrictEqual(['slow songs about trusting God in a storm', 'something for good friday', 'fast praise song', 'the one where chains fall off', 'badai sauh', 'xyzzy blorb', 'cha'].map(like), ['Anchor', 'The Tree', 'Shout', 'Falling Chains', 'Anchor', '', '-']);
  let sent = ''; const got = await M.ask('my shackles are gone', async p => { sent = p.system + p.text; return { text: 'Here: {"themes":["Grace","Nonsense"],"words":["chains","God"]}', by: 'X' }; }); assert.deepStrictEqual(Object.keys(got.want.themes), ['Grace']); assert.ok(X.find(got.want)[0].id === 3 && !/Falling Chains/.test(sent)); assert.ok((await M.ask('x', async () => ({ text: 'Sorry' }))).error); n++; console.log('  ok  songs close in meaning are found without AI, and an AI is only told the request (v2.15)');
  const W = require('../lib/webimport').wordsIn, page = l => '<nav>Home page here</nav><h1>Song</h1>' + l.map(x => `<p>${x}</p>`).join('') + '<footer>© all rights</footer>';
  assert.strictEqual(W(page(['Verse 1', 'Morning light', 'Pagi yang cerah', 'On the sea', 'Di atas laut', 'Chorus', 'G C', 'Kasih yang besar', 'Tiada akhirnya']), 'ms', 'Morning light\nOn the sea'), 'Pagi yang cerah\nDi atas laut\n\nKasih yang besar\nTiada akhirnya');
  assert.strictEqual(W(page(['Morning light', '晨光照耀', 'On the sea', '在海面上', '副歌', '大爱无边', '永不止息']), 'zh'), '晨光照耀\n在海面上\n\n大爱无边\n永不止息'); assert.strictEqual(W(page(['Morning light', 'On the sea']), 'ms', 'Morning light\nOn the sea'), ''); n++; console.log('  ok  the words in another language are taken out of a page that has both (v2.15)');
})().catch(e => { console.error('FAIL  translation\n      ' + e.message); process.exitCode = 1; }); pending.push(p); }
{ const p = (async () => {
  const ex = require('../lib/export.js'), read = require('../lib/pdf.js'), one = { t: 'song', title: 'Morning', key: 'G', tempo: '72', order: 'V1 C×2', note: 'keys only' };
  const a = await ex.sheet({ name: 'Sunday', day: '2030-01-06', items: [{ t: 'head', title: 'Worship' }, one, { t: 'timer', title: 'Starts in', mins: 5 }] }), text = await read(a.data); for (const w of ['Sunday, 6 January 2030', 'WORSHIP', 'Morning', 'Key G · 72 BPM', 'keys only', 'Countdown 5 min']) assert.ok(text.includes(w), w + ' in ' + text);
  assert.strictEqual(a.pages, 1); assert.strictEqual((await ex.sheet({ name: 'Busy', items: Array(22).fill(one) })).pages, 1); assert.ok((await ex.sheet({ name: 'Long', items: Array(60).fill(one) })).pages > 1);
  n++; console.log('  ok  run sheet: one page, with keys, order and notes (v2.9)');
})().catch(e => { console.error('FAIL  run sheet\n      ' + e.message); process.exitCode = 1; }); pending.push(p); }
{ const p = (async () => {
  const pdf = await require('../lib/export.js').pdf([{ title: 'First', body: '{c: Verse 1}\nHello [G]there my [C]friend' }, { title: 'Second', body: Array(30).fill('{c: Verse}\na\nb\nc\nd').join('\n\n') }]);
  const text = await require('../lib/pdf.js')(pdf.data); assert.ok(/First/.test(text) && /Hello \[G\]there my \[C\]friend/.test(text) && /Second/.test(text), text); assert.strictEqual(pdf.missing, 0);
  n++; console.log('  ok  PDF export can be read back, chords in place (v2.6.0)');
})().catch(e => { console.error('FAIL  PDF export\n      ' + e.message); process.exitCode = 1; }); pending.push(p); }
try {   // the music director's voice: a small fixed list, and nothing when it is not sure
  const { understand } = require('../server/voice'), P = require('../public/chords.js') && (globalThis.Chords || require('../lib/pdf').C), at = { parts: P.parts('{c: Verse 1}\n[E]a [A]b\n\n{c: Verse 2}\n[E]a\n\n{c: Pre-Chorus}\n[A]x\n\n{c: Chorus}\n[B]c\n\n{c: Bridge}\n[A]d\n\n{c: Tag}\n[A]d'), now: 'Verse 1', sung: ['Verse 1'], key: 'E', songs: [{ k: 'a', title: 'Goodness of God' }, { k: 'b', title: 'Great Are You Lord' }], later: true };
  const says = t => { const p = understand(t, at); return !p ? '' : p.do === 'cue' ? p.tok + (p.now ? '!' : '') : p.do === 'chords' ? p.list.join(' ') : p.do === 'swap' ? p.from + '>' + p.to : p.do === 'step' ? p.d : p.t || p.k || p.do + (p.on === undefined ? '' : p.on); };
  for (const [t, want] of [['Score us again.', 'Chorus'], ['Go to verse 2.', 'Verse 2'], ['verse to', 'Verse 2'], ['Chorus now', 'Chorus!'], ['take it to the bridge', 'Bridge'], ['Target', 'Tag'], ['Tar it.', 'Tag'], ['free chorus', 'Pre-Chorus'], ['again', 'Verse 1'], ['next', 1], ['go back', -1], ['6 minor.', 'C#m'], ['one five six minor four', 'E B C#m A'], ['E over G sharp', 'E/G#'], ['Change 4 to 6 minor.', 'A>C#m'], ['slow down', 'Slow down'], ['softer', 'Lower'], ['stop the metronome', 'metrofalse'], ['original chords', 'chart'], ['undo', 'undo'], ["let's go to Goodness of God", 'a'], ['four to six minor', 'A>C#m'], ['4 to 2 minima.', 'A>F#m'], ['For', 'A'], ['quiet', 'Lower'], ['from the top', 'Verse 1'], ['back to verse', 'Verse 2'], ['. to.', ''], ['verse 5', ''], ['what a lovely day', ''], ['so I was thinking about the chorus yesterday', ''], ['', '']]) assert.strictEqual(says(t), want, t);
  const { best } = require('../server/voice'), two = l => { const p = best(l, at); return !p ? '' : p.tok || (p.do === 'swap' ? p.from + '>' + p.to : p.list ? p.list.join(' ') : p.t || p.do); };   // two recognisers, each with what it heard
  for (const [l, want] of [[[['V', 3], ['verse', 2.5]], 'Verse 2'], [[['B', 3], ['bridge', 2.5]], 'Bridge'], [[['Last chor', 3]], 'Chorus'], [[['Four to 2 minor', 3], ['two minor', 2.5], ['2 minor', .8], ['. to.', 1]], 'A>F#m'], [[['D do.', 3], ['undo', 2.5]], 'undo'], [[['L.', 3], ['to.', 1]], ''], [[], ''], [[['First two.', 3], ['+2', 2.5]], 'Verse 2'], [[['Th 2.', 3], ['2', 2.5]], 'Verse 2'], [[['2.', 3], ['first two', .8]], 'Verse 2'], [[['First 3.', 3]], 'E G#m'], [[['2.', 3]], 'F#m'], [[['One two', 3], ['one two', 2.5]], 'E F#m']]) assert.strictEqual(two(l), want, JSON.stringify(l));
  {   // v3.5: keys, loops, count-in, twice, answers; and ordinary talk does nothing
    const at2 = { ...at, now: 'Chorus', sung: ['Chorus', 'Verse 1'], names: [{ k: 'x', name: 'Drums' }], songs: [], library: [] }, v = t => { const p = understand(t, at2); return p ? [p.do, p.by, p.to, p.home && 'home', p.tok, p.on, p.loop && 'loop', p.times, p.t, p.text].filter(x => x !== undefined && x !== '').join(' ') : ''; };
    for (const [t, want] of [['take it up a tone', 'key 2'], ['up a key', 'key 1'], ['down a half step', 'key -1'], ['key of B flat', 'key Bb'], ['original key', 'key home'], ['stay in this key', 'key'], ['loop this', 'loop true'], ['keep going', 'loop true'], ['loop the chorus', 'loop true'], ['loop the bridge', 'cue Bridge loop'], ['move on', 'loop false'], ['count us in', 'countin'], ['chorus twice', 'cue Chorus 2'], ['bridge three times', 'cue Bridge 3'], ['take us back to the bridge', 'cue Bridge'], ['one last chorus', 'cue Chorus'], ['tell the drummer yes', 'answer Yes'], ['strip it back', 'say Lower'], ['full band', 'say Higher'], ['too fast', 'say Slow down'], ['the key to life is love', ''], ['God is good all the time', ''], ['count your blessings', ''], ['we lift our hands', '']]) assert.strictEqual(v(t), want, t);
  }
  n++; console.log('  ok  the music director’s voice: sections, chords, songs and short messages, and nothing for other talk (v2.12.3)');
} catch (e) { console.error('FAIL  the music director’s voice\n      ' + e.message); process.exitCode = 1; }
try {   // songs asked for aloud (public/spoken.js): AI control on the computer and the music director's button share it
  const S = require('../public/spoken'), { understand } = require('../server/voice'), l = ['All Hail King Jesus', 'Alabaster Jar', 'Still Waters', 'Holy Light', 'Firm Anchor'].map(title => ({ title })), w = t => { const r = S.wish(t, l); return !r ? '' : r.do + (r.it ? ' it' : r.hit ? ' ' + r.hit.title : '') + (r.sure ? '' : '?'); };
  for (const [t, want] of [['can we do all hail king jesus', 'show All Hail King Jesus'], ['eh can we do all hell king jesus lah', 'show All Hail King Jesus'], ['can you put up a la baster jar please', 'show Alabaster Jar'], ['can add firm anchor to the service or not', 'add Firm Anchor'], ['add this song', 'add it'], ['put this song up please', 'show it'], ['next song', 'next'], ['he is the king of kings', ''], ['the water was still that night', ''], ['can we all stand', ''], ['good morning church', ''], ['we can sing because the waters are still', ''], ['we can sing because of the holy light', ''], ['we can sing when the still waters rise', '']]) assert.strictEqual(w(t), want, t);
  const at = { parts: (globalThis.Chords || require('../lib/pdf').C).parts('{c: Verse 1}\n[E]a\n\n{c: Verse 2}\n[E]a\n\n{c: Bridge}\n[A]d'), now: 'Verse 1', sung: [], key: 'E', songs: [{ k: 'a', title: 'Silver Road' }], library: [{ id: 7, title: 'Still Waters' }, { id: 8, title: 'The Bridge' }], later: true }, v = t => { const p = understand(t, at); return !p ? '' : p.do + ' ' + (p.k || p.id || p.tok || p.d || ''); };
  for (const [t, want] of [['can we do silver road', 'song a'], ['still waters lah', 'song 7'], ['next song', 'hop 1'], ['can we do the bridge', 'cue Bridge'], ['can we do verse two or not', 'cue Verse 2'], ['what a lovely day', '']]) assert.strictEqual(v(t), want, t);
  n++; console.log('  ok  songs asked for aloud, with accents and Singlish, and ordinary talk left alone (v2.15.3)');
} catch (e) { console.error('FAIL  songs asked for aloud\n      ' + e.message); process.exitCode = 1; }
Promise.all(pending).then(() => console.log(n + ' checks passed' + (process.exitCode ? ' (with failures)' : '')));
