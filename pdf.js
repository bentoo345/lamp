// Reads a SongSelect chord-sheet PDF and returns text with inline [chords] placed from their x positions.
const g0 = globalThis, had = g0.window; g0.window = g0.window || {};
require('./public/chords.js'); const C = g0.window.Chords; if (!had) delete g0.window;

const chw = c => c === ' ' ? 278 : "ijl.,;:!|'’".includes(c) ? 250 : 'ft'.includes(c) ? 280 : c === 'r' ? 333 : 'mM'.includes(c) ? 833 : 'wW'.includes(c) ? 722 : /[A-Z]/.test(c) ? 667 : /[0-9]/.test(c) ? 556 : 520;
const tw = s => [...s].reduce((a, c) => a + chw(c), 0);
const HEAD = /^\s*(intro|verse|chorus|pre.?chorus|bridge|tag|outro|ending|interlude|instrumental|refrain|turnaround|coda)\b/i;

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
// character index in a row's text that sits under x
function idxAt(R, cx) {
  for (const s of R.segs) {
    if (cx < s.x + s.w) {
      if (cx <= s.x) return s.start;
      const t = (cx - s.x) / s.w * tw(s.s); let acc = 0;
      for (let q = 0; q < s.s.length; q++) { const w = chw(s.s[q]); if (acc + w / 2 >= t) return s.start + q; acc += w; }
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
function pageToText(items) {
  const rows = [];
  for (const i of items) { const r = rows.find(r => Math.abs(r.y - i.y) <= 2.5); r ? r.items.push(i) : rows.push({ y: i.y, items: [i] }); }
  rows.sort((a, b) => b.y - a.y);
  const R = rows.map(r => mkRow(r.items, r.y)); R.forEach(r => { r.chord = C.isChordLine(r.line); });
  const gaps = R.slice(1).map((r, k) => R[k].y - r.y).filter(x => x > 0).sort((a, b) => a - b);
  const pair = gaps[Math.floor(gaps.length * 0.25)] || 12, out = [];
  for (let k = 0; k < R.length; k++) {
    const r = R[k];
    if (!r.chord) { out.push(r.line.replace(/\s+$/, '')); continue; }
    const nx = R[k + 1], ch = chordTokens(r);
    if (!nx || nx.chord || HEAD.test(nx.line) || (r.y - nx.y) > 1.5 * pair) { out.push(ch.map(c => '[' + c.s + ']').join(' ')); continue; }
    let line = nx.line;
    ch.map(c => [idxAt(nx, c.x), c.s]).reverse().sort((a, b) => b[0] - a[0]).forEach(([ix, s]) => { line = line.slice(0, ix) + '[' + s + ']' + line.slice(ix); });
    out.push(line.replace(/\s+$/, '')); k++;
  }
  return out.join('\n');
}
async function pdfToText(buf) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const it = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    if (it.length) pages.push(pageToText(it));
  }
  return pages.join('\n\n');
}
module.exports = pdfToText; module.exports.pageToText = pageToText;
