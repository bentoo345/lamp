// Quick checks that need no installs: node test/smoke.js  (or: npm test)
const assert = require('assert');
global.window = {};
require('../public/chords.js');
const C = window.Chords, P = require('../pdf.js'), B = require('../bible.js');
let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };

t('pasted chord chart becomes ChordPro', () => {
  const r = C.parseImport('CHORUS\nA        E\nBless the Lord O my soul\n', 'x.txt');
  assert.strictEqual(r.body, '{c: CHORUS}\n[A]Bless the[E] Lord O my soul');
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
  assert.ok(C.sameSong(a, b)); const m = C.mergeSongs(a, b);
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
console.log(n + ' checks passed' + (process.exitCode ? ' (with failures)' : ''));
