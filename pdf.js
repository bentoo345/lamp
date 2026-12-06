// Reads a SongSelect chord-sheet PDF and returns text with inline [chords] placed from their x positions.
const g0 = globalThis, had = g0.window; g0.window = g0.window || {};
require('./public/chords.js'); const C = g0.window.Chords; if (!had) delete g0.window;

const chw = c => c === ' ' ? 278 : "ijl.,;:!|'’".includes(c) ? 250 : 'ft'.includes(c) ? 280 : c === 'r' ? 333 : 'mM'.includes(c) ? 833 : 'wW'.includes(c) ? 722 : /[A-Z]/.test(c) ? 667 : /[0-9]/.test(c) ? 556 : 520;
const tw = s => [...s].reduce((a, c) => a + chw(c), 0);
const HEAD = /^\s*(intro|verse|chorus|pre.?chorus|bridge|tag|outro|ending|interlude|instrumental|refrain|turnaround|coda)\b/i;
const HEADONLY = /^(intro|verse|chorus|pre[- ]?chorus|bridge|tag|outro|ending|interlude|instrumental|refrain|turnaround|coda)(\s*\d+)?$/i;
const ROOT = /^[A-G][#b]?[A-Za-z0-9]{0,4}$/;

// Chords are printed as "D" + a raised smaller "2", or "A" + "2" + "/C#": glue them back together.
function mergeSup(items) {
  const sorted = [...items].sort((a, b) => a.x - b.x), used = new Set(), out = [];
  for (const b of sorted) {
    if (used.has(b)) continue; used.add(b);
    const cur = { ...b };
    if (ROOT.test(cur.s.trim())) {
      for (let again = true; again;) {
        again = false;
        for (const s of sorted) {
          if (used.has(s)) continue;
          const gap = s.x - (cur.x + cur.w), dy = s.y - cur.y;
          const sup = s.h < cur.h * 0.92 && dy > -1 && dy < 8 && s.s.trim().length <= 6;
          const slash = cur.merged && s.s.trim().startsWith('/') && Math.abs(dy) < 8;
          if (gap > -3 && gap < 4 && (sup || slash)) { cur.s = cur.s.trim() + s.s.trim(); cur.w = s.x + s.w - cur.x; cur.merged = true; used.add(s); again = true; break; }
        }
      }
    }
    out.push(cur);
  }
  return out;
}
// Two-column pages: columns start where the section headings start
function columns(items) {
  const xs = [...new Set(items.filter(i => HEADONLY.test(i.s.trim())).map(i => Math.round(i.x)))].sort((a, b) => a - b), cols = [];
  for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 80) cols.push(x);
  if (cols.length < 2) return [items];
  const out = cols.map(() => []);
  for (const i of items) { let c = 0; cols.forEach((x, k) => { if (i.x >= x - 8) c = k; }); out[c].push(i); }
  return out;
}
function mkRow(items, y) {
  items.sort((a, b) => a.x - b.x);
  const cw = items.reduce((a, i) => a + i.w, 0) / Math.max(1, items.reduce((a, i) => a + i.s.length, 0));
  let line = '', prev = null; const segs = [];
  for (const i of items) {
    if (prev && !/\s$/.test(line) && !/^\s/.test(i.s) && i.x - (prev.x + prev.w) > 0.25 * cw) line += ' ';
    segs.push({ ...i, start: line.length }); line += i.s; prev = i;
  }
  return { line, segs, y, items };
}
// character index in a lyric row that sits under x
function idxAt(R, cx) {
  const sk = i => { while (R.line[i] === ' ') i++; return i; };
  for (const s of R.segs) if (Math.abs(s.x - cx) <= 2) return sk(s.start);
  for (const s of R.segs) {
    if (cx < s.x) return sk(s.start);
    if (cx < s.x + s.w) {
      const t = (cx - s.x) / s.w * tw(s.s); let acc = 0;
      for (let q = 0; q < s.s.length; q++) { const w = chw(s.s[q]); if (acc + w / 2 >= t) return sk(s.start + q); acc += w; }
      return s.start + s.s.length;
    }
  }
  return R.line.length;
}
function chordTokens(row) {
  const out = [];
  for (const i of row.items) { const t = tw(i.s) || 1; for (const m of i.s.matchAll(/\S+/g)) out.push({ s: m[0], x: i.x + tw(i.s.slice(0, m.index)) / t * i.w }); }
  return out;
}
function rowsToText(items) {
  const rows = [];
  for (const i of items) { const r = rows.find(r => Math.abs(r.y - i.y) <= 2.5); r ? r.items.push(i) : rows.push({ y: i.y, items: [i] }); }
  rows.sort((a, b) => b.y - a.y);
  const R = rows.map(r => mkRow(r.items, r.y)); R.forEach(r => { r.chord = C.isChordLine(r.line); });
  const gaps = R.slice(1).map((r, k) => R[k].y - r.y).filter(x => x > 0).sort((a, b) => a - b);
  const pair = gaps[Math.floor(gaps.length * 0.25)] || 12, out = []; let inBody = false;
  const tidy = s => s.replace(/ - (\[[^\]]+\])?/g, '$1').replace(/ {2,}/g, ' ').trim();   // "a - way" -> "away"
  for (let k = 0; k < R.length; k++) {
    const r = R[k];
    if (HEADONLY.test(r.line.trim())) inBody = true;
    if (!r.chord) { out.push(inBody ? tidy(r.line) : r.line.trim()); continue; }
    const nx = R[k + 1], ch = chordTokens(r);
    if (!nx || nx.chord || HEAD.test(nx.line) || (r.y - nx.y) > 1.6 * pair) { out.push(ch.map(c => '[' + c.s + ']').join(' ')); continue; }
    let line = nx.line;
    ch.map(c => [idxAt(nx, c.x), c.s]).reverse().sort((a, b) => b[0] - a[0]).forEach(([ix, s]) => { line = line.slice(0, ix) + '[' + s + ']' + line.slice(ix); });
    out.push(tidy(line)); k++;
  }
  return out.join('\n');
}
function pageToText(items) { return columns(mergeSup(items)).map(rowsToText).join('\n'); }

async function pdfToText(buf) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const it = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) }));
    if (it.length) pages.push(pageToText(it));
  }
  return pages.join('\n\n');
}
module.exports = pdfToText; module.exports.pageToText = pageToText;
