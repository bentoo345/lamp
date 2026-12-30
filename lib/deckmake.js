// Writes a .pptx from LAMP's own slides, so every presentation can be edited in the slide editor.
const zlib = require('zlib');
const { unzip } = require('./pptx');
const crc = zlib.crc32 || (() => { const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); return b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
function zip(files) {
  const out = [], dir = []; let at = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name), raw = /\.(png|jpe?g|gif|webp|mp4|m4v|mov|m4a|mp3)$/i.test(name), z = raw ? data : zlib.deflateRawSync(data), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(raw ? 0 : 8, 8); h.writeUInt32LE(crc(data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
    out.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22), count = dir.length / 2;
  e.writeUInt32LE(0x06054b50); e.writeUInt16LE(count, 8); e.writeUInt16LE(count, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...out, d, e]);
}
const X = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const EMU = 12700, n0 = v => Math.round(v || 0);
function clr(v) {
  let hex = '000000', a = 1; const s = String(v || '').trim(), m = s.match(/rgba?\(([^)]+)\)/);
  if (m) { const p = m[1].split(/[, /]+/).map(Number); hex = p.slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join(''); if (p.length > 3) a = p[3]; }
  else if (s[0] === '#') { let h = s.slice(1); if (h.length < 5) h = [...h].map(c => c + c).join(''); hex = h.slice(0, 6); if (h.length === 8) a = parseInt(h.slice(6), 16) / 255; }
  return `<a:srgbClr val="${hex.toUpperCase()}">${a < 1 ? `<a:alpha val="${n0(a * 1e5)}"/>` : ''}</a:srgbClr>`;
}
function fill(v) {
  if (!v) return '<a:noFill/>';
  if (!/gradient/.test(v)) return `<a:solidFill>${clr(v)}</a:solidFill>`;
  const c = v.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) || ['#000000'], deg = +((v.match(/(-?[\d.]+)deg/) || [])[1] ?? 180); if (c.length < 2) c.push(c[0]);
  return `<a:gradFill><a:gsLst>${c.map((x, i) => `<a:gs pos="${n0(i * 1e5 / (c.length - 1))}">${clr(x)}</a:gs>`).join('')}</a:gsLst><a:lin ang="${n0((deg + 270) % 360 * 60000)}"/></a:gradFill>`;
}
const blip = (rid, e) => { const c = e.crop || {}; return `<a:blip r:embed="${rid}">${e.op < 1 ? `<a:alphaModFix amt="${n0(e.op * 1e5)}"/>` : ''}</a:blip><a:srcRect l="${n0((c.l || 0) * 1000)}" t="${n0((c.t || 0) * 1000)}" r="${n0((c.r || 0) * 1000)}" b="${n0((c.b || 0) * 1000)}"/><a:stretch><a:fillRect/></a:stretch>`; };
function para(p) {
  const rpr = r => `<a:rPr lang="en-GB" sz="${Math.max(100, n0(r.sz * 100))}" b="${r.b ? 1 : 0}" i="${r.i ? 1 : 0}"${r.u ? ' u="sng"' : ''}${r.st ? ' strike="sngStrike"' : ''}${r.up ? ' cap="all"' : ''}${r.sp ? ` spc="${n0(r.sp * 100)}"` : ''}${r.vs ? ` baseline="${r.vs > 0 ? 30000 : -25000}"` : ''}><a:solidFill>${clr(r.c)}</a:solidFill>${r.sh ? '<a:effectLst><a:outerShdw blurRad="38100" dist="19050" dir="5400000"><a:srgbClr val="000000"><a:alpha val="55000"/></a:srgbClr></a:outerShdw></a:effectLst>' : ''}${r.hl ? `<a:highlight>${clr(r.hl)}</a:highlight>` : ''}${r.f ? `<a:latin typeface="${X(r.f)}"/>` : ''}</a:rPr>`;
  const space = (tag, v) => v ? `<a:${tag}><a:spcPts val="${n0(v * 100)}"/></a:${tag}>` : '';
  const line = p.lh ? space('lnSpc', p.lh) : p.ls && p.ls !== 1 ? `<a:lnSpc><a:spcPct val="${n0(p.ls * 1e5)}"/></a:lnSpc>` : '';
  const bu = !p.bu ? '<a:buNone/>' : p.bu === '#' ? '<a:buAutoNum type="arabicPeriod"/>' : `<a:buChar char="${X(p.bu)}"/>`;
  return `<a:p><a:pPr algn="${({ c: 'ctr', r: 'r', j: 'just' })[p.al] || 'l'}" marL="${n0((p.ml || 0) * EMU)}" indent="${n0((p.ind || 0) * EMU)}">${line}${space('spcBef', p.sb)}${space('spcAft', p.sa)}${bu}</a:pPr>${p.runs.map(r => r.t ? `<a:r>${rpr(r)}<a:t>${X(r.t)}</a:t></a:r>` : '').join('')}<a:endParaRPr sz="${Math.max(100, n0((p.runs[0] || {}).sz * 100 || 1800))}"/></a:p>`;
}
const PRESET = { appear: 1, fly: 2, fade: 10, wipe: 22, zoom: 23, up: 42, down: 47, blinds: 3, checker: 5, box: 4, circle: 6, diamond: 8, split: 16, strips: 18, wedge: 20, wheel: 21, stretch: 17, grow: 31 };
function timing(list) {   // click animations: [{id, k, fx, out, dir, p, dl, d}]
  if (!list.length) return '';
  let id = 2; const node = (attrs, delay, inner) => `<p:par><p:cTn id="${++id}" ${attrs}><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`;
  const ks = [...new Set(list.map(a => a.k))].sort((a, b) => a - b);
  const groups = ks.map(k => node('fill="hold"', k ? 'indefinite' : 0, node('fill="hold"', 0, list.filter(a => a.k === k).map((a, i) => {
    const tgt = `<p:tgtEl><p:spTgt spid="${a.id}">${a.p ? `<p:txEl><p:pRg st="${a.p[0]}" end="${a.p[1]}"/></p:txEl>` : ''}</p:spTgt></p:tgtEl>`, dur = Math.max(1, n0((a.d || 0) * 1000));
    if (a.em) {
      const b = (extra = '') => `<p:cBhvr><p:cTn id="${++id}" dur="${dur}" fill="hold"/>${tgt}${extra}</p:cBhvr>`;
      const beh = a.fx === 'path' ? `<p:animMotion origin="layout" path="${(a.path || []).map((p, j) => (j ? 'L ' : 'M ') + p[0].toFixed(4) + ' ' + p[1].toFixed(4)).join(' ')} E" pathEditMode="relative">${b('<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst>')}</p:animMotion>`
        : a.fx === 'spin' || a.fx === 'teeter' ? `<p:animRot by="${n0((a.fx === 'spin' ? a.by : 5) * 60000)}">${b('<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst>')}</p:animRot>`
        : a.fx === 'dim' ? `<p:set>${b('<p:attrNameLst><p:attrName>style.opacity</p:attrName></p:attrNameLst>')}<p:to><p:strVal val="0.5"/></p:to></p:set>`
        : `<p:animScale>${b()}<p:by x="${n0((a.sx || 1.05) * 1e5)}" y="${n0((a.sy || 1.05) * 1e5)}"/></p:animScale>`;
      return node(`presetID="${({ path: 0, spin: 8, size: 6, pulse: 26, teeter: 32, dim: 9 })[a.fx] ?? 26}" presetClass="${a.fx === 'path' ? 'path' : 'emph'}" presetSubtype="0" fill="hold" nodeType="${i || !k ? 'withEffect' : 'clickEffect'}"`, n0((a.dl || 0) * 1000), beh);
    }
    const set = `<p:set><p:cBhvr><p:cTn id="${++id}" dur="1" fill="hold"/>${tgt}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${a.out ? 'hidden' : 'visible'}"/></p:to></p:set>`;
    const move = a.fx === 'appear' ? '' : `<p:animEffect transition="${a.out ? 'out' : 'in'}" filter="fade"><p:cBhvr><p:cTn id="${++id}" dur="${dur}"/>${tgt}</p:cBhvr></p:animEffect>`;
    return node(`presetID="${PRESET[a.fx] || 10}" presetClass="${a.out ? 'exit' : 'entr'}" presetSubtype="${a.dir || 0}" fill="hold" nodeType="${i || !k ? 'withEffect' : 'clickEffect'}"`, n0((a.dl || 0) * 1000), set + move);
  }).join('')))).join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${groups}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}
const TRX = { fade: '<p:fade/>', push: '<p:push dir="l"/>', up: '<p:push dir="u"/>', wipe: '<p:wipe/>', zoom: '<p:zoom/>', none: '<p:cut/>' };   // LAMP's transitions in a .pptx
// The background of a slide that shows LAMP's own background behind its words. As good as black, and told apart from a black that somebody chose
const SEE = '#000001';
const textBox = (lines, W, H, size, al) => ({ t: 'box', x: 5, y: 5, w: 90, h: 90, va: 'm', paras: lines.map(t => ({ al, runs: [{ t, sz: size, c: '#ffffff', f: 'Arial' }] })) });
// pres: a LAMP presentation; picture(id) -> {data, ext, video} or null; template: the empty .pptx
function make(pres, picture, template) {
  const z = unzip(template), files = {}; for (const [k, f] of Object.entries(z)) if (!k.startsWith('ppt/slides/')) files[k] = f();
  const slides = pres.slides.length ? pres.slides : [{ els: [] }];
  const W = slides.find(s => s.w)?.w || 960, H = slides.find(s => s.h)?.h || 540, exts = new Set(), media = {};
  slides.forEach((s, i) => {
    const rels = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>'];
    const embed = id => { const m = picture(id); if (!m || m.video) return null; const name = `lamp${id}.${m.ext}`; files['ppt/media/' + name] = media[name] ||= m.data; exts.add(m.ext); const rid = 'rId' + (rels.length + 1); rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`); return rid; };
    const video = s.img && (picture(s.img) || {}).video;
    let els = s.els, bgc = s.bgc, bgi = s.bgi;
    if (video) {   // a video cannot be edited as objects: its last frame is shown, with a marker just off the slide
      const mark = { ...textBox([`LAMP-KEEP-${s.keep}`], W, H, 8, 'c'), x: 102, y: 0, w: 20, h: 6 };
      els = [s.poster ? { t: 'img', img: s.poster, x: 0, y: 0, w: 100, h: 100 } : textBox(['Video slide'], W, H, 32, 'c'), mark]; bgc = '#000000'; bgi = null; }
    else if (!els) { els = s.img ? [{ t: 'img', img: s.img, x: 0, y: 0, w: 100, h: 100 }] : [textBox(String(s.text || '').split('\n'), W, H, Math.round(H * .08), 'c')]; bgc = s.img ? '#000000' : SEE; }
    else if (s.clear) bgc = SEE;
    const anims = [];
    const shapes = els.map((e, n) => {
      const id = n + 2, xfrm = `<a:xfrm rot="${n0((e.rot || 0) * 60000)}"${e.fh ? ' flipH="1"' : ''}${e.fv ? ' flipV="1"' : ''}><a:off x="${n0(e.x / 100 * W * EMU)}" y="${n0(e.y / 100 * H * EMU)}"/><a:ext cx="${n0(e.w / 100 * W * EMU)}" cy="${n0(e.h / 100 * H * EMU)}"/></a:xfrm>`;
      let list = e.an || [];
      if (s.rv && e.paras) list = e.paras.map((p, j) => ({ k: j + 1, fx: 'appear', p: [j, j] }));
      for (const a of list) anims.push({ ...a, p: a.p || a.pr, id });
      const geom = `<a:prstGeom prst="${e.geom || 'rect'}"><a:avLst/></a:prstGeom>`;
      if (e.t === 'img') { const rid = embed(e.img); return rid ? `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill>${blip(rid, e)}</p:blipFill><p:spPr>${xfrm}${geom}</p:spPr></p:pic>` : ''; }
      const pic = e.fimg && embed(e.fimg), ins = e.ins || [7.2, 3.6, 7.2, 3.6];
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm}${geom}${pic ? `<a:blipFill>${blip(pic, e)}</a:blipFill>` : fill(e.fill)}${e.ln ? `<a:ln w="${n0(e.ln.w * EMU)}">${fill(e.ln.c)}</a:ln>` : ''}${e.shd ? '<a:effectLst><a:outerShdw blurRad="127000" dist="63500" dir="5400000"><a:srgbClr val="000000"><a:alpha val="50000"/></a:srgbClr></a:outerShdw></a:effectLst>' : ''}</p:spPr><p:txBody><a:bodyPr wrap="${e.nw ? 'none' : 'square'}" lIns="${n0(ins[0] * EMU)}" tIns="${n0(ins[1] * EMU)}" rIns="${n0(ins[2] * EMU)}" bIns="${n0(ins[3] * EMU)}" anchor="${({ m: 'ctr', b: 'b' })[e.va] || 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${(e.paras && e.paras.length ? e.paras : [{ runs: [] }]).map(para).join('')}</p:txBody></p:sp>`;
    }).join('');
    const bgr = bgi && embed(bgi), bg = `<p:bg><p:bgPr>${bgr ? `<a:blipFill>${blip(bgr, { op: s.bgo })}</a:blipFill>` : fill(bgc || '#000000')}<a:effectLst/></p:bgPr></p:bg>`;
    const tr = TRX[s.tr];
    files[`ppt/slides/slide${i + 1}.xml`] = Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${tr ? `<p:transition>${tr}</p:transition>` : ''}${timing(anims)}</p:sld>`);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  });
  const edit = (name, fn) => files[name] = Buffer.from(fn(String(files[name])));
  edit('ppt/_rels/presentation.xml.rels', s => s.replace(/<Relationship [^>]*Target="slides\/[^>]*\/>/g, '').replace('</Relationships>', slides.map((_, i) => `<Relationship Id="rIdL${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('') + '</Relationships>'));
  edit('ppt/presentation.xml', s => s.replace(/<p:sldIdLst>.*?<\/p:sldIdLst>/s, `<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rIdL${i + 1}"/>`).join('')}</p:sldIdLst>`).replace(/<p:sldSz [^>]*\/>/, `<p:sldSz cx="${n0(W * EMU)}" cy="${n0(H * EMU)}"/>`));
  edit('[Content_Types].xml', s => s.replace(/<Override [^>]*PartName="\/ppt\/slides\/[^>]*\/>/g, '').replace('</Types>', [...exts].filter(x => !s.includes(`Extension="${x}"`)).map(x => `<Default Extension="${x}" ContentType="image/${x === 'jpg' ? 'jpeg' : x === 'svg' ? 'svg+xml' : x}"/>`).join('') + slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('') + '</Types>'));
  return zip(files);
}
// A copy of a .pptx in which every slide holds only its n-th table, chart or SmartArt, at its own place: the editor draws it alone.
function frames(buf, n) {
  const z = unzip(buf), files = {}; for (const [k, f] of Object.entries(z)) files[k] = f();
  const slides = require('./pptx').parse(buf, () => 1).slides, names = Object.keys(files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k));
  const order = [...String(files['ppt/presentation.xml']).matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => { const t = new RegExp(`<Relationship\\b[^>]*Id="${m[1]}"[^>]*>`).exec(String(files['ppt/_rels/presentation.xml.rels'])), f = t && /Target="([^"]+)"/.exec(t[0]); return f && 'ppt/' + f[1].replace(/^\/ppt\//, ''); });
  for (const name of names) {
    let x = String(files[name]), i = order.indexOf(name);
    x = x.replace(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/g, a => { const fb = /<mc:Fallback\b[^>]*>([\s\S]*?)<\/mc:Fallback>/.exec(a); return fb ? fb[1] : a.replace(/<\/?mc:(AlternateContent|Choice)\b[^>]*>/g, ''); });
    const e = ((slides[i] || {}).els || []).find(e => e.fr === n), one = e && (x.match(/<p:graphicFrame\b[\s\S]*?<\/p:graphicFrame>/g) || [])[n];
    const size = /<p:sldSz\b[^>]*>/.exec(String(files['ppt/presentation.xml']))[0], W = +/cx="(\d+)"/.exec(size)[1], H = +/cy="(\d+)"/.exec(size)[1], px = (v, d) => Math.round(v / 100 * d);
    const body = one ? one.replace(/<p:xfrm\b[\s\S]*?<\/p:xfrm>/, `<p:xfrm><a:off x="${px(e.x, W)}" y="${px(e.y, H)}"/><a:ext cx="${px(e.w, W)}" cy="${px(e.h, H)}"/></p:xfrm>`) : '';
    x = x.replace(/<p:spTree>[\s\S]*<\/p:spTree>/, () => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${body}</p:spTree>`).replace(/<p:bg>[\s\S]*?<\/p:bg>/, '').replace(/<p:timing\b[\s\S]*<\/p:timing>/, '').replace(/<p:sld\b(?![^>]*showMasterSp)/, '<p:sld showMasterSp="0"');
    files[name] = Buffer.from(x);
  }
  return zip(files);
}
module.exports = { make, frames, zip, TRX, SEE };
