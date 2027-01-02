// Exports songs as OpenLP files, one CSV table or one PDF songbook, into the Downloads folder.
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { C } = require('./pdf');
const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const names = s => String(s || '').split(/\s*[,;|]\s*/).filter(Boolean);
const safe = s => (String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || 'Song').slice(0, 100);
const sections = s => C.parseSections(s.body || '').filter(x => x.text.trim());

// ---- OpenLP: one OpenLyrics .xml file per song
const TAG = { Verse: 'v', Chorus: 'c', 'Pre-Chorus': 'p', Bridge: 'b', Intro: 'i', Ending: 'e', Outro: 'e' };   // OpenLP calls everything else "other"
function openLyrics(s) {
  const seen = new Map(), used = new Set(), order = [], verses = [];
  for (const x of sections(s)) {
    const { type, num } = C.splitLabel(x.label), tag = TAG[type] || 'o', key = tag + '\n' + x.text;
    if (!seen.has(key)) {   // a section that comes back is written once and repeated in the order
      let n = +num || 1; while (used.has(tag + n)) n++;
      used.add(tag + n); seen.set(key, tag + n); verses.push([tag + n, x.text]);
    }
    order.push(seen.get(key));
  }
  const line = l => l.split(/(\[[^\]]+\])/).map(p => /^\[.+\]$/.test(p) ? `<chord name="${X(p.slice(1, -1))}"/>` : X(p)).join('');
  const list = (tag, one, a) => a.length ? `<${tag}>${a.map(v => `<${one}>${X(v)}</${one}>`).join('')}</${tag}>` : '';
  const opt = (tag, v, attr = '') => v ? `<${tag}${attr}>${X(v)}</${tag}>` : '';
  return `<?xml version='1.0' encoding='UTF-8'?>\n<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8" createdIn="LAMP" modifiedIn="LAMP" modifiedDate="${new Date().toISOString().slice(0, 19)}">\n<properties>`
    + list('titles', 'title', [s.title || 'Untitled']) + list('authors', 'author', names(s.author)) + opt('ccliNo', s.ccli) + opt('tempo', s.tempo, ' type="bpm"') + opt('key', s.key) + opt('timeSignature', s.timesig)
    + opt('verseOrder', order.join(' ')) + list('themes', 'theme', names(s.tags)) + '</properties>\n<lyrics>\n'
    + verses.map(([n, t]) => { const parts = t.split(/\n\s*\n/); return `<verse name="${n}">` + parts.map((p, i) => `<lines${i < parts.length - 1 ? ' break="optional"' : ''}>${p.split('\n').map(line).join('<br/>')}</lines>`).join('') + '</verse>'; }).join('\n')
    + '\n</lyrics>\n</song>\n';
}

// ---- CSV: one row per song; the mark at the front makes Excel read it as UTF-8
function csv(songs) {
  const q = v => { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const text = s => sections(s).map(x => '[' + x.label + ']\n' + x.text).join('\n\n');
  const rows = songs.map(s => [s.title, s.author, s.key, s.tempo, s.timesig, s.tags, s.ccli, text({ body: (s.body || '').replace(/\[[^\]]+\]/g, '') }), text(s)]);
  return '\ufeff' + [['Title', 'Artists', 'Key', 'BPM', 'Time signature', 'Themes', 'CCLI number', 'Lyrics', 'Lyrics and chords'], ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}

// ---- PDF: chord sheets, each song on a new page. The letters used are cut out of Inter, or out of a system font for other scripts.
function readFont(b) {
  const t = {}; for (let i = 0; i < b.readUInt16BE(4); i++) t[b.toString('latin1', 12 + i * 16, 16 + i * 16)] = b.readUInt32BE(20 + i * 16);
  const map = new Map(), em = b.readUInt16BE(t.head + 18), nm = b.readUInt16BE(t.hhea + 34);
  let sub = null, best = 0;
  for (let i = 0; i < b.readUInt16BE(t.cmap + 2); i++) { const at = t.cmap + b.readUInt32BE(t.cmap + 8 + i * 8), f = b.readUInt16BE(at); if ((f === 4 || f === 12) && f > best && b.readUInt16BE(t.cmap + 4 + i * 8) !== 1) { best = f; sub = at; } }
  if (best === 12) for (let i = 0; i < b.readUInt32BE(sub + 12); i++) { const o = sub + 16 + i * 12, a = b.readUInt32BE(o), z = b.readUInt32BE(o + 4), g = b.readUInt32BE(o + 8); for (let c = a; c <= z; c++) map.set(c, g + c - a); }
  if (best === 4) {
    const n = b.readUInt16BE(sub + 6) / 2, e = sub + 14, st = e + n * 2 + 2, d = st + n * 2, r = d + n * 2;
    for (let i = 0; i < n; i++) {
      const a = b.readUInt16BE(st + i * 2), z = b.readUInt16BE(e + i * 2), dl = b.readUInt16BE(d + i * 2), ro = b.readUInt16BE(r + i * 2);
      for (let c = a; c <= z && c < 0xffff; c++) { let g = ro ? b.readUInt16BE(r + i * 2 + ro + (c - a) * 2) : c; if (g || !ro) g = (g + dl) & 0xffff; if (g) map.set(c, g); }
    }
  }
  const width = g => b.readUInt16BE(t.hmtx + Math.min(g, nm - 1) * 4) * 1000 / em, k = 1000 / em;
  return { buf: b, map, width, glyf: 'glyf' in t, asc: Math.round(b.readInt16BE(t.hhea + 4) * k), desc: Math.round(b.readInt16BE(t.hhea + 6) * k), box: [36, 38, 40, 42].map(o => Math.round(b.readInt16BE(t.head + o) * k)) };
}
const WIN = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
const OTHER = ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf', path.join(WIN, 'segoeui.ttf'), path.join(WIN, 'msyh.ttc'), path.join(WIN, 'msjh.ttc'), path.join(WIN, 'malgun.ttf'),
  '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'];
async function makeFonts(text) {
  const inter = fs.readFileSync(path.join(__dirname, '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')), subset = require('subset-font');
  const chars = [...new Set(text + '·–…' + String.fromCharCode(...Array(95).keys()).replace(/[^]/g, c => String.fromCharCode(c.charCodeAt(0) + 32)))].filter(c => c.codePointAt(0) >= 32), cut = async (b, s, wght) => readFont(await subset(b, s, { targetFormat: 'sfnt', ...(wght ? { variationAxes: { wght } } : {}) }));
  const reg = await cut(inter, chars.join(''), 400), bold = await cut(inter, chars.join(''), 700), jakarta = fs.readFileSync(path.join(__dirname, '../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2')), all = [reg, bold, await cut(jakarta, chars.join(''), 800)];
  let left = chars.filter(c => !reg.map.has(c.codePointAt(0)));
  for (const file of OTHER) {
    if (!left.length) break;
    try {
      let b = fs.readFileSync(file); if (/\.ttc$/.test(file)) b = require('./deckfonts').rename(b, b.readUInt32BE(12), 'Fallback', 'Regular');
      const has = readFont(b), mine = has.glyf ? left.filter(c => has.map.has(c.codePointAt(0))) : [];
      if (mine.length) { all.push(await cut(b, mine.join(''))); left = left.filter(c => !mine.includes(c)); }
    } catch {}   // not on this computer
  }
  const pick = (c, b) => { const p = c.codePointAt(0), i = [+b || 0, ...all.keys()].find(i => all[i].map.has(p)); return i === undefined ? pick('?', b) : [i, all[i].map.get(p), p]; };
  return { all, pick, missing: left.length };
}
const W = 595, H = 842;   // A4
// what is drawn with: the width of a text, a text, and a section's coloured label. used: the letters each font needs
function pen(fonts, used) {
  const wide = (t, size, b) => [...t].reduce((a, c) => { const [f, g] = fonts.pick(c, b); return a + fonts.all[f].width(g); }, 0) * size / 1000;
  const text = (x, y, t, size, b, col = '0.1 0.1 0.1') => {   // runs of letters from the same font
    let out = `BT ${col} rg ${x.toFixed(2)} ${y.toFixed(2)} Td`, cur = -1, hex = '';
    for (const c of t) { const [f, g, p] = fonts.pick(c, b); used[f].set(g, p || 63); if (f !== cur) { if (hex) out += ` <${hex}> Tj`; out += ` /F${f} ${size} Tf`; hex = ''; cur = f; } hex += g.toString(16).padStart(4, '0'); }
    return out + (hex ? ` <${hex}> Tj` : '') + ' ET\n';
  };
  // a section heading: its name on a coloured label, as in LAMP
  const label = (x, y, name, size) => {
    const w = wide(name, size, 2) + 14, h = size + 6, r = h / 2, k = r * .5523, b = y - h, n = v => v.toFixed(2), col = C.color(name).match(/\w\w/g).map(v => (parseInt(v, 16) / 255).toFixed(3)).join(' ');
    return `${col} rg ${n(x + r)} ${n(b)} m ${n(x + w - r)} ${n(b)} l ${n(x + w - r + k)} ${n(b)} ${n(x + w)} ${n(b + r - k)} ${n(x + w)} ${n(b + r)} c ${n(x + w)} ${n(b + r + k)} ${n(x + w - r + k)} ${n(y)} ${n(x + w - r)} ${n(y)} c ${n(x + r)} ${n(y)} l ${n(x + r - k)} ${n(y)} ${n(x)} ${n(b + r + k)} ${n(x)} ${n(b + r)} c ${n(x)} ${n(b + r - k)} ${n(x + r - k)} ${n(b)} ${n(x + r)} ${n(b)} c f\n` + text(x + 7, b + h / 2 - size * .35, name, size, 2, '0.08 0.09 0.10');
  };
  return { wide, text, label };
}
// pages of drawing -> a PDF file
function book(pages, fonts, used) {
  // the file itself
  const objs = [], add = o => objs.push(o), stream = (d, extra = '') => { const z = zlib.deflateSync(d); return Buffer.concat([Buffer.from(`<</Filter/FlateDecode/Length ${z.length}${extra}>>\nstream\n`), z, Buffer.from('\nendstream')]); };
  add('<</Type/Catalog/Pages 2 0 R>>'); add('');
  const refs = fonts.all.map((f, i) => {
    const name = `AAAAA${String.fromCharCode(65 + i)}+LAMP${i}`, gs = [...used[i]].sort((a, b) => a[0] - b[0]), hex = n => n.toString(16).padStart(4, '0'), u16 = p => Buffer.from(String.fromCodePoint(p), 'utf16le').swap16().toString('hex');
    if (!gs.length) return '';
    const file = add(stream(f.buf, `/Length1 ${f.buf.length}`)), desc = add(`<</Type/FontDescriptor/FontName/${name}/Flags 4/FontBBox[${f.box.join(' ')}]/ItalicAngle 0/Ascent ${f.asc}/Descent ${f.desc}/CapHeight ${f.asc}/StemV 80/FontFile2 ${file} 0 R>>`);
    const cid = add(`<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/CIDToGIDMap/Identity/W[${gs.map(([g]) => `${g}[${f.width(g).toFixed(1)}]`).join(' ')}]>>`);
    let cm = ''; for (let k = 0; k < gs.length; k += 100) { const part = gs.slice(k, k + 100); cm += `${part.length} beginbfchar\n${part.map(([g, p]) => `<${hex(g)}> <${u16(p)}>`).join('\n')}\nendbfchar\n`; }
    const uni = add(stream(Buffer.from(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${cm}endcmap CMapName currentdict /CMap defineresource pop end end`)));
    return `/F${i} ${add(`<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${uni} 0 R>>`)} 0 R`;
  }).join('');
  const kids = pages.map(p => { const c = add(stream(Buffer.from(p))); return add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<<${refs}>>>>/Contents ${c} 0 R>>`); });
  objs[1] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => k + ' 0 R').join(' ')}]>>`;
  const out = [Buffer.from('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n', 'latin1')], at = []; let n = out[0].length;
  objs.forEach((o, i) => { const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(o), Buffer.from('\nendobj\n')]); at.push(n); out.push(b); n += b.length; });
  out.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${n}\n%%EOF\n`));
  return Buffer.concat(out);
}
async function pdf(songs, chords = true) {
  const M = 42, words = t => t.replace(/\[[^\]]+\]/g, '').trim(), body = songs.map(s => ({ s, secs: sections(s).filter(x => chords || words(x.text)).map(x => ({ ...x, label: C.joinLabel(C.splitLabel(x.label)) })) })), fonts = await makeFonts(JSON.stringify(songs).replace(/\\[nrt"]/g, ' ') + songs.map(s => s.title).join('').toUpperCase()), used = fonts.all.map(() => new Map());
  const { wide, text, label } = pen(fonts, used);
  const pages = [];
  for (const { s, secs } of body) {
    // each section becomes rows of {h: height, draw(x, y)}; long lines wrap at a space, chords stay above their words
    const layout = (colW, fs) => secs.map(sec => {
      const rows = [{ h: fs + 11, draw: (x, y) => label(x, y, sec.label, fs) }];
      for (const l of sec.text.split('\n')) {
        if (!l.trim()) { rows.push({ h: fs * .7, draw: () => '' }); continue; }
        const bits = [];
        for (const g of C.parseLine(l)) (g.t.match(/\S+\s*|\s+/g) || ['']).forEach((t, k) => bits.push({ c: chords && !k ? g.c || '' : '', t }));
        if (!chords && !bits.some(b => b.t.trim())) continue;   // a line of chords only
        let row = [], x = 0, free = 0; const flush = () => { if (!row.length) return; const r = row, ch = r.some(b => b.c), ly = r.some(b => b.t.trim());
          rows.push({ h: (ch ? fs + 2 : 0) + (ly ? fs + 4 : 3), draw: (x0, y) => r.map(b => (b.c ? text(x0 + b.x, y - fs, b.c, fs - .5, true, '0.70 0.35 0.02') : '') + (b.t.trim() ? text(x0 + b.x, y - fs - (ch ? fs + 2 : 0), b.t, fs) : '')).join('') }); row = []; x = free = 0; };
        bits.forEach((b, i) => {
          const w = wide(b.t, fs), word = i === 0 || /\s$/.test(bits[i - 1].t) || !bits[i - 1].t;
          let need = wide(b.t.trimEnd(), fs); if (word) for (let j = i; j + 1 < bits.length && !/\s$/.test(bits[j].t) && bits[j].t; j++) need += wide(bits[j + 1].t.trimEnd(), fs);   // keep the pieces of one word together
          if (b.c) need = Math.max(need, wide(b.c, fs - .5, true));
          if (word && row.length && (b.c ? Math.max(x, free) : x) + need > colW) flush();
          if (b.c) { x = Math.max(x, free); free = x + wide(b.c, fs - .5, true) + 5; }   // a chord moves on only when it would touch the one before
          row.push({ ...b, x }); x += w;
        });
        flush();
      }
      return rows;
    });
    const top = H - M - 44, room = top - M - 14, tall = L => L.reduce((a, r) => a + r.reduce((q, i) => q + i.h, 0) + 11, 0);
    let L = layout(W - 2 * M, 11), cols = 1; if (tall(L) > room) { cols = 2; L = layout((W - 2 * M - 24) / 2, 9.5); }
    const own = []; let page, col, y;
    const newPage = () => { const first = !own.length; page = { out: '' }; own.push(page); col = 0; page.top = first ? top : H - M; y = page.top;
      if (!first) return;
      let size = 18; while (size > 10 && wide(s.title, size, true) > W - 2 * M) size--;
      page.out += text(M, H - M - 14, s.title, size, true);
      let by = names(s.author).join(', '); const meta = [s.key && 'Key ' + s.key, s.tempo && s.tempo + ' BPM', s.timesig, s.ccli && 'CCLI ' + s.ccli].filter(Boolean).join(' · '), mw = wide(meta, 9);
      if (wide(by, 9) > W - 2 * M - mw - 16) { while (by && wide(by + '…', 9) > W - 2 * M - mw - 16) by = by.slice(0, -1); by += '…'; }
      page.out += text(M, H - M - 29, by, 9, false, '0.4 0.4 0.45') + text(W - M - mw, H - M - 29, meta, 9, false, '0.4 0.4 0.45'); };
    const next = () => { if (++col >= cols) newPage(); else y = page.top; };
    newPage();
    for (const rows of L) {
      const h = rows.reduce((a, r) => a + r.h, 0);
      if (y - h < M + 14 && y < page.top && h <= room) next();   // keep a section in one piece when it fits
      rows.forEach((r, i) => { const with2 = i === 0 && rows[1] ? r.h + rows[1].h : r.h; if (y - with2 < M + 14) next(); page.out += r.draw(M + col * ((W - 2 * M - 24) / 2 + 24), y); y -= r.h; });
      y -= 11;
    }
    own.forEach((p, i) => { if (own.length > 1) { const t = `${s.title} – ${i + 1} of ${own.length}`; p.out += text(W - M - wide(t, 8), M - 10, t, 8, false, '0.5 0.5 0.5'); } pages.push(p.out); });
  }
  return { data: book(pages, fonts, used), missing: fonts.missing };
}

// ---- run sheet: a service on one page, for the band, the speaker and the sound desk
// sv = { name, day, items: [{ t, title, key, tempo, order, mins, until, note }] }. It is drawn smaller until it fits; a very long one goes on to another page
async function sheet(sv) {
  const rows = sv.items.map(x => ({ ...x, title: String(x.title || '') })), date = sv.day ? new Date(sv.day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const fonts = await makeFonts(JSON.stringify([sv.name, date, rows]).replace(/\\[nrt"]/g, ' ') + rows.map(x => x.title).join('').toUpperCase()), used = fonts.all.map(() => new Map()), { wide, text } = pen(fonts, used), M = 48, grey = '0.4 0.4 0.45';
  const cut = (t, size, b, room) => { if (wide(t, size, b) <= room) return t; while (t && wide(t + '…', size, b) > room) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  const wrap = (t, size, room) => { const out = []; let l = ''; for (const w of t.split(/\s+/)) { if (l && wide(l + ' ' + w, size) > room) { out.push(l); l = w; } else l += (l ? ' ' : '') + w; } if (l) out.push(l); return out.map(x => cut(x, size, false, room)); };
  const draw = k => {   // k = the scale
    const pages = [], big = 12.5 * k, small = 9.5 * k, left = M + 26 * k; let y = 0, n = 0;
    const page = () => { pages.push(''); y = H - M; }, put = t => { pages[pages.length - 1] += t; }, need = h => { if (y - h < M && y < H - M) page(); };
    page(); put(text(M, y - 20, cut(sv.name, 22, true, W - 2 * M), 22, true)); if (date) put(text(M, y - 36, date, 11, false, grey)); y -= date ? 54 : 38;
    for (const x of rows) {
      const notes = x.note ? wrap(String(x.note), small, W - M - left) : [], extra = notes.length * (small + 3.5 * k);
      if (x.t === 'head') {
        need(big + 16 * k + extra + 30 * k); y -= 12 * k; const long = x.mins ? x.mins + ' min' : '', lw = wide(long, small, true); put(text(M, y - small, cut(x.title.toUpperCase(), small, true, W - 2 * M - lw - 12), small, true, '0.70 0.35 0.02') + (long ? text(W - M - lw, y - small, long, small, true) : '')); y -= small + 5; put(`0.8 0.8 0.82 RG 0.7 w ${M} ${y.toFixed(2)} m ${W - M} ${y.toFixed(2)} l S\n`);
      } else {
        const right = [x.key && 'Key ' + x.key, x.tempo && x.tempo + ' BPM', x.t === 'timer' && 'Countdown ' + (x.until ? 'until ' + x.until : x.mins + ' min')].filter(Boolean).join(' · '), rw = wide(right, small, true), order = x.order ? wrap(x.order, small, W - M - left) : [];
        need(big + 9 * k + order.length * (small + 3.5 * k) + extra); y -= 7 * k; n++;
        put(text(M, y - big, String(n), big, false, grey) + text(left, y - big, cut(x.title, big, true, W - M - left - rw - 12), big, true) + (right ? text(W - M - rw, y - big, right, small, true) : '')); y -= big + 2;
        for (const l of order) { y -= small + 3.5 * k; put(text(left, y, l, small, false, grey)); }
      }
      if (notes.length) put(`0.85 0.5 0.1 RG 1.6 w ${(x.t === 'head' ? M : left) - 6} ${(y - 3 * k).toFixed(2)} m ${(x.t === 'head' ? M : left) - 6} ${(y - extra - 1.5 * k).toFixed(2)} l S\n`);
      for (const l of notes) { y -= small + 3.5 * k; put(text(x.t === 'head' ? M : left, y, l, small)); }
      y -= 2 * k;
    }
    return pages;
  };
  let pages; for (const k of [1, .9, .8, .7, .62]) { used.forEach(m => m.clear()); pages = draw(k); if (pages.length === 1) break; }
  if (pages.length > 1) { used.forEach(m => m.clear()); pages = draw(.8); pages = pages.map((p, i) => { const t = `${i + 1} of ${pages.length}`; return p + text(W - M - wide(t, 8), M - 18, t, 8, false, grey); }); }
  return { data: book(pages, fonts, used), missing: fonts.missing, pages: pages.length };
}
async function saveSheet(sv, dir = path.join(os.homedir(), 'Downloads')) {
  const p = await sheet(sv); fs.mkdirSync(dir, { recursive: true }); const f = free(dir, safe('Run sheet ' + sv.name + (sv.day ? ' ' + sv.day : '')), '.pdf'); fs.writeFileSync(f, p.data); return { path: f, folder: dir, missing: p.missing };
}

// a name that is not taken yet: "LAMP songs 2026-01-04", then "… (2)"
const free = (dir, name, ext) => { for (let i = 1; ; i++) { const f = path.join(dir, name + (i > 1 ? ` (${i})` : '') + ext); if (!fs.existsSync(f)) return f; } };
// ---- the song history as a table, for the CCLI report
function history(rows, dir = path.join(os.homedir(), 'Downloads')) {
  if (!rows.length) throw new Error('There is nothing to export yet.');
  const q = v => { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  fs.mkdirSync(dir, { recursive: true }); const f = free(dir, 'LAMP song history ' + new Date().toLocaleDateString('en-CA'), '.csv');
  fs.writeFileSync(f, '\ufeff' + [['Title', 'Artists', 'CCLI number', 'Times used', 'Last used', 'Dates'], ...rows.map(r => [r.title, r.author, r.ccli, r.n, r.last, [...r.days].reverse().join(' ')])].map(r => r.map(q).join(',')).join('\r\n') + '\r\n');
  return { path: f, folder: dir };
}
async function save(songs, format, { chords = true, dir = path.join(os.homedir(), 'Downloads') } = {}) {
  if (!songs.length) throw new Error('There are no songs to export.');
  if (!['openlp', 'csv', 'pdf'].includes(format)) throw new Error('Unknown format.');
  fs.mkdirSync(dir, { recursive: true });
  const name = songs.length === 1 ? safe(songs[0].title) : 'LAMP songs ' + new Date().toLocaleDateString('en-CA');
  if (format === 'csv') { const f = free(dir, name, '.csv'); fs.writeFileSync(f, csv(songs)); return { path: f, folder: dir }; }
  if (format === 'pdf') { const p = await pdf(songs, chords), f = free(dir, name, '.pdf'); fs.writeFileSync(f, p.data); return { path: f, folder: dir, missing: p.missing }; }
  if (songs.length === 1) { const f = free(dir, name, '.xml'); fs.writeFileSync(f, openLyrics(songs[0])); return { path: f, folder: dir }; }
  const folder = free(dir, name + ' (OpenLP)', ''); fs.mkdirSync(folder);
  for (const s of songs) fs.writeFileSync(free(folder, safe(s.title), '.xml'), openLyrics(s));
  return { path: folder, folder };
}
module.exports = { save, saveSheet, sheet, history, openLyrics, csv, pdf };
