// The files beside the library: pictures, video, music and PowerPoints. Rows are in the media table; a file goes only when nothing needs it any more.
const fs = require('fs'), path = require('path');
const IMG = /^\.(png|jpe?g|gif|webp|svg)$/i, VID = /^\.(mp4|m4v|mov|webm)$/i, AUD = /^\.(mp3|m4a|aac|wav|flac|aif|aiff)$/i;
const { SEE } = require('../lib/deckmake'), BLANK = path.join(__dirname, '..', 'public', 'blank-deck.dat');
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };

module.exports = ({ db, MEDIA, fonts, live }) => {
  fs.mkdirSync(MEDIA, { recursive: true });
  const inMedia = file => path.join(MEDIA, path.basename(file)), unlink = file => fs.unlink(inMedia(file), () => {});
  const newName = ext => Date.now() + '-' + Math.random().toString(36).slice(2, 7) + ext;
  const shown = file => [IMG, VID, AUD].some(re => re.test(path.extname(file)));   // the only kinds that are ever sent as they are
  // the file of a media row, if it is still there
  const fileOf = id => { const m = db.mediaGet(+id), f = m && inMedia(m.file); return f && isFile(f) ? f : null; };
  const add = (name, ext, data, scope, type) => { const file = newName('.' + ext); fs.writeFileSync(path.join(MEDIA, file), data); return db.mediaAdd(name, type || (VID.test('.' + ext) ? 'video' : 'image'), file, scope); };

  // an uploaded file, written as it arrives
  async function upload(req, name, scope) {
    const ext = path.extname(name).toLowerCase(); if (!['media', 'bg', 'pres', 'music'].includes(scope)) scope = 'media';
    if (scope === 'music' ? !AUD.test(ext) : !IMG.test(ext) && !VID.test(ext)) { req.resume(); return { error: 'Unsupported file type: ' + (ext || name) }; }
    const file = newName(ext), to = path.join(MEDIA, file);
    await new Promise((ok, no) => { const w = fs.createWriteStream(to); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', e => { w.destroy(); fs.unlink(to, () => {}); no(e); }); });   // an upload that is cut off leaves nothing behind
    return { id: db.mediaAdd(path.basename(name, ext), IMG.test(ext) ? 'image' : AUD.test(ext) ? 'audio' : 'video', file, scope) };
  }

  // Remove media rows and their files. keep: the person deleted it, so it goes to Recently deleted with its file
  function drop(ids, keep) {
    const gone = [];
    for (const id of ids) {
      const r = db.mediaGet(+id); if (!r) continue;
      if (keep) { if (r.scope !== 'pres') db.binMedia(r.id); } else if (!['link', 'youtube'].includes(r.type)) unlink(r.file);
      db.mediaRemove(r.id); gone.push(r.id);
    }
    live.removed('media', gone);
  }
  // things in Recently deleted leave for good after 30 days, and only then do their files
  const emptyBin = o => { for (const f of db.binDrop(o)) unlink(f); }, oldBin = () => emptyBin({ before: Date.now() - 30 * 864e5 });
  drop(db.mediaOrphans().map(r => r.id));   // pictures of presentation drafts that were never saved
  oldBin(); setInterval(oldBin, 36e5).unref();

  // ---- an edit in the slide editor that is not finished: a safety copy beside the library, gone with Done or Cancel. id 0 = a new presentation
  const DRAFTS = path.join(path.dirname(MEDIA), 'drafts'), draftFile = (id, ext) => path.join(DRAFTS, `edit-${+id || 0}${ext}`);
  const drafts = {
    list: () => { try { return fs.readdirSync(DRAFTS).map(f => /^edit-(\d+)\.json$/.exec(f)).filter(Boolean).map(m => +m[1]); } catch { return []; } },
    get: id => { try { return { ...JSON.parse(fs.readFileSync(draftFile(id, '.json'), 'utf8')), file: draftFile(id, '.pptx') }; } catch { return null; } },
    // the file is written whole under another name first: LAMP may stop at any moment
    save(id, buf, about) { fs.mkdirSync(DRAFTS, { recursive: true }); for (const [ext, data] of [['.pptx', buf], ['.json', JSON.stringify({ ...about, at: Date.now() })]]) { const f = draftFile(id, ext); fs.writeFileSync(f + '.new', data); fs.renameSync(f + '.new', f); } },
    drop(id) { for (const ext of ['.json', '.pptx']) fs.rmSync(draftFile(id, ext), { force: true }); }
  };
  for (const id of drafts.list()) { const d = drafts.get(id); if (!d || Date.now() - d.at > 30 * 864e5 || (id && !db.presGet(id))) drafts.drop(id); }

  // ---- presentations own their pictures and their PowerPoint file
  // Reads a .pptx into slides, and keeps the file itself so that the slide editor can open it again.
  // pick(slide, n): what LAMP keeps for that slide instead, so that only the pictures of slides that changed are stored
  function readDeck(buf, name, pick) {
    const found = [], deck = require('../lib/pptx').parse(buf, (ext, data, fname) => found.push({ ext, data, fname })), store = n => { const f = found[n - 1]; return f ? f.id || (f.id = add(name + ' – ' + f.fname, f.ext, f.data, 'pres', 'image')) : null; };
    let added = 0; for (const f of deck.embedded) if (fonts.addEmbedded(f.family, f.style, f.data)) added++; if (added) live.bcast();
    const slides = deck.slides.map((sl, n) => {
      const s = { text: sl.text, img: null, bg: null, w: sl.w, h: sl.h, bgc: sl.bgc, bgi: sl.bgi || null, bgo: sl.bgo, els: sl.els, tr: sl.tr, trd: sl.trd, ...(sl.bgc === SEE && !sl.bgi ? { clear: true } : {}) }, own = pick && pick(s, n); if (own && own !== s) return { ...own, pn: n };
      if (s.bgi) s.bgi = store(s.bgi); for (const e of s.els) { if (e.img) e.img = store(e.img); if (e.fimg) e.fimg = store(e.fimg); } return { ...s, pn: n };
    });
    return { title: name, deck: add(name + ' – PowerPoint', 'pptx', buf, 'pres', 'file'), slides, skipped: deck.skipped, missingFonts: fonts.missing(deck.fonts), fontsAdded: added };
  }
  // a picture of LAMP's, for a slide that is written into a .pptx
  const picture = id => { const f = fileOf(id); if (!f) return null; const video = db.mediaGet(+id).type === 'video'; return { video, ext: path.extname(f).slice(1).toLowerCase().replace('jpeg', 'jpg'), data: video ? null : fs.readFileSync(f) }; };
  const mark = slides => { let changed = false; for (const s of slides) if (!s.keep && s.img) { s.keep = Math.random().toString(36).slice(2, 8); changed = true; } return changed; };   // a video slide is known by this in the file
  // Slides were moved, copied, removed, added or given another transition outside the slide editor: the same is done in the PowerPoint file.
  // s.pn = a slide's place in the file, which a copy of it has too and a new slide does not
  function follow(b, was) {
    const file = fileOf(b.deck); if (!file) return null;
    const words = s => s && !s.els ? JSON.stringify([s.text || '', s.img || null]) : '', of = was && +was.deck === +b.deck ? was.slides : null, buf = fs.readFileSync(file), parts = require('../lib/deckparts');
    const trs = parts.transitions(buf), n = trs.length, plan = b.slides.map(s => ({ slide: s, from: Number.isInteger(s.pn) && s.pn >= 0 && s.pn < n && (!of || words(of[s.pn]) === words(s)) ? s.pn : null }));
    const same = plan.length === n && plan.every((p, i) => p.from === i && trs[i] === (p.slide.tr || '')); if (same) return +b.deck;
    mark(plan.filter(p => p.from == null).map(p => p.slide)); const size = b.slides.find(s => s.w) || {}, made = plan.map(p => p.from == null ? { ...p, slide: { ...p.slide, w: size.w, h: size.h } } : p);
    const out = parts.arrange(buf, made, picture, fs.readFileSync(BLANK)); return add((b.title || 'Presentation') + ' – PowerPoint', 'pptx', out, 'pres', 'file');
  }
  // saves a presentation: it now owns its pictures and PowerPoint file, and ones it no longer uses are removed
  // edited: b.deck is the file the slide editor has just saved
  function savePres(b, edited, from) {
    const was = b.id && db.presGet(b.id); from = from || (b.deck ? (b.slides || []).map(s => s.pn) : null);
    if (!edited && b.deck) { let deck = null; if (db.mediaGet(+b.deck)) try { deck = b.slides && b.slides.length ? follow(b, was) : null; } catch (e) { console.warn('PowerPoint file:', e.message); } if (deck) b.deck = deck; else delete b.deck; }   // without its file, one is made from the slides at the next edit
    const id = db.presSave(b), ref = new Set(b.deck ? [+b.deck] : []);
    for (const sl of b.slides || []) { for (const x of [sl.img, sl.bgi, sl.poster, ...(sl.els || []).map(e => e.img || e.fimg)]) if (x) ref.add(+x); if (sl.bg && sl.bg !== 'none') ref.add(+sl.bg); }
    for (const x of ref) { const r = db.mediaGet(x); if (r && r.scope === 'pres' && (r.owner == null || r.owner === id)) db.mediaSetOwner(x, id); }
    drop(db.mediaOwned(id).filter(r => !ref.has(r.id)).map(r => r.id));
    live.presEdited(id, from); return id;   // edits to the live item show at once
  }
  const removePres = id => { drafts.drop(id); db.binPres(id); drop(db.mediaOwned(id).map(r => r.id), true); db.presRemove(id); live.removed('pres', [id]); };
  // which presentations show these items
  const usedBy = ids => { const has = new Set(ids), uses = d => d && [d.bg, ...d.slides.flatMap(s => [s.img, s.bg, s.bgi, ...(s.els || []).map(e => e.img || e.fimg)])].some(x => has.has(+x)); return db.presList().filter(x => uses(db.presGet(x.id))).map(x => x.title); };

  return { MEDIA, drafts, picture, mark, inMedia, shown, fileOf, add, upload, drop, emptyBin, readDeck, savePres, removePres, usedBy };
};
module.exports.isFile = isFile;
