// The slides inside a .pptx, one by one: which of them the slide editor changed, and moving, copying, removing or adding slides
// in the file itself, so that a change made outside the editor keeps everything LAMP cannot draw (SmartArt, charts, notes).
const crypto = require('crypto');
const { unzip, transition } = require('./pptx'), { zip, make, TRX } = require('./deckmake');
const P = 'ppt/presentation.xml', relsOf = p => p.replace(/([^/]+)$/, '_rels/$1.rels'), hash = b => crypto.createHash('sha1').update(b).digest('hex');
const attr = (tag, n) => { const m = new RegExp(`\\s${n}="([^"]*)"`).exec(tag); return m ? m[1] : ''; };
// a target such as ../media/a.png, seen from a part
const resolve = (part, t) => { if (t[0] === '/') return t.slice(1); const at = part.split('/').slice(0, -1); for (const x of t.split('/')) if (x === '..') at.pop(); else if (x !== '.') at.push(x); return at.join('/'); };
const links = (z, part) => { const f = z[relsOf(part)]; return f ? [...String(f()).matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => ({ tag, id: attr(tag, 'Id'), type: attr(tag, 'Type').split('/').pop(), out: attr(tag, 'TargetMode') === 'External', to: attr(tag, 'TargetMode') === 'External' ? attr(tag, 'Target') : resolve(part, attr(tag, 'Target').replace(/&amp;/g, '&')) })) : []; };
// the slides in their order, as pptx.js reads them
const order = z => { const to = Object.fromEntries(links(z, P).map(l => [l.id, l.to])); return [...String(z[P]()).matchAll(/<p:sldId\b[^>]*>/g)].map(([tag]) => ({ tag, id: attr(tag, 'id'), rid: attr(tag, 'r:id'), part: to[attr(tag, 'r:id')] })).filter(s => s.part && z[s.part]); };

// One mark per slide, made of everything that slide is drawn from. The same mark later = the editor did not touch it
function marks(buf) {
  const z = unzip(buf), done = {}, look = hash(Object.keys(z).filter(k => /^ppt\/(slideMasters|slideLayouts|theme)\/[^/]+$/.test(k)).sort().map(k => k + hash(z[k]())).join());
  const of = part => { if (done[part] !== undefined) return done[part]; done[part] = ''; if (!z[part]) return '';
    return done[part] = hash(hash(z[part]()) + links(z, part).map(l => l.id + l.type + (l.out ? l.to : l.type === 'slideLayout' ? l.to : l.type === 'slide' || /^notes/.test(l.type) ? '' : of(l.to))).sort().join()); };
  const size = (/<p:sldSz\b[^>]*>/.exec(String(z[P]())) || [''])[0];
  return order(z).map(s => hash(look + size + of(s.part)));
}

// The same file with other slides. want: [{ from: its place in the file now, or null; slide: what LAMP has for it }]
function arrange(buf, want, picture, blank) {
  const z = unzip(buf), files = {}; for (const [k, f] of Object.entries(z)) files[k] = f();
  const was = order(z), types = String(files['[Content_Types].xml']); if (want.some(w => w.from != null && !was[w.from])) throw new Error('The file has fewer slides than expected');
  const add = { types: [] }, typeOf = p => (new RegExp(`<Override\\b[^>]*PartName="/${p.replace(/[.\\]/g, '\\$&')}"[^>]*>`).exec(types) || [''])[0];
  const free = p => { const [, a, , ext] = /^(.*?)(\d*)(\.\w+)$/.exec(p); let n = 1; while (files[a + n + ext]) n++; return a + n + ext; };
  // a part and what only it uses, under new names. Pictures, layouts and films are shared; notes and comments belong to one slide
  const copy = (part, seen = {}) => {
    if (seen[part]) return seen[part]; const to = seen[part] = free(part); files[to] = files[part]; const t = typeOf(part); if (t) add.types.push(t.replace('/' + part, () => '/' + to));
    if (files[relsOf(part)]) files[relsOf(to)] = Buffer.from(String(files[relsOf(part)]).replace(/<Relationship\b[^>]*>/g, tag => { const kind = attr(tag, 'Type').split('/').pop(); if (/^(notesSlide|comments?)$/.test(kind)) return ''; if (attr(tag, 'TargetMode') === 'External' || /^(slideLayout|slide|image|video|audio|media|hyperlink)$/.test(kind)) return tag;
      const p = resolve(part, attr(tag, 'Target')); return files[p] ? tag.replace(/Target="[^"]*"/, () => `Target="/${copy(p, seen)}"`) : tag; }));
    return to;
  };
  // slides LAMP made go in as deckmake.js writes them, on the emptiest layout of this file
  const fresh = want.map((w, i) => ({ w, i })).filter(x => x.w.from == null), made = fresh.length ? unzip(make({ slides: fresh.map(x => x.w.slide) }, picture, blank)) : null;
  const layouts = Object.keys(files).filter(k => /^ppt\/slideLayouts\/[^/]+\.xml$/.test(k)), layout = layouts.find(k => /<p:sldLayout\b[^>]*type="blank"/.test(String(files[k]))) || layouts[0];
  const bring = n => {
    const from = `ppt/slides/slide${n + 1}.xml`, to = free('ppt/slides/slide1.xml'); files[to] = Buffer.from(String(made[from]()).replace(/<p:sld\b(?![^>]*showMasterSp)/, '<p:sld showMasterSp="0"'));
    files[relsOf(to)] = Buffer.from(String(made[relsOf(from)]()).replace(/<Relationship\b[^>]*>/g, tag => { if (/slideLayout"/.test(tag)) return tag.replace(/Target="[^"]*"/, `Target="/${layout}"`);
      const p = resolve(from, attr(tag, 'Target')), data = made[p](), ext = p.split('.').pop(), name = `ppt/media/lamp-${hash(data).slice(0, 12)}.${ext}`; files[name] = data; add[ext] = 1; return tag.replace(/Target="[^"]*"/, `Target="/${name}"`); }));
    add.types.push(`<Override PartName="/${to}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`); return to;
  };
  const used = new Set(); let top = Math.max(255, ...was.map(s => +s.id)), more = Math.max(0, ...links(z, P).map(l => +(/^rIdLamp(\d+)$/.exec(l.id) || [])[1] || 0));   // counted on from an earlier change
  const now = want.map(w => {
    let s; if (w.from == null) s = { id: ++top, rid: 'rIdLamp' + ++more, part: bring(fresh.findIndex(x => x.w === w)), isNew: true };
    else if (used.has(w.from)) s = { id: ++top, rid: 'rIdLamp' + ++more, part: copy(was[w.from].part), isNew: true };
    else { used.add(w.from); s = { ...was[w.from] }; }
    if (w.from != null) files[s.part] = setTransition(files[s.part], w.slide.tr);
    return s;
  });
  const gone = was.filter((s, i) => !used.has(i));
  const all = now.map(s => s.isNew ? `<p:sldId id="${s.id}" r:id="${s.rid}"/>` : s.tag).join('');
  let pres = String(files[P]).replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>|<p:sldIdLst\/>/, () => `<p:sldIdLst>${all}</p:sldIdLst>`).replace(/<p:custShowLst>[\s\S]*?<\/p:custShowLst>/, '');
  pres = now.some(s => s.isNew) || now.some((s, i) => i && +was.findIndex(x => x.id === s.id) < +was.findIndex(x => x.id === now[i - 1].id)) ? pres.replace(/<p:ext\b[^>]*>\s*<p14:sectionLst[\s\S]*?<\/p14:sectionLst>\s*<\/p:ext>/, '') : gone.reduce((x, s) => x.replace(new RegExp(`<p14:sldId\\b[^>]*\\bid="${s.id}"[^>]*/>`), ''), pres);   // sections name their slides: PowerPoint repairs a file in which they do not fit
  files[P] = Buffer.from(pres.replace(/<p:extLst>\s*<\/p:extLst>/, ''));
  files[relsOf(P)] = Buffer.from(gone.reduce((x, s) => x.replace(new RegExp(`<Relationship\\b[^>]*\\bId="${s.rid}"[^>]*>`), ''), String(files[relsOf(P)])).replace('</Relationships>', () => now.filter(s => s.isNew).map(s => `<Relationship Id="${s.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="/${s.part}"/>`).join('') + '</Relationships>'));
  // what nothing leads to any more goes: the slides that were removed, their notes and pictures
  const keep = new Set(), z2 = Object.fromEntries(Object.entries(files).map(([k, d]) => [k, () => d])), walk = p => { if (keep.has(p) || !files[p]) return; keep.add(p); keep.add(relsOf(p)); for (const l of links(z2, p)) if (!l.out) walk(l.to); };
  for (const s of gone) { delete files[s.part]; delete z2[s.part]; } walk(P);
  for (const k of Object.keys(files)) if (/^ppt\/(slides|notesSlides|media|charts|embeddings|diagrams|comments)\//.test(k) && !keep.has(k)) delete files[k];
  const ctype = x => x === 'jpg' ? 'jpeg' : x === 'svg' ? 'svg+xml' : x;
  files['[Content_Types].xml'] = Buffer.from(types.replace(/<Override\b[^>]*>/g, tag => files[attr(tag, 'PartName').slice(1)] ? tag : '').replace('</Types>', () => Object.keys(add).filter(x => x !== 'types' && !new RegExp(`Extension="${x}"`, 'i').test(types)).map(x => `<Default Extension="${x}" ContentType="image/${ctype(x)}"/>`).join('') + add.types.filter(t => files[attr(t, 'PartName').slice(1)]).join('') + '</Types>'));
  return zip(files);
}
// LAMP's transition written into a slide, unless the file has it already
function setTransition(data, tr) {
  const x = String(data), has = transition(x); if ((has || '') === (tr || '')) return data;
  const bare = x.replace(/<mc:AlternateContent\b(?:(?!<\/mc:AlternateContent>)[\s\S])*?<p:transition\b[\s\S]*?<\/mc:AlternateContent>/, '').replace(/<p:transition\b[^>]*?\/>|<p:transition\b[\s\S]*?<\/p:transition>/, '');
  return Buffer.from(!TRX[tr] ? bare : bare.replace(/<\/p:clrMapOvr>|<p:clrMapOvr\s*\/>|(<\/p:cSld>)(?![\s\S]*<p:clrMapOvr)/, m => m + `<p:transition>${TRX[tr]}</p:transition>`));
}
const transitions = buf => { const z = unzip(buf); return order(z).map(s => transition(String(z[s.part]())) || ''); };
module.exports = { marks, arrange, transitions };
