// Native .pptx reader (no dependencies). Turns every slide into editable elements: boxes (text boxes and shapes), pictures,
// with position, size, fonts, sizes, colours, alignment and backgrounds, following the master > layout > slide inheritance.
// Positions are % of the slide; font sizes and slide size are in points. Pictures are handed to `store` and referenced by id.
const zlib = require('zlib'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
// TIFF/HEIC pictures (common when pasting on a Mac) cannot be shown by the app: convert with sips, which is part of macOS
function toPng(data, ext) {
  if (process.platform !== 'darwin') return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gid-')), a = path.join(dir, 'in.' + ext), b = path.join(dir, 'out.png');
  try { fs.writeFileSync(a, data); execFileSync('sips', ['-s', 'format', 'png', a, '--out', b], { stdio: 'ignore' }); return fs.readFileSync(b); }
  catch { return null; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a .pptx file');
  const n = buf.readUInt16LE(e + 10); let left = 1.5e9, p = buf.readUInt32LE(e + 16); const files = Object.create(null);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl), ds = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    files[name] = () => { if (method === 0) return buf.subarray(ds, ds + csize); try { const d = zlib.inflateRawSync(buf.subarray(ds, ds + csize), { maxOutputLength: Math.max(1, Math.min(left, /\.(xml|rels)$/i.test(name) ? 1e8 : 5e8)) }); left -= d.length; return d; } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? new Error('That file is too large once unpacked.') : e; } };   // a small file can unpack to more than this computer can hold
    p += 46 + nl + el + cl;
  }
  return files;
}
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCodePoint(parseInt(c, 16))).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&amp;/g, '&');
// ---- tiny XML tree: {n: tag, a: attributes, c: children, t: text}
function xml(s) {
  const root = { n: '#', a: {}, c: [] }, st = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[2]) { if (st.length > 1) st.pop(); }
    else if (m[3]) {
      const a = {}; for (const x of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1]] = dec(x[2] !== undefined ? x[2] : x[3]);
      const el = { n: m[3], a, c: [] }; st[st.length - 1].c.push(el); if (!m[5]) st.push(el);
    } else { const t = m[6] !== undefined ? m[6] : m[1]; if (t !== undefined) { const top = st[st.length - 1]; top.t = (top.t || '') + dec(t); } }
  }
  return root.c[0];
}
const kid = (e, n) => e && e.c.find(x => x.n === n), kids = (e, n) => e ? e.c.filter(x => x.n === n) : [];
const at = (e, ...ns) => { for (const n of ns) { e = kid(e, n); if (!e) return null; } return e; };
const nv = (v, d) => v === undefined || v === '' || isNaN(+v) ? d : +v;
const first = (arr, f) => { for (const x of arr) { const v = f(x); if (v !== undefined && v !== null) return v; } };
// ---- colour
const PRST = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080' };
const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
const fromHsl = ([h, s, l]) => { if (!s) return [l, l, l].map(v => Math.round(v * 255)); const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255)); };
const lin = (x, k, add) => Math.round(255 * Math.pow(Math.pow(x / 255, 2.2) * k + add, 1 / 2.2));
function colour(c, ctx, ph) {
  if (!c) return null; let h = '000000';
  if (c.n === 'a:srgbClr') h = c.a.val || h; else if (c.n === 'a:sysClr') h = c.a.lastClr || (c.a.val === 'window' ? 'FFFFFF' : '000000');
  else if (c.n === 'a:prstClr') h = PRST[c.a.val] || '000000';
  else if (c.n === 'a:schemeClr') { let v = c.a.val; if (v === 'phClr') { if (ph) return ph; v = 'tx1'; } v = ctx.map[v] || v; h = ctx.theme.colors[v] || '000000'; }
  else return null;
  let rgb = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0), alpha = 1;
  for (const m of c.c) {
    const v = nv(m.a.val, 0) / 100000;
    if (m.n === 'a:lumMod' || m.n === 'a:lumOff') { const x = toHsl(rgb); x[2] = Math.max(0, Math.min(1, m.n === 'a:lumMod' ? x[2] * v : x[2] + v)); rgb = fromHsl(x); }
    else if (m.n === 'a:satMod') { const x = toHsl(rgb); x[1] = Math.max(0, Math.min(1, x[1] * v)); rgb = fromHsl(x); }
    else if (m.n === 'a:tint') rgb = rgb.map(x => lin(x, v, 1 - v));   // tint/shade blend in linear light, as PowerPoint does
    else if (m.n === 'a:shade') rgb = rgb.map(x => lin(x, v, 0));
    else if (m.n === 'a:alpha') alpha = v;
  }
  return alpha < 1 ? `rgba(${rgb.join(',')},${+alpha.toFixed(2)})` : '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
}
const solid = (e, ctx, ph) => e && colour(e.c.find(x => /^a:(srgb|scheme|sys|prst)Clr$/.test(x.n)), ctx, ph);
// fill of a spPr-like node: {css}, {pic: relId}, 'none' or undefined (not specified)
function fillOf(sp, ctx, ph) {
  if (!sp) return;
  for (const f of sp.c) {
    if (f.n === 'a:noFill') return 'none';
    if (f.n === 'a:solidFill') { const c = solid(f, ctx, ph); if (c) return { css: c }; }
    if (f.n === 'a:gradFill') {
      const stops = kids(kid(f, 'a:gsLst'), 'a:gs').map(g => [nv(g.a.pos, 0) / 1000, solid(g, ctx, ph)]).filter(g => g[1]); if (!stops.length) continue;
      const lin = kid(f, 'a:lin'), list = stops.map(([p, c]) => `${c} ${p}%`).join(',');
      return { css: kid(f, 'a:path') ? `radial-gradient(circle,${list})` : `linear-gradient(${Math.round(nv(lin && lin.a.ang, 5400000) / 60000 + 90)}deg,${list})` };
    }
    if (f.n === 'a:blipFill') { const b = kid(f, 'a:blip'); if (b && b.a['r:embed']) return { pic: b.a['r:embed'] }; }
  }
}
// ---- theme, masters, layouts
const rels = (z, f) => { const o = {}; if (z[f]) for (const r of kids(xml(z[f]().toString('utf8')), 'Relationship')) o[r.a.Id] = r.a.Target; return o; };
const resolve = (base, t) => { if (t.startsWith('/')) return t.slice(1); const parts = base.split('/'); parts.pop(); for (const s of t.split('/')) s === '..' ? parts.pop() : s !== '.' && parts.push(s); return parts.join('/'); };
const relsPath = p => p.replace(/([^/]+)$/, '_rels/$1.rels');
const load = (z, p) => z[p] ? xml(z[p]().toString('utf8')) : null;
function themeOf(z, p) {
  const t = load(z, p), colors = {}, fonts = { major: 'Calibri', minor: 'Calibri' }; if (!t) return { colors, fonts };
  for (const c of (at(t, 'a:themeElements', 'a:clrScheme') || { c: [] }).c) { const v = c.c[0]; if (v) colors[c.n.replace('a:', '')] = v.n === 'a:sysClr' ? v.a.lastClr : v.a.val; }
  const fs = at(t, 'a:themeElements', 'a:fontScheme');
  for (const k of ['major', 'minor']) { const l = at(fs, 'a:' + k + 'Font', 'a:latin'); if (l && l.a.typeface) fonts[k] = l.a.typeface; }
  return { colors, fonts, bgs: (at(t, 'a:themeElements', 'a:fmtScheme', 'a:bgFillStyleLst') || { c: [] }).c };
}
const phKey = sp => { const ph = at(sp, 'p:nvSpPr', 'p:nvPr', 'p:ph') || at(sp, 'p:nvPicPr', 'p:nvPr', 'p:ph'); return ph ? { type: ph.a.type || 'body', idx: ph.a.idx } : null; };
const isTitle = t => t === 'title' || t === 'ctrTitle';
const treeOf = part => at(part, 'p:cSld', 'p:spTree');
function matchPh(tree, k, strict) {   // the layout/master placeholder a slide placeholder inherits from
  if (!tree || !k) return null; const all = tree.c.filter(s => (s.n === 'p:sp' || s.n === 'p:pic') && phKey(s));
  return (k.idx !== undefined && all.find(s => phKey(s).idx === k.idx && (strict || true))) || all.find(s => { const q = phKey(s); return isTitle(q.type) ? isTitle(k.type) : q.type === k.type && (k.type !== 'body' || q.idx === undefined || true); }) ||
    (!isTitle(k.type) && all.find(s => phKey(s).type === 'body')) || null;
}
const xf = sp => { const x = at(sp, 'p:spPr', 'a:xfrm') || at(sp, 'p:xfrm'); if (!x) return null; const o = kid(x, 'a:off'), e = kid(x, 'a:ext'); return o && e ? { x: +o.a.x, y: +o.a.y, cx: +e.a.cx, cy: +e.a.cy, rot: nv(x.a.rot, 0) / 60000 } : null; };
// ---- fonts embedded in the file: raw TrueType/OpenType, or wrapped in an EOT header (Canva, Google Slides exports).
// PowerPoint's own embedding is usually MTX-compressed, which is not read here (those are listed as missing).
const isFont = d => d.length > 12 && (d.readUInt32BE(0) === 0x00010000 || /^(OTTO|true)$/.test(d.toString('latin1', 0, 4)));
function fontData(b) {
  if (isFont(b)) return b;
  if (b.length < 82 || b.readUInt16LE(34) !== 0x504c) return null;
  const size = b.readUInt32LE(4), flags = b.readUInt32LE(12); if (flags & 4 || size > b.length) return null;
  let d = b.subarray(b.length - size); if (flags & 0x10000000) d = Buffer.from(d.map(x => x ^ 0x50));
  return isFont(d) ? d : null;
}
// a "freeform" that is only a rectangle over the whole shape (how Canva writes its pictures) needs no warning
const isRect = g => { const paths = kids(kid(g, 'a:pathLst'), 'a:path'); if (paths.length !== 1) return false; const p = paths[0];
  return p.c.every(c => /^a:(moveTo|lnTo|close)$/.test(c.n)) && p.c.flatMap(c => c.c).every(q => [0, +p.a.w].some(v => Math.abs(v - q.a.x) <= 2) && [0, +p.a.h].some(v => Math.abs(v - q.a.y) <= 2)); };
// ---- slide transition -> the nearest one LAMP has. Newer PowerPoint wraps it in AlternateContent (the Choice has the exact timing)
const TR = { fade: 'fade', dissolve: 'fade', morph: 'fade', push: 'push', cover: 'push', pull: 'push', pan: 'push', wipe: 'wipe', split: 'wipe', strips: 'wipe', zoom: 'zoom', newsflash: 'zoom', cut: 'none' };
function transitionOf(slide) {
  const alt = slide.c.find(n => n.n === 'mc:AlternateContent' && n.c.some(c => kid(c, 'p:transition')));
  const t = kid(slide, 'p:transition') || (alt && kid(alt.c.find(c => kid(c, 'p:transition')), 'p:transition'));
  const fx = t && t.c.find(c => !/:(sndAc|extLst)$/.test(c.n)); if (!fx) return null;
  let tr = TR[fx.n.replace(/^.*:/, '')] || 'fade'; if (tr === 'push' && fx.a.dir === 'u') tr = 'up';
  const ms = nv(t.a['p14:dur'], 0);
  return { tr, trd: ms ? Math.max(.1, Math.min(3, ms / 1000)) : ({ slow: 1.2, med: .8 })[t.a.spd] || .5 };
}
// ---- animations inside a slide (the main click sequence) -> per shape: {k: click, fx, out, dir, pr: [first, last paragraph], dl, d}
module.exports.transition = s => (transitionOf(xml(s)) || {}).tr;
function* deep(n) { for (const c of (n && n.c) || []) { if (c.n === 'mc:Fallback' && n.c.some(x => x.n === 'mc:Choice')) continue; yield c; yield* deep(c); } }
const find = (n, f) => { for (const x of deep(n)) if (f(x)) return x; return null; }, all = (n, f) => [...deep(n)].filter(f);
const FX = { 1: 'appear', 2: 'fly', 7: 'fly', 12: 'fly', 26: 'fly', 10: 'fade', 22: 'wipe', 23: 'zoom', 53: 'zoom', 37: 'up', 42: 'up', 47: 'down',
  3: 'blinds', 14: 'blinds', 5: 'checker', 4: 'box', 13: 'box', 6: 'circle', 8: 'diamond', 9: 'fade', 16: 'split', 18: 'strips', 20: 'wedge', 21: 'wheel', 17: 'stretch', 31: 'grow' };   // PowerPoint preset numbers -> our effects
// an animation path ("M 0 0 L 0.25 0 C ... E", in slide widths and heights) -> points
function pathPoints(str) {
  const t = String(str || '').match(/[MLCZE]|-?(\d+\.?\d*|\.\d+)(e-?\d+)?/gi) || [], pts = [[0, 0]]; let cmd = 'L', i = 0, at = [0, 0];
  const next = rel => [0, 1].map(j => +t[i++] + (rel ? at[j] : 0));
  while (i < t.length) {
    if (/^[a-z]$/i.test(t[i])) { cmd = t[i++]; if (/[ze]/i.test(cmd)) { if (/z/i.test(cmd)) pts.push(pts[0]); continue; } }
    const rel = cmd !== cmd.toUpperCase();
    if (/c/i.test(cmd)) { const p = at, a = next(rel), b = next(rel), c = next(rel); for (let s = 1; s <= 8; s++) { const u = s / 8, v = 1 - u; pts.push([0, 1].map(j => v * v * v * p[j] + 3 * v * v * u * a[j] + 3 * v * u * u * b[j] + u * u * u * c[j])); } at = c; }
    else { at = next(rel); pts.push(at); }
  }
  return pts.filter(p => p.every(Number.isFinite));
}
// emphasis and motion paths: what the shape does while it stays on the slide
function emphasis(e, a) {
  const id = +e.a.presetID, rot = find(e, n => n.n === 'p:animRot'), sc = find(e, n => n.n === 'p:animScale'), mo = find(e, n => n.n === 'p:animMotion');
  a.em = 1;
  if (mo) { a.fx = 'path'; a.path = pathPoints(mo.a.path); }
  else if (id === 32) a.fx = 'teeter';
  else if (id === 26) a.fx = 'pulse';
  else if (rot) { a.fx = 'spin'; a.by = nv(rot.a.by, 21600000) / 60000; }
  else if (sc) { const by = kid(sc, 'p:by') || kid(sc, 'p:to'); a.fx = 'size'; a.sx = nv(by && by.a.x, 150000) / 1e5; a.sy = nv(by && by.a.y, 150000) / 1e5; }
  else a.fx = id === 9 ? 'dim' : 'pulse';
}
function animationsOf(slide, skip) {
  const seq = find(slide, n => n.n === 'p:cTn' && n.a.nodeType === 'mainSeq'), out = []; let click = 0;
  const list = kid(seq, 'p:childTnLst');
  ((list && list.c) || []).flatMap(n => n.n === 'mc:AlternateContent' ? ((kid(n, 'mc:Choice') || { c: [] }).c) : [n]).filter(n => n.n === 'p:par').forEach((group, g) => {
    const fx = all(group, n => n.n === 'p:cTn' && n.a.presetClass); if (!fx.length) return;
    const k = g === 0 && fx[0].a.nodeType !== 'clickEffect' ? 0 : ++click;
    let start = 0, end = 0;
    for (const e of fx) {
      if (e.a.nodeType === 'afterEffect') start = end;
      const cond = at(e, 'p:stCondLst', 'p:cond'), delay = nv(cond && cond.a.delay, 0) / 1000, dur = Math.max(0, ...all(e, n => n.n === 'p:cTn').map(n => nv(n.a.dur, 0))) / 1000;
      end = Math.max(end, start + delay + dur);
      if (!['entr', 'exit', 'emph', 'path'].includes(e.a.presetClass)) { skip('animations of an unknown kind (not played)'); continue; }
      const seen = new Set();
      for (const t of all(e, n => n.n === 'p:spTgt')) {
        const rg = find(t, n => n.n === 'p:pRg'), key = t.a.spid + ':' + (rg ? rg.a.st + '-' + rg.a.end : ''); if (seen.has(key)) continue; seen.add(key);
        const a = { k, fx: FX[+e.a.presetID] || 'fade', dl: +(start + delay).toFixed(2), d: dur > .002 ? +dur.toFixed(2) : 0 };
        if (e.a.presetClass === 'exit') a.out = 1;
        if (['fly', 'wipe', 'blinds', 'split'].includes(a.fx)) a.dir = nv(e.a.presetSubtype, 0);
        if (e.a.presetClass === 'emph' || e.a.presetClass === 'path') emphasis(e, a);
        out.push({ spid: t.a.spid, pr: rg ? [+rg.a.st, +rg.a.end] : null, a });
      }
    }
  });
  return out;
}
// ---- the reader
module.exports.unzip = unzip;
module.exports.parse = function parse(buf, store) {
  const z = unzip(buf); if (!z['ppt/presentation.xml']) throw new Error('This does not look like a PowerPoint (.pptx) file. Old .ppt files must be saved as .pptx first.');
  const pres = load(z, 'ppt/presentation.xml'), pr = rels(z, 'ppt/_rels/presentation.xml.rels'), sz = kid(pres, 'p:sldSz');
  const SW = nv(sz && sz.a.cx, 12192000), SH = nv(sz && sz.a.cy, 6858000), PT = 12700, dts = kid(pres, 'p:defaultTextStyle');
  const skipped = {}, skip = k => skipped[k] = (skipped[k] || 0) + 1, assets = {}, fontsUsed = new Set();
  const asset = (part, rid) => {   // a picture inside the file -> stored once, referenced by id
    const t = rels(z, relsPath(part))[rid]; if (!t) return null; const p = resolve(part, t), ext = (p.match(/\.(\w+)$/) || [])[1];
    if (assets[p]) return assets[p];
    let e = (ext || '').toLowerCase(), data = z[p] && z[p]();
    if (data && /^(tiff?|heic|bmp)$/.test(e)) { data = toPng(data, e); e = 'png'; }
    if (!data || !/^(png|jpe?g|gif|webp|svg)$/.test(e)) { skip('pictures in formats the app cannot show (' + (ext || '?') + ')'); return null; }
    return (assets[p] = store(e, data, p.split('/').pop()));
  };
  const parts = {};   // cache: master/layout with theme and colour map
  const partOf = p => parts[p] || (parts[p] = { path: p, xml: load(z, p), rels: rels(z, relsPath(p)) });
  const slides = [], embedded = [];
  for (const ef of kids(kid(pres, 'p:embeddedFontLst'), 'p:embeddedFont')) {
    const family = (kid(ef, 'p:font') || { a: {} }).a.typeface; if (!family) continue;
    for (const style of ['regular', 'bold', 'italic', 'boldItalic']) {
      const r = kid(ef, 'p:' + style), t = r && pr[r.a['r:id']], f = t && z[resolve('ppt/presentation.xml', t)], data = f && fontData(f());
      if (data) embedded.push({ family, style, data });
    }
  }
  for (const sid of kids(kid(pres, 'p:sldIdLst'), 'p:sldId')) {
    const spath = pr[sid.a['r:id']] && resolve('ppt/presentation.xml', pr[sid.a['r:id']]); if (!spath || !z[spath]) continue;
    const sx = load(z, spath), srel = rels(z, relsPath(spath));
    const lay = Object.values(srel).map(t => resolve(spath, t)).find(p => /slideLayouts\//.test(p)), L = lay && partOf(lay);
    const mp = L && Object.values(L.rels).map(t => resolve(lay, t)).find(p => /slideMasters\//.test(p)), M = mp && partOf(mp);
    const tp = M && Object.values(M.rels).map(t => resolve(mp, t)).find(p => /theme\//.test(p));
    const theme = tp ? (parts[tp] || (parts[tp] = { path: tp, ...themeOf(z, tp) })) : { colors: {}, fonts: { major: 'Calibri', minor: 'Calibri' } };
    const cm = M && at(M.xml, 'p:clrMap'), map = {}; if (cm) Object.assign(map, cm.a); const ctx = { theme, map };
    const mTree = M && treeOf(M.xml), lTree = L && treeOf(L.xml), sTree = treeOf(sx), tx = M && kid(M.xml, 'p:txStyles');
    const fontOf = f => f === '+mj-lt' ? theme.fonts.major : f === '+mn-lt' ? theme.fonts.minor : f;
    const els = [], shapes = {};   // shape id -> the elements made from it
    // --- one text body -> paragraphs
    function paras(sp, ph, chainShapes, ctxStyle) {
      const tb = kid(sp, 'p:txBody'); if (!tb) return null;
      const styleSrc = ph ? (isTitle(ph.type) ? kid(tx, 'p:titleStyle') : /^(dt|ftr|sldNum)$/.test(ph.type) ? kid(tx, 'p:otherStyle') : kid(tx, 'p:bodyStyle')) : null;
      const chain = [kid(tb, 'a:lstStyle'), ...chainShapes.map(s => at(s, 'p:txBody', 'a:lstStyle')), styleSrc, dts].filter(Boolean);
      const bps = [kid(tb, 'a:bodyPr'), ...chainShapes.map(s => at(s, 'p:txBody', 'a:bodyPr'))].filter(Boolean);
      const bp = x => first(bps, b => b.a[x]);
      const auto = kid(bps[0], 'a:normAutofit'), scale = auto ? nv(auto.a.fontScale, 100000) / 100000 : 1, less = auto ? nv(auto.a.lnSpcReduction, 0) / 100000 : 0;
      const out = [];
      for (const [pi, p] of kids(tb, 'a:p').entries()) {
        const ppr = kid(p, 'a:pPr'), lvl = nv(ppr && ppr.a.lvl, 0), lv = chain.map(c => kid(c, 'a:lvl' + (lvl + 1) + 'pPr')).filter(Boolean), pps = [ppr, ...lv].filter(Boolean), lvShape = [kid(tb, 'a:lstStyle'), ...chainShapes.map(s => at(s, 'p:txBody', 'a:lstStyle'))].filter(Boolean).map(c => kid(c, 'a:lvl' + (lvl + 1) + 'pPr')).filter(Boolean);
        const pa = n => first(pps, x => x.a[n]), pc = n => first(pps, x => kid(x, n));
        const dr = [...(ppr ? [kid(ppr, 'a:defRPr')] : []), ...lv.map(x => kid(x, 'a:defRPr'))].filter(Boolean), hi = n => lv.slice(0, n).length;
        const ln = pc('a:lnSpc'), sb = pc('a:spcBef'), sa = pc('a:spcAft');
        const spc = (e, size) => { const c = e && e.c[0]; return c ? (c.n === 'a:spcPts' ? nv(c.a.val, 0) / 100 : nv(c.a.val, 0) / 100000 * size * 1.2) : 0; };
        const para = { al: ({ ctr: 'c', r: 'r', just: 'j', dist: 'j' })[pa('algn')] || 'l', runs: [] };
        const ml = nv(pa('marL'), 0) / PT, ind = nv(pa('indent'), 0) / PT; if (ml) para.ml = +ml.toFixed(1); if (ind) para.ind = +ind.toFixed(1);
        if (ln && ln.c[0] && ln.c[0].n === 'a:spcPct') para.ls = nv(ln.c[0].a.val, 100000) / 100000;
        if (ln && ln.c[0] && ln.c[0].n === 'a:spcPts') para.lh = +(nv(ln.c[0].a.val, 0) / 100 * scale).toFixed(1);
        else if (less) para.ls = +((para.ls || 1) - less).toFixed(3);
        if (pc('a:buNone')) { /* none */ } else if (pc('a:buChar')) para.bu = pc('a:buChar').a.char || '•'; else if (pc('a:buAutoNum')) para.bu = '#';
        const runs = []; let size0 = 18;
        const add = (r, text) => {
          const rp = [kid(r, 'a:rPr'), ...dr].filter(Boolean), ra = n => first(rp, x => x.a[n]);
          const size = Math.round(nv(ra('sz'), 1800) / 100 * scale * 10) / 10; size0 = runs.length ? size0 : size;
          const lat = first(rp, x => kid(x, 'a:latin')), own = [kid(r, 'a:rPr'), ...(ppr ? [kid(ppr, 'a:defRPr')] : []), ...lvShape.map(x => kid(x, 'a:defRPr'))].filter(Boolean), fc = first(own, x => kid(x, 'a:solidFill')) || (ctxStyle.fontClr ? null : first(rp, x => kid(x, 'a:solidFill')));
          const run = { t: text, sz: size }, col = (fc && solid(fc, ctx)) || ctxStyle.fontClr || (first(rp, x => kid(x, 'a:solidFill')) && solid(first(rp, x => kid(x, 'a:solidFill')), ctx)) || '#000000';
          run.c = col; const f = lat && fontOf(lat.a.typeface); run.f = f || fontOf('+mn-lt');
          if (ra('b') === '1') run.b = 1; if (ra('i') === '1') run.i = 1; if (ra('u') && ra('u') !== 'none') run.u = 1;
          if (ra('cap') === 'all') run.up = 1; if (/Strike/.test(ra('strike') || '')) run.st = 1; if (nv(ra('baseline'), 0)) run.vs = nv(ra('baseline'), 0) > 0 ? 1 : -1;
          const hl = first(rp, x => kid(x, 'a:highlight')), hlc = hl && solid(hl, ctx); if (hlc) run.hl = hlc; if (nv(ra('spc'), 0)) run.sp = +(nv(ra('spc'), 0) / 100 * scale).toFixed(2);
          if (first(rp, x => at(x, 'a:effectLst', 'a:outerShdw'))) run.sh = 1;
          fontsUsed.add(run.f); runs.push(run);
        };
        for (const r of p.c) {
          if (r.n === 'a:r') add(r, (kid(r, 'a:t') || {}).t || ''); else if (r.n === 'a:br') add(r, '\n');
          else if (r.n === 'a:fld') { if (!/slidenum|datetime/.test(r.a.type || '')) add(r, (kid(r, 'a:t') || {}).t || ''); }
        }
        if (!runs.length) { const ep = kid(p, 'a:endParaRPr'); runs.push({ t: '', sz: Math.round(nv(ep && ep.a.sz, nv(first(dr, x => x.a.sz), 1800)) / 100 * scale * 10) / 10, c: '#000000', f: fontOf('+mn-lt') }); }
        para.runs = runs; size0 = runs[0].sz;
        const sbv = spc(sb, size0), sav = spc(sa, size0); if (sbv) para.sb = +sbv.toFixed(1); if (sav) para.sa = +sav.toFixed(1);
        const lines = [[]]; for (const r of runs) { if (r.t === '\n') lines.push([]); else lines[lines.length - 1].push(r); }
        lines.forEach((rs, i) => { const q = { ...para, pi, runs: rs.length ? rs : [{ ...runs[0], t: '' }] }; if (i) { delete q.sb; delete q.bu; } if (i < lines.length - 1) delete q.sa; out.push(q); });
      }
      const ins = [nv(bp('lIns'), 91440), nv(bp('tIns'), 45720), nv(bp('rIns'), 91440), nv(bp('bIns'), 45720)].map(v => +(v / PT).toFixed(1));
      return { paras: out, ins, va: ({ ctr: 'm', b: 'b' })[bp('anchor')] || 't', wrap: bp('wrap') !== 'none' };
    }
    // crop (srcRect), stretch offsets (fillRect) and transparency of a picture
    function picProps(el, bf) {
      const src = kid(bf, 'a:srcRect'), fr = at(bf, 'a:stretch', 'a:fillRect'), side = k => nv(src && src.a[k], 0) / 1000, off = k => nv(fr && fr.a[k], 0) / 1000;
      let cr = { l: side('l'), t: side('t'), r: side('r'), b: side('b') };
      if (off('l') < 0 || off('t') < 0 || off('r') < 0 || off('b') < 0) {   // picture stretched past its frame = cropped
        const kx = 100 - off('l') - off('r'), ky = 100 - off('t') - off('b'), vx = 100 - cr.l - cr.r, vy = 100 - cr.t - cr.b;
        cr = { l: cr.l - off('l') / kx * vx, t: cr.t - off('t') / ky * vy, r: cr.r - off('r') / kx * vx, b: cr.b - off('b') / ky * vy };
      }
      if (cr.l || cr.t || cr.r || cr.b) el.crop = cr;
      const am = at(bf, 'a:blip', 'a:alphaModFix'); if (am && nv(am.a.amt, 100000) < 100000) el.op = nv(am.a.amt, 100000) / 100000;
    }
    // --- walk a shape tree
    function walk(tree, part, tr, own, layerShapes) {
      // PowerPoint wraps newer objects (icons, effects) in AlternateContent: use the fallback version
      const nodes = tree.c.flatMap(n => n.n === 'mc:AlternateContent' ? ((kid(n, 'mc:Fallback') || kid(n, 'mc:Choice') || { c: [] }).c) : [n]);
      for (const sp of nodes) {
        const from = layerShapes.length; one(sp);
        const nvp = own && sp.c.find(c => /^p:nv\w+Pr$/.test(c.n)), cid = nvp && kid(nvp, 'p:cNvPr');
        if (cid) shapes[cid.a.id] = layerShapes.slice(from);   // a group covers all its children
      }
      function one(sp) {
        if (sp.n === 'p:grpSp') {
          const g = at(sp, 'p:grpSpPr', 'a:xfrm'), o = kid(g, 'a:off'), e = kid(g, 'a:ext'), co = kid(g, 'a:chOff'), ce = kid(g, 'a:chExt');
          if (o && e && co && ce && +ce.a.cx && +ce.a.cy) { const kx = e.a.cx / ce.a.cx, ky = e.a.cy / ce.a.cy;
            walk(sp, part, { ox: tr.ox + tr.sx * (+o.a.x - co.a.x * kx), oy: tr.oy + tr.sy * (+o.a.y - co.a.y * ky), sx: tr.sx * kx, sy: tr.sy * ky }, own, layerShapes); }
          else walk(sp, part, tr, own, layerShapes);
        } else if (sp.n === 'p:graphicFrame') {   // a table, chart or SmartArt: its place is kept, and the slide editor draws the picture (deckhost.js)
          const g = xf(sp); if (!own || !g) return;
          const faces = new Set(), words = []; (function dig(n) { if (typeof n.t === 'string') words.push(n.t); if (n.n === 'a:latin' && n.a.typeface) faces.add(/^\+/.test(n.a.typeface) ? '' : n.a.typeface); (n.c || []).forEach(dig); })(sp);
          layerShapes.push({ t: 'img', img: null, fr: frames++, x: +((tr.ox + tr.sx * g.x) / SW * 100).toFixed(3), y: +((tr.oy + tr.sy * g.y) / SH * 100).toFixed(3), w: +(tr.sx * g.cx / SW * 100).toFixed(3), h: +(tr.sy * g.cy / SH * 100).toFixed(3), ff: [...faces].filter(Boolean), ft: [...new Set(words.join(''))].join('') });
        }
        else if (sp.n === 'p:sp' || sp.n === 'p:cxnSp' || sp.n === 'p:pic') {
          const ph = sp.n === 'p:cxnSp' ? null : phKey(sp); if (!own && ph) return;   // layout/master placeholders are only guides
          const lp = ph ? matchPh(lTree, ph) : null, mpx = ph ? matchPh(mTree, ph) : null;
          let g = xf(sp) || (lp && xf(lp)) || (mpx && xf(mpx)); if (!g) return;
          const el = { x: +((tr.ox + tr.sx * g.x) / SW * 100).toFixed(3), y: +((tr.oy + tr.sy * g.y) / SH * 100).toFixed(3), w: +(tr.sx * g.cx / SW * 100).toFixed(3), h: +(tr.sy * g.cy / SH * 100).toFixed(3) };
          if (g.rot) el.rot = +g.rot.toFixed(1);
          if (sp.n === 'p:pic') {
            const b = at(sp, 'p:blipFill', 'a:blip'), id = b && b.a['r:embed'] && asset(part, b.a['r:embed']); if (!id) return;
            el.t = 'img'; el.img = id; picProps(el, kid(sp, 'p:blipFill'));
            const g2 = at(sp, 'p:spPr', 'a:prstGeom'); if (g2 && g2.a.prst === 'ellipse') el.geom = 'ellipse';
            layerShapes.push(el); return;
          }
          const spPr = kid(sp, 'p:spPr'), st = kid(sp, 'p:style'), geom = at(spPr, 'a:prstGeom'), prst = geom ? geom.a.prst : (kid(spPr, 'a:custGeom') ? 'cust' : 'rect');
          if (prst === 'cust' && !isRect(kid(spPr, 'a:custGeom'))) skip('freeform shapes (drawn as rectangles)');
          const phc = st && solid(at(st, 'a:fillRef'), ctx), lnRef = at(st, 'a:lnRef'), fontClr = st && solid(at(st, 'a:fontRef'), ctx);
          let fill = fillOf(spPr, ctx, phc);
          if (fill === undefined && at(st, 'a:fillRef') && nv(at(st, 'a:fillRef').a.idx, 0) > 0 && phc) fill = { css: phc };
          const lne = kid(spPr, 'a:ln'); let lc = lne && fillOf(lne, ctx), lw = lne && lne.a.w !== undefined ? +lne.a.w / PT : undefined;
          if (lc === undefined && lnRef && nv(lnRef.a.idx, 0) > 0) { const c = solid(lnRef, ctx); if (c) lc = { css: c }; if (lw === undefined) lw = 1; }
          const body = sp.n === 'p:sp' ? paras(sp, ph, [lp, mpx].filter(Boolean), { fontClr }) : null;
          const hasText = body && body.paras.some(p => p.runs.some(r => r.t.trim()));
          el.t = 'box'; if (['ellipse', 'roundRect', 'triangle', 'diamond', 'rightArrow', 'star5'].includes(prst)) el.geom = prst;
          if (at(spPr, 'a:effectLst', 'a:outerShdw')) el.shd = 1;
          if (fill && fill !== 'none' && prst !== 'line') { if (fill.css) el.fill = fill.css; else if (fill.pic) { const id = asset(part, fill.pic); if (id) { el.fimg = id; picProps(el, kid(spPr, 'a:blipFill')); } } }
          if (lc && lc !== 'none' && lc.css && (lw === undefined || lw > 0)) el.ln = { c: lc.css, w: +(lw || 1).toFixed(2) };
          if (prst === 'line' || sp.n === 'p:cxnSp') { if (!el.ln) return; const thin = Math.min(g.cx, g.cy) < 12700 * 3; if (!thin) { skip('diagonal lines'); return; } const th = el.ln.w; el.fill = el.ln.c; delete el.ln;   // a thin line becomes a thin filled bar
            if (g.cy < PT * 3) { el.h = +(th / (SH / PT) * 100).toFixed(3); el.y = +(el.y - el.h / 2).toFixed(3); } else { el.w = +(th / (SW / PT) * 100).toFixed(3); el.x = +(el.x - el.w / 2).toFixed(3); } }
          if (hasText) { el.paras = body.paras; el.ins = body.ins; el.va = body.va; if (!body.wrap) el.nw = 1; }
          if (!el.fill && !el.fimg && !el.ln && !hasText) return;
          if (hasText && !phTextOk(ph)) return;
          layerShapes.push(el);
        }
      }
    }
    const phTextOk = ph => !ph || !/^(dt|sldNum|ftr)$/.test(ph.type);
    const id0 = { ox: 0, oy: 0, sx: 1, sy: 1 };
    const showM = !(L && L.xml && L.xml.a.showMasterSp === '0') && sx.a.showMasterSp !== '0', showL = sx.a.showMasterSp !== '0';
    if (mTree && showM && showL) walk(mTree, mp, id0, false, els);
    let frames = 0;
    if (lTree && showL) walk(lTree, lay, id0, false, els);
    walk(sTree, spath, id0, true, els);
    // --- background: slide > layout > master
    const bgOf = part => { const bg = part && at(part.xml, 'p:cSld', 'p:bg'); if (!bg) return null; const bp = kid(bg, 'p:bgPr'); if (bp) { const f = fillOf(bp, ctx); if (f && f !== 'none') return { part, f }; return null; }
      const r = kid(bg, 'p:bgRef'); if (!r) return null; const c = solid(r, ctx), i = nv(r.a.idx, 0);
      const st = i > 1000 && theme.bgs && theme.bgs[i - 1001];   // a theme background style, which can be a picture or gradient
      if (st) { const f = fillOf({ c: [st] }, ctx, c); if (f && f !== 'none') return { part: f.pic ? theme : part, f }; }
      return c ? { part, f: { css: c } } : null; };
    const sp0 = { xml: sx, path: spath }, b = bgOf(sp0) || bgOf(L) || bgOf(M), out = { w: SW / PT, h: SH / PT, bgc: '#ffffff', els };
    if (b) { if (b.f.css) out.bgc = b.f.css; else if (b.f.pic) { const id = asset(b.part.path, b.f.pic); if (id) { out.bgi = id; const am = [sp0, L, M].map(p => p && at(p.xml, 'p:cSld', 'p:bg', 'p:bgPr', 'a:blipFill', 'a:blip', 'a:alphaModFix')).find(Boolean); if (am) out.bgo = nv(am.a.amt, 100000) / 100000; } } }
    const tr = transitionOf(sx); if (tr) Object.assign(out, tr);
    for (const { spid, pr, a } of animationsOf(sx, skip)) {
      const list = shapes[spid]; if (!list || !list.length) { skip('animations on objects that were not imported'); continue; }
      for (const el of list) {
        let p = null;
        if (pr && el.paras) { const hit = el.paras.map((q, i) => (q.pi >= pr[0] && q.pi <= pr[1] ? i : -1)).filter(i => i >= 0); if (!hit.length) continue; p = [hit[0], hit[hit.length - 1]]; }
        (el.an || (el.an = [])).push(p ? { ...a, p } : { ...a });
      }
    }
    els.forEach(e => (e.paras || []).forEach(q => delete q.pi));
    out.text = els.filter(e => e.paras).map(e => e.paras.map(p => p.runs.map(r => r.t).join('')).join('\n')).join('\n\n');
    slides.push(out);
  }
  return { w: SW / PT, h: SH / PT, slides, skipped, embedded, fonts: [...fontsUsed].filter(Boolean) };
};
