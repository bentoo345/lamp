// Bible: import from CSV (books.csv + verses.csv), look up references such as "Jn 3:16-18" or "1 cor 13",
// search words, and turn a passage into presentation slides. The text itself lives in the database (see db.js).

// Common short forms, keyed by the normalised book name. The 3-letter code in books.csv and any unique start of the name also work.
const ALIASES = {
  genesis: 'ge gn', exodus: 'ex exod', leviticus: 'le lv', numbers: 'nu nm nb', deuteronomy: 'dt deut', joshua: 'josh jsh',
  judges: 'jdg jg jdgs judg', ruth: 'ru rth', '1samuel': '1sa 1sm 1s 1sam', '2samuel': '2sa 2sm 2s 2sam', '1kings': '1ki 1kgs 1k 1kin',
  '2kings': '2ki 2kgs 2k 2kin', '1chronicles': '1ch 1chr 1chron', '2chronicles': '2ch 2chr 2chron', ezra: 'ezr', nehemiah: 'ne neh',
  esther: 'es est esth', job: 'jb', psalms: 'ps psa psalm pss psm pslm', proverbs: 'pr prv pro prov', ecclesiastes: 'ec ecc eccl eccles qoh',
  songofsolomon: 'sos sg son song songofsongs canticles', isaiah: 'is isa', jeremiah: 'je jer jr', lamentations: 'la lam', ezekiel: 'eze ezek ezk',
  daniel: 'da dn dan', hosea: 'ho hos', joel: 'jl joe', amos: 'am amo', obadiah: 'ob oba obad', jonah: 'jnh jon', micah: 'mi mic',
  nahum: 'na nah', habakkuk: 'hb hab', zephaniah: 'zp zep zeph', haggai: 'hg hag', zechariah: 'zc zec zech', malachi: 'ml mal',
  matthew: 'mt mat matt', mark: 'mk mr mrk mar', luke: 'lk lu luk', john: 'jn jhn joh', acts: 'ac act', romans: 'ro rm rom',
  '1corinthians': '1co 1cor', '2corinthians': '2co 2cor', galatians: 'ga gal', ephesians: 'eph ephes', philippians: 'pp php phi phil',
  colossians: 'co col', '1thessalonians': '1th 1thes 1thess', '2thessalonians': '2th 2thes 2thess', '1timothy': '1ti 1tim 1tm',
  '2timothy': '2ti 2tim 2tm', titus: 'ti tit', philemon: 'pm phm phlm philem', hebrews: 'he heb', james: 'jm jas jam', '1peter': '1pe 1pet 1pt 1p',
  '2peter': '2pe 2pet 2pt 2p', '1john': '1jo 1jn 1joh 1jhn', '2john': '2jo 2jn 2joh 2jhn', '3john': '3jo 3jn 3joh 3jhn', jude: 'jud jde',
  revelation: 're rev rv revelations apocalypse',
};
const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');

// ---- CSV (quotes, doubled quotes, commas and line breaks inside quotes, BOM)
function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else f += c;
  }
  row.push(f); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
const table = text => { const r = parseCsv(text), h = (r.shift() || []).map(x => x.trim().toLowerCase()); return r.map(a => { const o = {}; h.forEach((k, i) => { o[k] = a[i]; }); return o; }); };
// Some CSV files carry the Psalm heading "A Psalm of David" inside the verse text; Ben does not want it on the slides.
// Applied on import and again when a passage is read, so a Bible imported earlier is cleaned too.
const HEAD = /\bA Psalm of David\b[.,;:]?\s*/gi;
const clean = t => { const s = String(t == null ? '' : t); if (!/psalm of david/i.test(s)) return s; return s.replace(HEAD, '').replace(/^[\s.,;:]+/, '').replace(/\s+/g, ' ').trim() || s; };
const cleanVs = a => a.map(v => ({ ...v, text: clean(v.text) }));
function readBooks(text) {
  return table(text).map(r => ({ id: +r.book_id, testament: +r.testament_id || 0, name: (r.book_name || '').trim(), abbr: (r.book_abbreviation || '').trim() })).filter(b => b.id && b.name);
}
function readVerses(text) {
  return table(text).map(r => ({ book: +r.book_id, chapter: +r.chapter, verse: +r.verse, text: clean((r.text || '').replace(/\s+/g, ' ').trim()) })).filter(v => v.book && v.chapter && v.verse && v.text);
}

// one file with everything: "Book Name", "Book Number", Chapter, Verse, Text (any notes above the heading row are skipped)
function readSingle(text) {
  const rows = parseCsv(text), h = rows.findIndex(r => { const l = r.map(x => x.trim().toLowerCase()); return ['chapter', 'verse', 'text'].every(k => l.includes(k)); });
  if (h < 0) return { books: [], verses: [] };
  const head = rows[h].map(x => x.trim().toLowerCase()), at = (...n) => head.findIndex(x => n.includes(x));
  const name = at('book name', 'book_name', 'book'), num = at('book number', 'book_number', 'book_id'), c = at('chapter'), v = at('verse'), t = at('text');
  const books = new Map(), verses = [];
  for (const r of rows.slice(h + 1)) {
    const bn = (r[name] || '').trim(); if (!bn) continue;
    const id = num >= 0 ? +r[num] : ([...books.values()].find(b => b.name === bn) || { id: books.size + 1 }).id;
    const x = { book: id, chapter: +r[c], verse: +r[v], text: clean((r[t] || '').replace(/[¶\[\]‹›]/g, '').replace(/\s+/g, ' ').trim()) };
    if (!x.book || !x.chapter || !x.verse || !x.text) continue;
    if (!books.has(id)) books.set(id, { id, name: bn, abbr: '', testament: id <= 39 ? 1 : 2 });
    verses.push(x);
  }
  return { books: [...books.values()], verses };
}

// ---- books: "Jn", "1 cor", "II Kings", "psalm" -> a book, or the list of books that start that way
function makeIndex(books) {
  return books.map(b => { const keys = new Set([norm(b.name), norm(b.abbr), ...(ALIASES[norm(b.name)] || '').split(' ')].filter(Boolean)); return { ...b, n: norm(b.name), keys }; });
}
function resolveBook(tok, idx) {
  const n = norm(tok.replace(/^\s*(iii|ii|i)\.?\s+(?=[a-z])/i, (m, r) => ({ i: 1, ii: 2, iii: 3 })[r.toLowerCase()] + ' '));
  if (!n) return { book: null, cands: [] };
  const exact = idx.filter(b => b.keys.has(n));
  if (exact.length === 1) return { book: exact[0], cands: [] };
  const part = n.length >= 2 ? idx.filter(b => b.n.startsWith(n)) : [];
  if (part.length === 1) return { book: part[0], cands: [] };
  return { book: null, cands: exact.length ? exact : part };
}

// ---- references
// "John 3:16", "Jn 3.16-18", "1 Cor 13", "Psalm 23", "Gen 1:1-2:3", "Rom 8:28,31", "John 3-4", "Mark"
const REF = /^\s*((?:[1-3]|iii|ii|i)\s*\.?\s*)?([A-Za-z][A-Za-z.\s]*?)\s*(?:(\d+)(?:\s*[:.]\s*(\d+)|\s+(\d+))?(?:\s*[-–—]\s*(\d+)(?:\s*[:.]\s*(\d+))?)?((?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*))?\s*$/;
function parseRef(q, idx) {
  const m = REF.exec(q);
  if (!m) return null;
  const { book, cands } = resolveBook((m[1] || '') + m[2], idx);
  if (!book) { const t = q.trim(); return cands.length ? { cands, tail: t.slice(t.indexOf(m[2]) + m[2].length).trim() } : null; }
  const ch = m[3] == null ? null : +m[3], v1 = m[4] != null ? +m[4] : m[5] != null ? +m[5] : null, e1 = m[6] == null ? null : +m[6], e2 = m[7] == null ? null : +m[7];
  const out = { book, ranges: [] };
  if (ch == null) return out;
  if (v1 == null) out.ranges.push({ c1: ch, v1: null, c2: e1 != null ? e1 : ch, v2: null });   // "John 3" or "John 3-4": whole chapters
  else if (e1 == null) out.ranges.push({ c1: ch, v1, c2: ch, v2: v1 });
  else if (e2 != null) out.ranges.push({ c1: ch, v1, c2: e1, v2: e2 });
  else out.ranges.push({ c1: ch, v1, c2: ch, v2: e1 });
  for (const x of (m[8] || '').matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)) out.ranges.push({ c1: ch, v1: +x[1], c2: ch, v2: x[2] ? +x[2] : +x[1] });
  return out;
}

// ---- labels and slides
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', sup = n => String(n).replace(/\d/g, d => SUP[d]);
// John 3:16–18 / John 3:16–4:2 / Romans 8:28, 31 from a list of {chapter, verse}
function label(bookName, vs) {
  if (!vs.length) return bookName;
  const runs = []; let cur = null;
  for (const v of vs) {
    if (cur && v.chapter === cur.c2 && v.verse === cur.v2 + 1) cur.v2 = v.verse;
    else if (cur && v.chapter === cur.c2 + 1 && v.verse === 1) { cur.c2 = v.chapter; cur.v2 = v.verse; }
    else { cur = { c1: v.chapter, v1: v.verse, c2: v.chapter, v2: v.verse }; runs.push(cur); }
  }
  const part = r => r.c1 === r.c2 ? (r.v1 === r.v2 ? `${r.c1}:${r.v1}` : `${r.c1}:${r.v1}–${r.v2}`) : `${r.c1}:${r.v1}–${r.c2}:${r.v2}`;
  const first = runs[0];
  if (runs.length === 1 && first.c1 === first.c2) return `${bookName} ${part(first)}`;
  return bookName + ' ' + runs.map((r, i) => i && r.c1 === runs[i - 1].c2 ? `${r.v1 === r.v2 ? r.v1 : r.v1 + '–' + r.v2}` : part(r)).join(', ');
}
// per: 'auto' (up to about 300 characters, never across a chapter) or a number of verses per slide
// Text too long for one slide is cut into even parts, at punctuation where possible
function splitLong(t) {
  if (t.length <= 300) return [t];
  const goal = t.length / Math.ceil(t.length / 260), out = []; let cur = '';
  for (const w of t.split(' ')) {
    if (cur && cur.length + w.length > goal * 1.15) { out.push(cur); cur = ''; }
    cur += (cur ? ' ' : '') + w;
    if (cur.length >= goal * .75 && /[.;:!?,”’"']$/.test(w)) { out.push(cur); cur = ''; }
  }
  if (cur) { if (out.length && cur.length < 60) out[out.length - 1] += ' ' + cur; else out.push(cur); }
  return out;
}

// a long text in exactly n even parts, at a space
const cutIn = (t, n) => { const w = t.split(' '), out = Array.from({ length: n }, () => []), goal = t.length / n; let at = 0; for (const x of w) { out[Math.min(n - 1, Math.floor((at + x.length / 2) / goal))].push(x); at += x.length + 1; } return out.map(x => x.join(' ')); };
// second: { ver, vs } = the same verses in another version, shown under the first
function slides(bookName, ver, vs, per, nums, second) {
  const groups = [], other = second ? new Map(second.vs.map(v => [v.chapter + ':' + v.verse, v])) : null, twin = v => other && other.get(v.chapter + ':' + v.verse), size = v => v.text.length + (twin(v) || { text: '' }).text.length, room = other ? 360 : 300;
  let g = [], len = 0;
  for (const v of vs) {
    const n = per === 'auto' ? 0 : Math.max(1, +per || 1);
    const full = g.length && (v.chapter !== g[g.length - 1].chapter || (n ? g.length >= n : (len + size(v) > room || g.length >= 3)));
    if (full) { groups.push(g); g = []; len = 0; }
    g.push(v); len += size(v);
  }
  if (g.length) groups.push(g);
  const multi = vs.length > 1, ref = label(bookName, vs) + ' (' + ver + (second ? ' / ' + second.ver : '') + ')';   // every slide shows the whole selection
  const say = a => a.map(v => (nums && multi ? sup(v.verse) + ' ' : '') + v.text.replace(/\s+/g, ' ').trim()).join(' ');
  if (other) return groups.flatMap(a => {
    const x = say(a), y = say(a.map(twin).filter(Boolean)), n = Math.max(1, Math.ceil((x.length + y.length) / 420)), X = n > 1 ? cutIn(x, n) : [x], Y = !y ? [] : n > 1 && y.includes(' ') ? cutIn(y, n) : n > 1 ? X.map((_, i) => y.slice(Math.round(i * y.length / n), Math.round((i + 1) * y.length / n))) : [y];   // Chinese is written without spaces
    return X.map((t, i) => ({ text: [t, Y[i]].filter(Boolean).join('\n\n') + '\n\n— ' + ref }));
  });
  return groups.flatMap(a => splitLong(say(a)).map(t => ({ text: t + '\n\n— ' + ref })));
}

// ---- web routes. send(code, object); body() reads the JSON request.
async function route(db, req, p, u, body, send, local) {
  const ver0 = () => u.searchParams.get('ver') || (db.bibleVersions()[0] || {}).ver || '';
  if (p === '/api/bible/status') return send(200, { versions: db.bibleVersions(), books: db.bibleBooks(), counts: db.bibleCounts(ver0()) });   // counts: chapters in each book
  if (p === '/api/bible/import' && req.method === 'POST') {
    if (!local) return send(403, { error: 'Only the host computer can import a Bible' });
    const b = await body(), ver = String(b.ver || '').trim().replace(/[^\w .+-]/g, '').slice(0, 20) || 'Bible';
    const one = b.single ? readSingle(b.single) : null, had = new Map(db.bibleBooks().map(x => [x.id, x.abbr]));
    const books = one ? one.books.map(x => ({ ...x, abbr: had.get(x.id) || '' })) : readBooks(b.books || ''), verses = one ? one.verses : readVerses(b.verses || '');
    if (!books.length || !verses.length) return send(400, { error: 'Could not read the CSV files. books.csv needs book_id, book_name, book_abbreviation; verses.csv needs book_id, chapter, verse, text.' });
    db.bibleImport(ver, books, verses);
    return send(200, { ver, books: books.length, verses: verses.length });
  }
  if (p === '/api/bible/delete' && req.method === 'POST') { if (!local) return send(403, {}); db.bibleRemove(String((await body()).ver || '')); return send(200, { ok: 1 }); }
  if (p === '/api/bible/search') {
    const ver = ver0(), q = (u.searchParams.get('q') || '').trim(), books = db.bibleBooks();
    if (!ver || !books.length) return send(200, { kind: 'empty' });
    if (!q) return send(200, { kind: 'none', ver });
    const idx = makeIndex(books), r = parseRef(q, idx);
    if (r && r.book) {
      const max = db.bibleMax(ver, r.book.id);
      if (!max) return send(200, { kind: 'none', ver, msg: r.book.name + ' is not in ' + ver });
      if (!r.ranges.length) return send(200, { kind: 'book', ver, book: r.book.name, bookId: r.book.id, chapters: max });
      if (max === 1) for (const x of r.ranges) if (x.v1 == null && x.c1 > 1) { x.v2 = x.c2 > x.c1 ? x.c2 : x.c1; x.v1 = x.c1; x.c1 = x.c2 = 1; }   // "Jude 3", "3 John 4": the number is a verse
      const bad = r.ranges.find(x => x.c1 > max || x.c2 > max || x.c1 < 1);
      if (bad) return send(200, { kind: 'none', ver, msg: `${r.book.name} has ${max} chapter${max === 1 ? '' : 's'}` });
      const vs = []; const seen = new Set();
      for (const x of r.ranges) for (const v of cleanVs(db.bibleRange(ver, r.book.id, x))) { const k = v.chapter + ':' + v.verse; if (!seen.has(k)) { seen.add(k); vs.push(v); } }
      if (!vs.length) return send(200, { kind: 'none', ver, msg: 'No such verse in ' + r.book.name });
      const whole = r.ranges.length === 1 && r.ranges[0].v1 == null;
      return send(200, { kind: 'passage', ver, book: r.book.name, bookId: r.book.id, chapters: max, chapter: vs[0].chapter, chapterEnd: vs[vs.length - 1].chapter, ref: label(r.book.name, vs), whole, verses: vs });
    }
    const cands = r && r.cands ? r.cands.map(b => ({ id: b.id, name: b.name, q: (b.name + ' ' + (r.tail || '')).trim() })) : [];
    return send(200, { kind: 'text', ver, books: cands, results: cleanVs(db.bibleSearch(ver, q, 100)) });
  }
  if (p === '/api/bible/passage' && req.method === 'POST') {   // the chosen verses become a presentation (hidden from the Presentations list), reused when the same passage is sent again
    if (!local) return send(403, {});
    const b = await body(), ver = String(b.ver || ''), bk = db.bibleBooks().find(x => x.id === +b.bookId);
    if (!bk) return send(400, { error: 'Unknown book' });
    const read = ver => (b.verses || []).slice(0, 400).map(([c, v]) => cleanVs(db.bibleRange(ver, bk.id, { c1: +c, v1: +v, c2: +c, v2: +v }))[0]).filter(Boolean), vs = read(ver);
    const ver2 = String(b.ver2 || ''), two = ver2 && ver2 !== ver ? read(ver2) : [], second = two.length ? { ver: ver2, vs: two } : null;
    if (!vs.length) return send(400, { error: 'Nothing selected' });
    const title = label(bk.name, vs) + ' (' + ver + (second ? ' / ' + ver2 : '') + ')', sl = slides(bk.name, ver, vs, b.per === 'auto' ? 'auto' : +b.per || 'auto', b.nums !== false, second);
    return send(200, { id: db.presSave({ id: db.presBibleId(title), title, slides: sl, bible: 1 }), title, n: sl.length });
  }
  return send(404, {});
}
module.exports = { clean, readSingle, parseCsv, readBooks, readVerses, makeIndex, parseRef, resolveBook, label, slides, route, norm };
