const songSearch = require('./search');
const Database = require('better-sqlite3');
module.exports = file => {
  let index = null;
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(`
  CREATE TABLE IF NOT EXISTS songs(id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT DEFAULT '', skey TEXT DEFAULT '', tempo TEXT DEFAULT '', tags TEXT DEFAULT '', body TEXT DEFAULT '', updated INTEGER);
  CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(title, author, tags, body, content='songs', content_rowid='id');
  CREATE TRIGGER IF NOT EXISTS ai AFTER INSERT ON songs BEGIN INSERT INTO fts(rowid,title,author,tags,body) VALUES(new.id,new.title,new.author,new.tags,new.body); END;
  CREATE TRIGGER IF NOT EXISTS ad AFTER DELETE ON songs BEGIN INSERT INTO fts(fts,rowid,title,author,tags,body) VALUES('delete',old.id,old.title,old.author,old.tags,old.body); END;
  CREATE TRIGGER IF NOT EXISTS au AFTER UPDATE ON songs BEGIN INSERT INTO fts(fts,rowid,title,author,tags,body) VALUES('delete',old.id,old.title,old.author,old.tags,old.body); INSERT INTO fts(rowid,title,author,tags,body) VALUES(new.id,new.title,new.author,new.tags,new.body); END;`);
  try { db.exec("ALTER TABLE songs ADD COLUMN ccli TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE songs ADD COLUMN timesig TEXT DEFAULT ''"); } catch {}
  db.exec(`
  CREATE TABLE IF NOT EXISTS media(id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, file TEXT NOT NULL, added INTEGER);
  CREATE TABLE IF NOT EXISTS pres(id INTEGER PRIMARY KEY, title TEXT NOT NULL, data TEXT DEFAULT '{}', updated INTEGER);
  CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);`);
  for (const c of ["scope TEXT DEFAULT 'media'", 'owner INTEGER']) { try { db.exec('ALTER TABLE media ADD COLUMN ' + c); } catch {} }   // v0.5.1: scope = media | bg | pres
  db.exec(`
  CREATE TABLE IF NOT EXISTS bible_books(id INTEGER PRIMARY KEY, name TEXT NOT NULL, abbr TEXT DEFAULT '', testament INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS bible_verses(ver TEXT NOT NULL, book INTEGER NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL, PRIMARY KEY(ver, book, chapter, verse));
  CREATE VIRTUAL TABLE IF NOT EXISTS bible_fts USING fts5(text, content='bible_verses', content_rowid='rowid');
  CREATE TRIGGER IF NOT EXISTS bible_ai AFTER INSERT ON bible_verses BEGIN INSERT INTO bible_fts(rowid,text) VALUES(new.rowid,new.text); END;
  CREATE TRIGGER IF NOT EXISTS bible_ad AFTER DELETE ON bible_verses BEGIN INSERT INTO bible_fts(bible_fts,rowid,text) VALUES('delete',old.rowid,old.text); END;`);
  const ins = db.prepare('INSERT INTO songs(title,author,skey,tempo,tags,body,updated,ccli,timesig,id) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const upd = db.prepare('UPDATE songs SET title=?,author=?,skey=?,tempo=?,tags=?,body=?,updated=?,ccli=?,timesig=? WHERE id=?');
  const v = s => [s.title || 'Untitled', s.author || '', s.key || '', s.tempo || '', s.tags || '', s.body || '', Date.now(), s.ccli || '', s.timesig || ''];
  // An id is never used twice, or a new song or picture would take over what was set for a deleted one.
  // lastIds = the highest id ever used in each table, kept on this computer only (it is not synced).
  const setGet = (k, d) => { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); try { return r ? JSON.parse(r.v) : d; } catch { return d; } };
  const setSet = (k, v) => db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v));
  const top = t => Math.max(setGet('lastIds', {})[t] || 0, db.prepare('SELECT MAX(id) FROM ' + t).pluck().get() || 0);
  const noteId = (t, n = 0) => { const l = setGet('lastIds', {}), m = Math.max(top(t), n); if (m !== l[t]) setSet('lastIds', { ...l, [t]: m }); };
  const noteIds = () => {   // counts ids that are still mentioned somewhere although the item has gone
    const most = a => Math.max(0, ...a.map(Number).filter(Number.isSafeInteger)), bg = setGet('songBg', {}), seen = [];
    for (const { data } of db.prepare('SELECT data FROM pres').all()) try { JSON.parse(data, (k, x) => { if (/^(img|fimg|bgi|bg|poster|deck)$/.test(k)) seen.push(x); return x; }); } catch {}
    noteId('songs', most([...Object.keys(bg), ...Object.keys(setGet('styles', {}).songs || {})])); noteId('media', most([...Object.values(bg), setGet('bg', 0), ...seen])); noteId('pres');
  };
  noteIds();
  // the id to insert under: a deleted item that is saved again gets its own id back, so the save is not lost
  const newId = (t, id) => { const n = top(t); return Number.isSafeInteger(+id) && +id > 0 && +id <= n ? +id : n + 1; };
  const save = s => { if (s.id && upd.run(...v(s), s.id).changes) return s.id; const id = newId('songs', s.id); ins.run(...v(s), id); return id; };
  return {
    save,
    // v1.2 Drive sync: the library as plain rows. core = songs, media, presentations, shared settings; bible = Bible text
    exportLib: part => {
      const all = n => db.prepare('SELECT * FROM ' + n).all();
      return part === 'bible' ? { bible_books: all('bible_books'), bible_verses: all('bible_verses') }
        : { songs: all('songs'), media: all('media'), pres: all('pres'), settings: db.prepare("SELECT k,v FROM settings WHERE k IN ('bg','songBg','styles','service') ORDER BY k").all() };
    },
    importLib: lib => db.transaction(() => {
      noteIds();
      for (const [t, rows] of Object.entries(lib)) {
        const cols = db.prepare('PRAGMA table_info(' + t + ')').all().map(c => c.name);
        if (t === 'settings') db.prepare("DELETE FROM settings WHERE k IN ('bg','songBg','styles','service')").run(); else db.prepare('DELETE FROM ' + t).run();
        if (!rows.length) continue;
        const use = Object.keys(rows[0]).filter(c => cols.includes(c)), ins = db.prepare(`INSERT OR REPLACE INTO ${t}(${use}) VALUES(${use.map(() => '?')})`);
        for (const r of rows) ins.run(...use.map(c => r[c]));
      }
      noteIds();
    })(),
    isEmpty: part => !db.prepare(part === 'bible' ? 'SELECT 1 FROM bible_verses LIMIT 1' : 'SELECT 1 FROM songs UNION SELECT 1 FROM pres LIMIT 1').get(),
    mediaNames: () => Object.fromEntries(db.prepare('SELECT file, name FROM media').all().map(r => [r.file, r.name])),
    backup: dest => db.backup(dest),
    saveMany: db.transaction(a => a.map(save)),
    get: id => db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli,timesig FROM songs WHERE id=?').get(id),
    remove: id => {   // its own background and text style go with it
      noteId('songs'); db.prepare('DELETE FROM songs WHERE id=?').run(id);
      const bg = setGet('songBg', {}), st = setGet('styles', {});
      if (id in bg) { delete bg[id]; setSet('songBg', bg); }
      if (st.songs && id in st.songs) { delete st.songs[id]; setSet('styles', st); }
    },
    // the same details for many songs: only what is given changes. add / drop = themes
    bulk: db.transaction((ids, set, add, drop) => {
      const low = a => a.map(x => x.toLowerCase()), list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean); let n = 0;
      for (const id of ids) {
        const s = db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli,timesig FROM songs WHERE id=?').get(id); if (!s) continue;
        for (const k of ['author', 'tempo', 'timesig']) if (set[k]) s[k] = String(set[k]);
        const kept = list(s.tags).filter(t => !low(list(drop)).includes(t.toLowerCase()));
        s.tags = [...kept, ...list(add).filter(t => !low(kept).includes(t.toLowerCase()))].join(', ');
        save(s); n++;
      }
      return n;
    }),
    songIndex: () => db.prepare('SELECT id,title,ccli FROM songs').all(),   // every song, for spotting duplicates when importing many files
    // ---- media library (files live in the media folder; this is the index)
    // scope: 'media' (Media tab), 'bg' (Backgrounds tab), 'pres' (pictures that belong to one presentation; owner = its id, null while a draft)
    mediaList: () => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media ORDER BY added DESC, id DESC").all(),
    mediaGet: id => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media WHERE id=?").get(id),
    mediaAdd: (name, type, file, scope = 'media') => Number(db.prepare('INSERT INTO media(id,name,type,file,added,scope) VALUES(?,?,?,?,?,?)').run(newId('media'), name, type, file, Date.now(), scope).lastInsertRowid),
    mediaOwned: owner => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner=?").all(owner),
    mediaOrphans: () => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner IS NULL").all(),
    mediaSetOwner: (id, owner) => db.prepare("UPDATE media SET owner=? WHERE id=? AND scope='pres'").run(owner, id),
    mediaRename: (id, name) => db.prepare('UPDATE media SET name=? WHERE id=?').run(name, id),
    mediaRemove: id => {   // songs that used it as their background go back to the default one
      noteId('media'); db.prepare('DELETE FROM media WHERE id=?').run(id);
      const bg = setGet('songBg', {}), keep = Object.entries(bg).filter(([, m]) => m !== id);
      if (keep.length < Object.keys(bg).length) setSet('songBg', Object.fromEntries(keep));
      if (setGet('bg', null) === id) setSet('bg', null);
    },
    // ---- presentations: data = JSON {bg, tr, slides:[{text, img, bg, tr, trd, loop}]}
    presList: () => db.prepare('SELECT id,title,data FROM pres ORDER BY title COLLATE NOCASE').all().map(r => { let n = 0, b = 0; try { const d = JSON.parse(r.data); n = d.slides.length; b = d.bible; } catch {} return { id: r.id, title: r.title, n, b }; }).filter(r => !r.b).map(({ id, title, n }) => ({ id, title, n })),   // Bible passages are presentations too, but not listed
    presBibleId: title => { for (const r of db.prepare('SELECT id,data FROM pres WHERE title=?').all(title)) { try { if (JSON.parse(r.data).bible) return r.id; } catch {} } return undefined; },
    presGet(id) { const r = db.prepare('SELECT id,title,data FROM pres WHERE id=?').get(id); if (!r) return null; let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, title: r.title, ...(d.deck ? { deck: d.deck } : {}), bg: d.bg == null ? null : d.bg, tr: d.tr || '', slides: d.slides || [], ...(d.bible ? { bible: 1 } : {}) }; },
    presSave(p) { const d = JSON.stringify({ bg: p.bg == null ? null : p.bg, tr: p.tr || '', slides: p.slides || [], ...(p.bible ? { bible: 1 } : {}), ...(p.deck ? { deck: +p.deck, fv: 1 } : {}) }), t = p.title || 'Untitled';
      if (p.id && db.prepare('UPDATE pres SET title=?,data=?,updated=? WHERE id=?').run(t, d, Date.now(), p.id).changes) return p.id;
      return Number(db.prepare('INSERT INTO pres(id,title,data,updated) VALUES(?,?,?,?)').run(newId('pres', p.id), t, d, Date.now()).lastInsertRowid); },
    presRemove: id => { noteId('pres'); db.prepare('DELETE FROM pres WHERE id=?').run(id); },
    // ---- Bible: books are shared by every version; verses belong to a version (ESV, ...)
    bibleVersions: () => db.prepare('SELECT ver, COUNT(*) AS n FROM bible_verses GROUP BY ver ORDER BY ver').all(),
    bibleBooks: () => db.prepare('SELECT id,name,abbr,testament FROM bible_books ORDER BY id').all(),
    bibleImport: db.transaction((ver, books, verses) => {
      db.prepare('DELETE FROM bible_verses WHERE ver=?').run(ver);
      const bk = db.prepare('INSERT INTO bible_books(id,name,abbr,testament) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,abbr=excluded.abbr,testament=excluded.testament');
      for (const b of books) bk.run(b.id, b.name, b.abbr, b.testament);
      const iv = db.prepare('INSERT OR REPLACE INTO bible_verses(ver,book,chapter,verse,text) VALUES(?,?,?,?,?)');
      for (const v of verses) iv.run(ver, v.book, v.chapter, v.verse, v.text);
    }),
    bibleRemove: ver => db.prepare('DELETE FROM bible_verses WHERE ver=?').run(ver),
    bibleCounts: ver => Object.fromEntries(db.prepare('SELECT book, MAX(chapter) AS n FROM bible_verses WHERE ver=? GROUP BY book').all(ver).map(r => [r.book, r.n])),
    bibleMax: (ver, book) => (db.prepare('SELECT MAX(chapter) AS m FROM bible_verses WHERE ver=? AND book=?').get(ver, book) || {}).m || 0,
    // r = {c1, v1, c2, v2}; v1 null = from the start of c1, v2 null = to the end of c2
    bibleRange: (ver, book, r) => db.prepare('SELECT chapter,verse,text FROM bible_verses WHERE ver=? AND book=? AND (chapter>? OR (chapter=? AND verse>=?)) AND (chapter<? OR (chapter=? AND verse<=?)) ORDER BY chapter,verse')
      .all(ver, book, r.c1, r.c1, r.v1 == null ? 0 : r.v1, r.c2, r.c2, r.v2 == null ? 9999 : r.v2),
    bibleSearch(ver, q, limit = 100) {
      const w = (q.match(/[\p{L}\p{N}']+/gu) || []).map(x => x.replace(/"/g, ''));
      if (!w.length) return [];
      const st = db.prepare('SELECT b.id AS bookId, b.name AS book, v.chapter, v.verse, v.text FROM bible_fts f JOIN bible_verses v ON v.rowid=f.rowid JOIN bible_books b ON b.id=v.book WHERE bible_fts MATCH ? AND v.ver=? ORDER BY v.book, v.chapter, v.verse LIMIT ?');
      const out = [], seen = new Set();   // the exact phrase first, then every verse that has all the words (the last word may be unfinished)
      for (const m of [...(w.length > 1 ? ['"' + w.join(' ') + '"'] : []), w.map(x => `"${x}"*`).join(' ')]) for (const r of st.all(m, ver, limit)) { const k = r.bookId + ':' + r.chapter + ':' + r.verse; if (!seen.has(k)) { seen.add(k); out.push(r); } }
      return out.slice(0, limit);
    },
    // ---- settings: bg = global background media id (or null), songBg = {songId: mediaId | 'none'}
    setGet, setSet,
    search(q, f = {}) {
      const w = [], p = [];
      if (f.key) { w.push('s.skey=?'); p.push(f.key); }
      if (f.time) { w.push('s.timesig=?'); p.push(f.time); }
      if (f.theme) { w.push("(',' || replace(replace(lower(s.tags),', ',','),' ,',',') || ',') LIKE ?"); p.push('%,' + f.theme.toLowerCase() + ',%'); }
      if (f.chords) w.push("s.body " + (f.chords === 'no' ? 'NOT ' : '') + "LIKE '%[%]%'");
      if (f.min) { w.push('CAST(s.tempo AS REAL)>=?'); p.push(+f.min || 0); }
      if (f.max) { w.push("s.tempo<>'' AND CAST(s.tempo AS REAL)<=?"); p.push(+f.max || 0); }
      const rows = db.prepare("SELECT s.id,s.title,s.author,s.skey AS key,s.tempo,s.body LIKE '%[%]%' AS chords FROM songs s" + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY s.title COLLATE NOCASE').all(...p);
      if (!q.trim()) return f.all ? rows : rows.slice(0, 500);
      const ver = db.prepare('SELECT total_changes()').pluck().get();   // rebuild the word index only after something changed
      if (!index || index.ver !== ver) index = { ver, ...songSearch.makeIndex(db.prepare('SELECT id,title,author,tags,body FROM songs').all()) };
      const byId = new Map(rows.map(r => [r.id, r]));
      return songSearch.find(index, q).map(id => byId.get(id)).filter(Boolean).slice(0, 200);
    },
    facets() {
      const col = c => db.prepare(`SELECT DISTINCT ${c} AS v FROM songs WHERE ${c}<>'' ORDER BY ${c}`).all().map(r => r.v);
      const themes = new Set();
      db.prepare("SELECT tags FROM songs WHERE tags<>''").all().forEach(r => r.tags.split(',').map(x => x.trim()).filter(Boolean).forEach(x => themes.add(x)));
      return { keys: col('skey'), times: col('timesig'), tempo: db.prepare("SELECT MIN(CAST(tempo AS REAL)) AS lo, MAX(CAST(tempo AS REAL)) AS hi FROM songs WHERE CAST(tempo AS REAL)>0").get(), themes: [...themes].sort((a, b) => a.localeCompare(b)) };
    }
  };
};
