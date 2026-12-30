// The files beside the library: pictures, video, music and PowerPoints. Rows are in the media table; a file goes only when nothing needs it any more.
const fs = require('fs'), path = require('path');
const IMG = /^\.(png|jpe?g|gif|webp|svg)$/i, VID = /^\.(mp4|m4v|mov|webm)$/i, AUD = /^\.(mp3|m4a|aac|wav|flac|aif|aiff)$/i;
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

  // ---- presentations own their pictures and their PowerPoint file
  // Reads a .pptx into slides, and keeps the file itself so that the slide editor can open it again
  function readDeck(buf, name) {
    const deck = require('../lib/pptx').parse(buf, (ext, data, fname) => add(name + ' – ' + fname, ext, data, 'pres', 'image'));
    let added = 0; for (const f of deck.embedded) if (fonts.addEmbedded(f.family, f.style, f.data)) added++; if (added) live.bcast();
    return { title: name, deck: add(name + ' – PowerPoint', 'pptx', buf, 'pres', 'file'), slides: deck.slides.map(sl => ({ text: sl.text, img: null, bg: null, w: sl.w, h: sl.h, bgc: sl.bgc, bgi: sl.bgi || null, bgo: sl.bgo, els: sl.els, tr: sl.tr, trd: sl.trd })), skipped: deck.skipped, missingFonts: fonts.missing(deck.fonts), fontsAdded: added };
  }
  const slidesKey = l => JSON.stringify((l || []).map(s => s.els ? { ...s, els: s.els.map(e => e.fr != null ? { fr: e.fr } : e) } : s));   // drawing a table or chart is not a change to the slides
  // saves a presentation: it now owns its pictures and PowerPoint file, and ones it no longer uses are removed
  // edited: b.deck is the file the slide editor has just saved
  function savePres(b, edited) {
    const was = b.id && db.presGet(b.id);
    if (!edited && b.deck && (!db.mediaGet(+b.deck) || (was && slidesKey(was.slides) !== slidesKey(b.slides)))) delete b.deck;   // slides changed outside the slide editor make its saved file out of date: it is rebuilt next time
    const id = db.presSave(b), ref = new Set(b.deck ? [+b.deck] : []);
    for (const sl of b.slides || []) { for (const x of [sl.img, sl.bgi, sl.poster, ...(sl.els || []).map(e => e.img || e.fimg)]) if (x) ref.add(+x); if (sl.bg && sl.bg !== 'none') ref.add(+sl.bg); }
    for (const x of ref) { const r = db.mediaGet(x); if (r && r.scope === 'pres' && (r.owner == null || r.owner === id)) db.mediaSetOwner(x, id); }
    drop(db.mediaOwned(id).filter(r => !ref.has(r.id)).map(r => r.id));
    live.presEdited(id); return id;   // edits to the live item show at once
  }
  const removePres = id => { db.binPres(id); drop(db.mediaOwned(id).map(r => r.id), true); db.presRemove(id); live.removed('pres', [id]); };
  // which presentations show these items
  const usedBy = ids => { const has = new Set(ids), uses = d => d && [d.bg, ...d.slides.flatMap(s => [s.img, s.bg, s.bgi, ...(s.els || []).map(e => e.img || e.fimg)])].some(x => has.has(+x)); return db.presList().filter(x => uses(db.presGet(x.id))).map(x => x.title); };

  return { MEDIA, inMedia, shown, fileOf, add, upload, drop, emptyBin, readDeck, savePres, removePres, usedBy };
};
module.exports.isFile = isFile;
