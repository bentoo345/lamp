// Finds fonts so imported PowerPoints look right. Office for Mac keeps Calibri and friends inside its own app, where other
// apps cannot see them; those (and fonts added in LAMP) are served to the app's pages through /fonts.css.
const fs = require('fs'), path = require('path'), os = require('os');
const H = os.homedir();
const WIN = process.env.WINDIR || 'C:\\Windows', LOCAL = process.env.LOCALAPPDATA || path.join(H, 'AppData/Local');
const HIDDEN = [   // not visible to other apps: LAMP has to serve these itself
  ...['PowerPoint', 'Word', 'Excel'].map(a => `/Applications/Microsoft ${a}.app/Contents/Resources/DFonts`),
  path.join(H, 'Library/Group Containers/UBF8T346G9.Office/FontCache/4/CloudFonts'),
  path.join(LOCAL, 'Microsoft/FontCache/4/CloudFonts')   // Office on Windows
];
const INSTALLED = ['/System/Library/Fonts', '/System/Library/Fonts/Supplemental', '/Library/Fonts', path.join(H, 'Library/Fonts'),
  path.join(WIN, 'Fonts'), path.join(LOCAL, 'Microsoft/Windows/Fonts'), '/usr/share/fonts', '/usr/local/share/fonts', path.join(H, '.local/share/fonts')];   // usable by name already

// family and style names from a .ttf/.otf/.ttc file's "name" table
function namesOf(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const read = (pos, len) => { const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, pos); return b; };
    const head = read(0, 12), ttc = head.toString('latin1', 0, 4) === 'ttcf';
    const starts = ttc ? Array.from({ length: Math.min(head.readUInt32BE(8), 40) }, (_, i) => read(12 + i * 4, 4).readUInt32BE(0)) : [0];
    return starts.map(start => {
      const n = read(start + 4, 2).readUInt16BE(0), dir = read(start + 12, n * 16);
      for (let i = 0; i < n; i++) {
        if (dir.toString('latin1', i * 16, i * 16 + 4) !== 'name') continue;
        const t = read(dir.readUInt32BE(i * 16 + 8), dir.readUInt32BE(i * 16 + 12)), so = t.readUInt16BE(4), out = {};
        for (let r = 0; r < t.readUInt16BE(2); r++) {
          const o = 6 + r * 12, pf = t.readUInt16BE(o), lang = t.readUInt16BE(o + 4), id = t.readUInt16BE(o + 6);
          if (![1, 2, 4, 16].includes(id) || !(pf === 1 || pf === 3)) continue;
          const raw = t.subarray(so + t.readUInt16BE(o + 10), so + t.readUInt16BE(o + 10) + t.readUInt16BE(o + 8));
          const s = pf === 3 ? Buffer.from(raw).swap16().toString('utf16le') : raw.toString('latin1');
          if (!out[id] || (pf === 3 && lang === 0x409)) out[id] = s;
        }
        const tags = Array.from({ length: n }, (_, k) => dir.toString('latin1', k * 16, k * 16 + 4));
        return out[1] ? { family: out[1], style: out[2] || '', full: out[4] || '', typo: out[16] || '', at: start, variable: tags.includes('fvar') } : null;
      }
      return null;
    }).filter(Boolean);
  } catch { return []; } finally { fs.closeSync(fd); }
}
const walk = (dir, depth = 0) => { try { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (depth < 2 ? walk(path.join(dir, e.name), depth + 1) : []) : /\.(ttf|otf|ttc)$/i.test(e.name) ? [path.join(dir, e.name)] : []); } catch { return []; } };

module.exports = own => {
  let cache = null, v = 1;
  const scan = () => {
    if (cache) return cache;
    const served = [], all = [], families = new Set();
    for (const dir of [...HIDDEN, own]) for (const file of walk(dir)) {   // own folder last, so its fonts win
      if (/\.ttc$/i.test(file)) { for (const n of namesOf(file)) all.push({ file, ...n }); continue; }
      const m = path.basename(file).match(/^pptx~(.+)~(\w+)\.\w+$/);   // taken from a PowerPoint: known by the name the slides use
      for (const n of m ? [{ family: decodeURIComponent(m[1]), style: m[2], pptx: true, at: 0 }] : namesOf(file)) { served.push({ file, ...n }); all.push({ file, ...n }); families.add(n.family); }
    }
    for (const dir of INSTALLED) for (const file of walk(dir)) for (const n of namesOf(file)) if (!n.family.startsWith('.')) { families.add(n.family); all.push({ file, ...n }); if (!/\.ttc$/i.test(file)) served.push({ file, ...n, sys: true }); }   // sys: only other devices need these sent
    return (cache = { served, all, families: [...families].sort((a, b) => a.localeCompare(b)) });
  };
  const q = s => s.replace(/['\\\n]/g, '');
  const named = new Set();   // files handed to phones under another name
  return {
    get v() { return v; },
    list: () => scan().families,
    // the fonts the slide editor needs for these names (see deckfonts.js)
    forEditor: (names, text) => require('./deckfonts').pick(scan().all, names, text),
    missing: used => { const have = new Set(scan().families.map(f => f.toLowerCase())); return used.filter(f => !have.has(String(f).toLowerCase())); },
    aliased: i => named.has(i),
    css: only => { const all = scan().served, bold = f => /bold/i.test(f.style), ital = f => /italic|oblique/i.test(f.style);
      // slides often name one weight ("Poppins Bold"): phones need that name pointed at the right file
      const { norm, WEIGHT } = require('./deckfonts'), have = new Set(all.map(f => f.family)), extra = [];
      for (const n of only || []) {
        if (have.has(n)) continue;
        let i = all.findIndex(f => norm(f.full) === norm(n) || norm(f.family + f.style) === norm(n)), vary = '';
        const m = n.match(/^(.*?)[\s-]+(thin|(?:extra|ultra)[\s-]?light|light|medium|(?:semi|demi)[\s-]?bold|(?:extra|ultra)[\s-]?bold|bold|black|heavy)$/i);
        if (i < 0 && m) { i = all.findIndex(f => f.variable && !ital(f) && norm(f.typo || f.family) === norm(m[1])); vary = `font-variation-settings:'wght' ${WEIGHT[m[2].toLowerCase().replace(/[\s-]/g, '')]};`; }
        if (i >= 0) { named.add(i); extra.push(`@font-face{font-family:'${q(n)}';src:url('/fonts/${i}?v=${v}');font-weight:1 1000;${vary}}`); }
      }
      return extra.concat(all.map((f, i) => {
        if (only ? !only.has(f.family) : f.sys) return '';
        // an embedded face with no bold partner covers every weight, so "Imbue Bold" marked bold is not thickened twice
        const alone = f.pptx && !bold(f) && !all.some(o => o.pptx && o.family === f.family && bold(o) && ital(o) === ital(f));
        return `@font-face{font-family:'${q(f.family)}';src:url('/fonts/${i}?v=${v}');font-weight:${alone ? '1 1000' : bold(f) ? 700 : 400};font-style:${ital(f) ? 'italic' : 'normal'}}`;
      })).filter(Boolean).join('\n'); },
    // keeps a font found inside a PowerPoint; installed fonts are never replaced, and of two copies the fuller (larger) one stays
    addEmbedded(family, style, data) {
      const file = path.join(own, `pptx~${encodeURIComponent(family)}~${style}.${data.toString('latin1', 0, 4) === 'OTTO' ? 'otf' : 'ttf'}`);
      if (fs.existsSync(file)) { if (fs.statSync(file).size >= data.length) return false; }
      else if (scan().served.some(f => f.family === family && !f.pptx) || (scan().families.includes(family) && !scan().served.some(f => f.family === family))) return false;
      fs.mkdirSync(own, { recursive: true }); fs.writeFileSync(file, data); cache = null; v++; return true;
    },
    familyOf: i => { const f = scan().served[i]; return f && f.family; },
    file: i => { const f = scan().served[i]; return f && f.file; },
    add: (name, data) => { fs.mkdirSync(own, { recursive: true }); fs.writeFileSync(path.join(own, path.basename(name)), data); cache = null; v++; }
  };
};
