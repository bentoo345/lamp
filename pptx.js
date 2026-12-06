// Minimal .pptx reader (no extra dependencies): slide text in presentation order, plus the first picture on each slide.
const zlib = require('zlib');
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a .pptx file');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = {};
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl), ds = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    files[name] = () => method === 0 ? buf.subarray(ds, ds + csize) : zlib.inflateRawSync(buf.subarray(ds, ds + csize));
    p += 46 + nl + el + cl;
  }
  return files;
}
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&amp;/g, '&');
const attr = (tag, a) => { const m = new RegExp('\\b' + a + '="([^"]*)"').exec(tag); return m ? dec(m[1]) : ''; };
const rels = (z, f) => { const o = {}; if (z[f]) for (const m of z[f]().toString('utf8').matchAll(/<Relationship\b[^>]*>/g)) o[attr(m[0], 'Id')] = attr(m[0], 'Target'); return o; };
const resolve = (base, t) => { if (t.startsWith('/')) return t.slice(1); const parts = base.split('/'); parts.pop(); for (const s of t.split('/')) s === '..' ? parts.pop() : parts.push(s); return parts.join('/'); };
module.exports = buf => {
  const z = unzip(buf);
  if (!z['ppt/presentation.xml']) throw new Error('This does not look like a PowerPoint (.pptx) file. Old .ppt files must be saved as .pptx first.');
  const pr = rels(z, 'ppt/_rels/presentation.xml.rels'), slides = [];
  for (const m of z['ppt/presentation.xml']().toString('utf8').matchAll(/<p:sldId\b[^>]*>/g)) {
    const t = pr[attr(m[0], 'r:id')]; if (!t) continue;
    const path = resolve('ppt/presentation.xml', t); if (!z[path]) continue;
    const xml = z[path]().toString('utf8'), rl = rels(z, path.replace(/([^/]+)$/, '_rels/$1.rels'));
    const shapes = [...xml.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/g)].map(sp => [...sp[0].matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)].map(a => [...a[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>|<a:br\s*\/>/g)].map(x => x[1] === undefined ? '\n' : dec(x[1])).join('').trim()).filter(Boolean).join('\n')).filter(Boolean);
    let img = null;
    for (const b of xml.matchAll(/<a:blip\b[^>]*>/g)) {
      const tg = rl[attr(b[0], 'r:embed')]; if (!tg) continue;
      const ip = resolve(path, tg), ext = (ip.match(/\.(\w+)$/) || [])[1];
      if (z[ip] && /^(png|jpe?g|gif|webp)$/i.test(ext)) { img = { ext: ext.toLowerCase(), data: z[ip]() }; break; }
    }
    slides.push({ text: shapes.join('\n\n'), img });
  }
  return slides;
};
