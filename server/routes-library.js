// The library: songs, presentations, media, backgrounds, text styles, fonts and Bibles. How routes work: see api.js
const fs = require('fs'), path = require('path');
const bible = require('../lib/bible'), yt = require('../lib/youtube'), openOS = require('../lib/platform'), { send, stop } = require('./pages');
const BLANK = path.join(__dirname, '..', 'public', 'blank-deck.dat'), said = e => ({ error: String(e.message || e) });
const numbers = l => (Array.isArray(l) ? l : []).map(Number).filter(Number.isSafeInteger);

const meaning = require('../lib/meaning'), web = require('../lib/webimport');
module.exports = ({ db, live, files, fonts, exported }) => {
  const OK = { ok: 1 }, folders = require('./folders')(db);
  const songs = {
    'POST /api/songs/named': async q => ({ l: require('../lib/named')(db, ((await q.body()).l || []).map(String)) }),   // the songs that team messages name
    'GET /api/songs': q => db.search(q.get('q') || '', { ...Object.fromEntries(['key', 'theme', 'time', 'chords', 'min', 'max', 'all'].map(k => [k, q.get(k)])), ...(q.get('folder') ? { ids: folders.ids(q.get('folder')) } : {}) }),
    'GET /api/folders': () => folders.list(),
    'POST /api/folders': async q => folders.change(await q.body()),
    'POST /api/songs': async q => { const b = await q.body(); if (Array.isArray(b)) return { id: db.saveMany(b) }; const id = db.save(b); live.songEdited([+id]); return { id }; },
    // close in meaning to what was typed (meaning.js); not = found already. ask: the same with the help of an AI, when somebody presses the button
    'GET /api/songs/like': async q => { const e = await meaning.engines(db); return { songs: db.like(q.get('q') || '', (q.get('not') || '').split(',').map(Number)), ai: e.length > 0, own: !!(e[0] || {}).own }; },   // own: the AI is on this computer, so it may be asked without a press
    'POST /api/songs/ask': async q => { const b = await q.body(), errs = []; for (const say of await meaning.engines(db)) { const r = await meaning.ask(b.q, say); if (!r.error) return { songs: db.like(b.q, Array.isArray(b.not) ? b.not.map(Number) : [], r.want), by: r.by }; errs.push(r.error); } return { error: errs.join(' ') || 'First set up AI in Settings, AI.' }; },
    // the published words of a song in another language: pages that may have them, and the words on one of them (webimport.js). Nothing is saved here
    'POST /api/songs/words/find': async q => { const b = await q.body(); try { return { pages: await web.searchWords(b) }; } catch (e) { return { error: String(e.message || e) }; } },
    'POST /api/songs/words/read': async q => { const b = await q.body(); try { return await web.readWords(b); } catch (e) { return { error: String(e.message || e) }; } },
    'GET /api/songs/index': () => db.songIndex(),
    'GET /api/songs/words': () => db.songWords(),   // title, themes and words of every song, to suggest themes from
    '/api/facets': () => db.facets(),
    'POST /api/songs/bulk': async q => { const b = await q.body(), ids = numbers(b.ids), n = db.bulk(ids, b.set || {}, b.add, b.drop); live.songEdited(ids); return { n }; },
    'POST /api/songs/delete': async q => { const ids = numbers((await q.body()).ids); for (const id of ids) { db.binSong(id); db.remove(id); } live.removed('song', ids); return OK; },
    'POST /api/songs/export': async q => { const b = await q.body(); try { const r = await require('../lib/export').save(numbers(b.ids).map(db.get).filter(Boolean), b.format, { chords: b.chords !== false }); exported.folder = r.folder; return r; } catch (e) { return said(e); } },
    'POST /api/songs/translate': async q => require('../lib/translate').translate(db, await q.body()),   // a draft for the editor; nothing is saved here
    'POST /api/songs/reveal': () => { if (exported.folder) openOS(exported.folder); return {}; },
    'GET /api/songs/:id': q => { const s = db.get(q.id); return s ? { ...s, langs: db.langs(q.id) } : {}; },
    'DELETE /api/songs/:id': q => { db.binSong(q.id); db.remove(q.id); live.removed('song', [q.id]); return OK; },
    'POST /api/pdf': async q => { try { return { text: await require('../lib/pdf')(await q.raw()) }; } catch (e) { return said(e); } },   // a SongSelect sheet as text
  };

  const media = {   // scope: media | bg | pres | music
    'GET /api/media': () => db.mediaList(),
    'POST /api/media': q => files.upload(q.req, q.get('name') || 'media', q.get('scope')),
    'POST /api/media/used': async q => ({ titles: files.usedBy(numbers((await q.body()).ids)) }),   // asked before deleting
    'POST /api/media/delete': async q => { files.drop(numbers((await q.body()).ids), true); return OK; },
    'DELETE /api/media/:id': q => { files.drop([q.id], true); return OK; },
    'PUT /api/media/:id': async q => { db.mediaRename(q.id, String((await q.body()).name || '').trim() || 'media'); return OK; },
    'POST /api/assets/discard': async q => { files.drop(numbers((await q.body()).ids).filter(id => { const r = db.mediaGet(id); return r && r.scope === 'pres' && r.owner == null; })); return OK; },   // pictures uploaded into a presentation draft that was cancelled
    '/api/youtube/status': () => ({ hasKey: !!db.setGet('ytKey', '') }),
    'POST /api/youtube/key': async q => { db.setSet('ytKey', String((await q.body()).key || '').trim()); return OK; },
    '/api/youtube/search': async q => { try { return { results: await yt.search(q.get('q') || '', db.setGet('ytKey', '')) }; } catch (e) { return offline(e); } },
    'POST /api/youtube/add': async q => {
      const id = yt.videoId((await q.body()).url); if (!id) return { error: 'That is not a YouTube video link.' };
      const had = db.mediaList().some(m => m.type === 'youtube' && m.file === id); try { if (!had) db.mediaAdd(await yt.title(id), 'youtube', id); return { ok: 1, had }; } catch (e) { return offline(e); }
    },
  };
  const offline = e => ({ error: e.message === 'fetch failed' ? 'Could not reach YouTube. Check the internet connection.' : e.message });

  // ---- backgrounds and text styles
  const looks = {
    'GET /api/settings': () => ({ bg: db.setGet('bg', null), bibleBg: db.setGet('bibleBg', true), presBg: db.setGet('presBg', null), songBg: db.setGet('ownBg', {}), slideBg: db.setGet('slideBg', {}), styles: db.setGet('styles', {}) }),
    'POST /api/settings': async q => {
      const b = await q.body(); if ('bg' in b) db.setSet('bg', b.bg || null); if ('bibleBg' in b) db.setSet('bibleBg', typeof b.bibleBg === 'number' ? b.bibleBg : !!b.bibleBg); if ('presBg' in b) db.setSet('presBg', b.presBg || null);
      if (b.songId && 'slides' in b) { const l = db.setGet('slideBg', {}); if (b.slides && Object.keys(b.slides).length) l[b.songId] = b.slides; else delete l[b.songId]; db.setSet('slideBg', l); }   // backgrounds on single slides of a song: { place in the song: a media number }
      if (b.songId && !('slides' in b)) { const l = db.setGet('ownBg', {}); if (b.songBg == null) delete l[b.songId]; else l[b.songId] = b.songBg; db.setSet('ownBg', l); const m = db.setGet('slideBg', {}); if (!b.keep && m[b.songId]) { delete m[b.songId]; db.setSet('slideBg', m); } }   // a song's own background, wherever it is used
      if (b.style) {   // { scope: 'song' | 'bible' | a song id, value: style or null }
        const st = db.setGet('styles', {}), { scope, value } = b.style;
        if (scope === 'song' || scope === 'bible') st[scope] = value || {};
        else { st.songs = st.songs || {}; if (value && Object.keys(value).length) st.songs[scope] = value; else delete st.songs[scope]; }
        db.setSet('styles', st);
      }
      live.bcast(); return OK;
    },
    'GET /api/fonts': () => fonts.list(),
    'POST /api/fonts': async q => { const name = q.get('name') || ''; if (!/\.(ttf|otf)$/i.test(name)) { q.req.resume(); return { error: 'Fonts must be .ttf or .otf files: ' + name }; } fonts.add(name, await q.raw()); live.bcast(); return OK; },
  };

  // ---- presentations, and the PowerPoint file behind each one that the slide editor opens
  const parts = require('../lib/deckparts'); let base = null;   // the presentation that is open in the editor: its marks (deckparts.js), and which slides LAMP had then
  const slidesOf = id => { const p = db.presGet(id); return p ? require('crypto').createHash('sha1').update(JSON.stringify(p.slides)).digest('hex') : ''; };
  const places = q => String(q.get('from') || '').split(',').slice(0, 5000).map(x => /^\d{1,4}$/.test(x) ? +x : null);
  let editing = [];   // the font files for the presentation being edited
  const bytes = (q, data) => { q.res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); q.res.end(data); };
  const deckFile = id => { const f = files.fileOf(id); return f && f.endsWith('.pptx') ? f : null; };
  // the kept file, or one made from the slides
  function deckOf(q) {
    const pr = db.presGet(+q.get('pres')); if (!pr) return stop(q.res, 404, 'Not found');
    const kept = pr.deck && files.fileOf(pr.deck); if (kept) return bytes(q, fs.readFileSync(kept));
    if (files.mark(pr.slides)) db.presSave(pr);
    bytes(q, require('../lib/deckmake').make(pr, files.picture, fs.readFileSync(BLANK)));
  }
  const pres = {
    'GET /api/pres': () => { const left = new Set(files.drafts.list()); return db.presList().map(p => left.has(p.id) ? { ...p, draft: 1 } : p); },   // draft: an edit of it was not finished
    'POST /api/pres/write': async q => require('../lib/localllm').slides(await meaning.engines(db), await q.body()),   // slides from notes, by the AI that is set up. Nothing is saved here
    'POST /api/pres': async q => ({ id: files.savePres(await q.body()) }),
    'POST /api/pres/delete': async q => { numbers((await q.body()).ids).forEach(files.removePres); return OK; },
    'GET /api/pres/:id': q => db.presGet(q.id) || {},
    'DELETE /api/pres/:id': q => { files.removePres(q.id); return OK; },
    'POST /api/pptx': async q => { const buf = await q.raw(); try { return files.readDeck(buf, (q.get('name') || 'Presentation').replace(/\.pptx$/i, '')); } catch (e) { return said(e); } },   // pictures become presentation assets; nothing is saved until the editor's Save
    'GET /api/deck': q => { if (q.get('pres')) return deckOf(q); const f = deckFile(q.get('m')); if (!f) return stop(q.res, 404, 'Not found'); q.res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); send(q.res, f); },
    'GET /api/deck/frames': q => { const f = deckFile(q.get('m')); if (!f) return stop(q.res, 404, 'Not found'); bytes(q, require('../lib/deckmake').frames(fs.readFileSync(f), +q.get('n') || 0)); },   // only the n-th table or chart of every slide, for the editor to draw
    // what the editor has just opened, as the editor writes it: afterwards it shows which slides were changed. from: see below
    'POST /api/deck/base': async q => { const buf = await q.raw(); try { base = { id: +q.get('id') || 0, was: slidesOf(+q.get('id')), marks: parts.marks(buf) }; } catch (e) { base = null; return said(e); } return OK; },
    'GET /api/deck/draft': q => { const d = files.drafts.get(q.get('id')); if (!q.get('file')) return d ? { at: d.at, title: d.title, from: d.from } : {}; if (!d) return stop(q.res, 404, 'Not found'); base = d.base; bytes(q, fs.readFileSync(d.file)); },
    'POST /api/deck/draft': async q => { const buf = await q.raw(), id = +q.get('id') || 0; if (id && !db.presGet(id)) return { error: 'That presentation is no longer in the library' }; files.drafts.save(id, buf, { title: String(q.get('name') || '').slice(0, 1000), from: places(q), base: base && base.id === id ? base : null }); return OK; },
    'POST /api/deck/draft/drop': async q => { files.drafts.drop((await q.body()).id); return OK; },
    // The slide editor saved: keep the file and read its slides. from: for each slide, its place when the presentation was opened, or nothing for a new one.
    // A slide that was not touched stays exactly as LAMP had it; one that was keeps the settings that are LAMP's own
    'POST /api/deck': async q => {
      const buf = await q.raw(), id = +q.get('id') || 0, old = db.presGet(id) || {}, title = q.get('name') || old.title || 'Presentation', was = old.slides || [];
      try {
        const from = places(q), now = parts.marks(buf), b = base && base.id === id && base.was === slidesOf(id) ? base : null, keep = new Map(was.filter(s => s.keep).map(s => [s.keep, s])), copyOf = m => b ? b.marks.indexOf(m) : -1;
        const d = files.readDeck(buf, title, (s, n) => {
          const i = b && Number.isInteger(from[n]) && was[from[n]] ? from[n] : copyOf(now[n]), w = was[i], drawn = w && (old.fv || !old.deck) && !(w.els || []).some(e => e.fr != null && !e.img);
          if (w && b.marks[i] === now[n] && drawn) return w;
          const m = /LAMP-KEEP-(\w+)/.exec(s.text || JSON.stringify(s.els || [])), video = m && keep.get(m[1]);
          if (video && s.els.length <= 2) return video;   // otherwise what was added to a video slide is kept, on its still picture
          if (video) s.els = s.els.filter(e => !JSON.stringify(e).includes('LAMP-KEEP-'));
          if (w) { if (w.rv) s.rv = true; if (w.words) s.words = w.words; if (s.clear && w.bg != null) s.bg = w.bg; if ((w.tr || '') === (s.tr || '')) { if (w.trd) s.trd = w.trd; else delete s.trd; } }
          return s;
        });
        const saved = files.savePres({ id: old.id, title, bg: old.bg, tr: old.tr, slides: d.slides, deck: d.deck }, true, from); files.drafts.drop(id);
        base = { id: saved, was: slidesOf(saved), marks: now };   // the editor may stay open
        return { id: saved, skipped: d.skipped };
      } catch (e) { return said(e); }
    },
    'POST /api/deckfonts': async q => { const b = await q.body(); editing = fonts.forEditor(b.names, b.text); return editing.map(f => f.key); },
    'GET /api/deckfont': async q => { const f = editing[+q.get('i')], data = f && await f.data().catch(e => { console.warn('Font:', e.message); return null; }); q.res.writeHead(data ? 200 : 404, { 'Content-Type': 'text/plain' }); q.res.end(data ? Buffer.from(data).toString('base64') : ''); },
  };
  return { ...songs, ...media, ...looks, ...pres, '/api/bible/*': q => bible.route(db, q.req, q.path, q.url, q.body, (code, o) => q.json(code, o), true) };
};
