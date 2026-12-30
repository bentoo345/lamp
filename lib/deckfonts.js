// The slide editor only finds a font by its family name, but slides often name a single weight ("Poppins Bold",
// "Imbue Ultra-Bold"). Each such font is handed over renamed to exactly what the slide asks for; a variable font
// is first cut to that weight.
const fs = require('fs');
const WEIGHT = { thin: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
const norm = s => String(s || '').toLowerCase().replace(/[\s_-]/g, '').replace('ultra', 'extra').replace('demi', 'semi').replace(/regular$/, '');
const STYLE = { regular: 'Regular', bold: 'Bold', italic: 'Italic', bolditalic: 'Bold Italic' };
// one face of a .ttf/.otf/.ttc as a font of its own, with a new name table
function rename(buf, start, family, style) {
  const n = buf.readUInt16BE(start + 4), tables = [];
  for (let i = 0; i < n; i++) { const o = start + 12 + i * 16; tables.push([buf.toString('latin1', o, o + 4), buf.subarray(buf.readUInt32BE(o + 8), buf.readUInt32BE(o + 8) + buf.readUInt32BE(o + 12))]); }
  const names = [[1, family], [2, style], [3, family + ' ' + style], [4, style === 'Regular' ? family : family + ' ' + style], [6, (family + '-' + style).replace(/[^A-Za-z0-9-]/g, '')]].map(([id, s]) => [id, Buffer.from(s, 'utf16le').swap16()]);
  const head = Buffer.alloc(6 + names.length * 12); head.writeUInt16BE(names.length, 2); head.writeUInt16BE(head.length, 4);
  let at = 0; names.forEach(([id, s], i) => { const o = 6 + i * 12; [3, 1, 0x409, id, s.length, at].forEach((v, j) => head.writeUInt16BE(v, o + j * 2)); at += s.length; });
  const i = tables.findIndex(t => t[0] === 'name'), table = Buffer.concat([head, ...names.map(x => x[1])]); if (i < 0) tables.push(['name', table]); else tables[i][1] = table;
  const dir = Buffer.alloc(12 + tables.length * 16); buf.copy(dir, 0, start, start + 4); dir.writeUInt16BE(tables.length, 4);
  const log = Math.floor(Math.log2(tables.length)); dir.writeUInt16BE(16 << log, 6); dir.writeUInt16BE(log, 8); dir.writeUInt16BE(tables.length * 16 - (16 << log), 10);
  const out = [dir]; let off = dir.length;
  tables.sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(([tag, data], k) => {
    const padded = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]), o = 12 + k * 16; let sum = 0;
    for (let p = 0; p < padded.length; p += 4) sum = (sum + padded.readUInt32BE(p)) >>> 0;
    dir.write(tag, o, 'latin1'); dir.writeUInt32BE(sum, o + 4); dir.writeUInt32BE(off, o + 8); dir.writeUInt32BE(data.length, o + 12); out.push(padded); off += padded.length;
  });
  return Buffer.concat(out);
}
async function instance(file, wght, text) {
  const buf = fs.readFileSync(file), axes = {};
  const n = buf.readUInt16BE(4);
  for (let i = 0; i < n; i++) if (buf.toString('latin1', 12 + i * 16, 16 + i * 16) === 'fvar') {
    const f = buf.readUInt32BE(20 + i * 16), first = f + buf.readUInt16BE(f + 4), count = buf.readUInt16BE(f + 8), size = buf.readUInt16BE(f + 10);
    for (let a = 0; a < count; a++) { const o = first + a * size, tag = buf.toString('latin1', o, o + 4), fixed = p => buf.readInt32BE(o + p) / 65536; axes[tag] = tag === 'wght' ? Math.max(fixed(4), Math.min(fixed(12), wght)) : fixed(8); }
  }
  let chars = text || '';   // Latin, Greek and punctuation, plus whatever the slides use
  for (const [a, b] of [[32, 591], [880, 1023], [8192, 8303], [8352, 8399], [8448, 8527]]) for (let c = a; c <= b; c++) chars += String.fromCharCode(c);
  return require('subset-font')(buf, chars, { targetFormat: 'sfnt', variationAxes: axes });
}
// all: every installed face {file, at, family, style, full, typo, variable, pptx}. Returns [{key, data()}]
function pick(all, wanted, text) {
  const out = new Map(), lower = s => String(s).toLowerCase();
  const add = (key, data) => out.set(key, { key, data });
  const renamed = (f, name, style) => add(`${f.file}#${f.at}>${name} ${style}`, async () => rename(fs.readFileSync(f.file), f.at, name, style));
  const cut = (f, name, wght, style) => add(`${f.file}@${wght}>${name} ${style}`, async () => rename(await instance(f.file, wght, text), 0, name, style));
  for (const name of (wanted || []).slice(0, 60)) {
    const exact = all.filter(f => lower(f.family) === lower(name)), inside = exact.filter(f => f.pptx);
    const italic = /italic/i.test(name), m = name.match(/^(.*?)[\s-]+(thin|(?:extra|ultra)[\s-]?light|light|regular|medium|(?:semi|demi)[\s-]?bold|(?:extra|ultra)[\s-]?bold|bold|black|heavy)(?:[\s-]+italic)?$/i);
    const variable = f => f.variable && /italic/i.test(f.file) === italic;
    const whole = all.find(f => variable(f) && norm(f.typo || f.family) === norm(name));
    if (inside.length) inside.forEach(f => renamed(f, name, STYLE[lower(f.style).replace(/\s/g, '')] || 'Regular'));   // carried by the PowerPoint itself
    else if (whole) { cut(whole, name, 400, italic ? 'Italic' : 'Regular'); cut(whole, name, 700, italic ? 'Bold Italic' : 'Bold'); }
    else if (exact.length) {   // Word, Excel, PowerPoint and the system each keep a copy: the editor refuses a second one
      const seen = new Set();
      for (const f of exact) { const face = lower(f.full || f.style); if (!seen.has(face)) { seen.add(face); add(f.file, async () => fs.readFileSync(f.file)); } }
    }
    else {
      const one = all.find(f => !f.variable && (norm(f.full) === norm(name) || norm(f.family + f.style) === norm(name)));
      const base = m && all.find(f => variable(f) && norm(f.typo || f.family) === norm(m[1]));
      if (one) renamed(one, name, italic ? 'Italic' : 'Regular');
      else if (base) cut(base, name, WEIGHT[lower(m[2]).replace(/[\s-]/g, '')], italic ? 'Italic' : 'Regular');
    }
  }
  return [...out.values()].slice(0, 60);
}
module.exports = { pick, rename, norm, WEIGHT };
