const songSearch = require('./search'), meaning = require('./meaning'), merge = require('./merge');
const { randomInt, randomUUID } = require('crypto');
const Database = require('better-sqlite3'), fs = require('fs'), path = require('path');
// Keys, sign-ins and PINs are kept beside the library in a file of their own, so that copying or sharing the library or a backup never gives them away (v3.0.0)
const SECRET = ['gemini', 'canva', 'ytKey', 'remote', 'desks', 'lightremote', 'passes'], safes = new Map();
function safe(file) {
  if (!file || file === ':memory:') return null; const f = path.join(path.dirname(path.resolve(file)), path.basename(file, '.db') + '-keys.json'); if (safes.has(f)) return safes.get(f);
  let all = {}; try { all = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') try { fs.renameSync(f, f + '.damaged'); } catch {} }
  const s = { get: k => all[k], set(k, v) { all[k] = v; fs.writeFileSync(f + '.tmp', JSON.stringify(all), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); } }; safes.set(f, s); return s;
}
// ---- a library that comes from Google Drive may have been changed by anybody who shares it: only what belongs in a library is taken
const PARTS = ['songs', 'media', 'pres', 'settings', 'bible_books', 'bible_verses'], SHARED = ['bg', 'bibleBg', 'presBg', 'ownBg', 'slideBg', 'styles', 'service', 'folders'];
const mediaOk = r => typeof r.file === 'string' && (r.type === 'youtube' ? /^[\w-]{6,20}$/.test(r.file) : r.type === 'link' ? /^(https:\/\/|spotify:)[^\s"'<>\\]+$/.test(r.file) : ['image', 'video', 'audio', 'file'].includes(r.type) && r.file.length < 255 && !/^\.|[\\/"'<>&\0]/.test(r.file));
const rowsOk = (t, rows) => (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object' && (t === 'settings' ? SHARED.includes(r.k) : t === 'bible_verses' ? ['book', 'chapter', 'verse'].every(k => Number.isSafeInteger(r[k])) : Number.isSafeInteger(r.id) && (t !== 'media' || mediaOk(r))));
module.exports = file => {
  let index = null, near = null;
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
  try { db.exec('ALTER TABLE songs ADD COLUMN langs TEXT'); } catch {}   // v2.9.2: the song in other languages, { on, last, t: { ms: [[section, words], …] } }. The one on the slides is also in body, as {tr: …} lines
  db.exec(`
  CREATE TABLE IF NOT EXISTS media(id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, file TEXT NOT NULL, added INTEGER);
  CREATE TABLE IF NOT EXISTS pres(id INTEGER PRIMARY KEY, title TEXT NOT NULL, data TEXT DEFAULT '{}', updated INTEGER);
  CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);`);
  // v2.8: saved services, which songs were used on which day, and Recently deleted (this computer only)
  db.exec(`
  CREATE TABLE IF NOT EXISTS services(uid TEXT PRIMARY KEY, name TEXT NOT NULL, day TEXT DEFAULT '', items TEXT DEFAULT '[]', updated INTEGER);
  CREATE TABLE IF NOT EXISTS plays(song INTEGER NOT NULL, day TEXT NOT NULL, title TEXT, author TEXT, ccli TEXT, PRIMARY KEY(song, day));
  CREATE TABLE IF NOT EXISTS bin(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT, at INTEGER NOT NULL, data TEXT NOT NULL);`);
  try { db.exec('ALTER TABLE services ADD COLUMN tpl INTEGER'); } catch {}   // v2.9: 1 = a template
  try { db.exec('ALTER TABLE services ADD COLUMN bg TEXT'); } catch {}   // v2.8.1: a media number, 'none' (black), or empty for the default background
  for (const c of ["scope TEXT DEFAULT 'media'", 'owner INTEGER']) { try { db.exec('ALTER TABLE media ADD COLUMN ' + c); } catch {} }   // v0.5.1: scope = media | bg | pres
  db.exec(`
  CREATE TABLE IF NOT EXISTS bible_books(id INTEGER PRIMARY KEY, name TEXT NOT NULL, abbr TEXT DEFAULT '', testament INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS bible_verses(ver TEXT NOT NULL, book INTEGER NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL, PRIMARY KEY(ver, book, chapter, verse));
  CREATE VIRTUAL TABLE IF NOT EXISTS bible_fts USING fts5(text, content='bible_verses', content_rowid='rowid');
  CREATE TRIGGER IF NOT EXISTS bible_ai AFTER INSERT ON bible_verses BEGIN INSERT INTO bible_fts(rowid,text) VALUES(new.rowid,new.text); END;
  CREATE TRIGGER IF NOT EXISTS bible_ad AFTER DELETE ON bible_verses BEGIN INSERT INTO bible_fts(bible_fts,rowid,text) VALUES('delete',old.rowid,old.text); END;`);
  const ins = db.prepare('INSERT INTO songs(title,author,skey,tempo,tags,body,updated,ccli,timesig,langs,id) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const upd = db.prepare('UPDATE songs SET title=?,author=?,skey=?,tempo=?,tags=?,body=?,updated=?,ccli=?,timesig=?,langs=COALESCE(?,langs) WHERE id=?');
  const v = s => [s.title || 'Untitled', s.author || '', s.key || '', s.tempo || '', s.tags || '', s.body || '', Date.now(), s.ccli || '', s.timesig || '', s.langs && typeof s.langs === 'object' ? JSON.stringify(s.langs) : null];   // langs not given = left as they are
  // An id is never used twice, or a new song or picture would take over what was set for a deleted one.
  // lastIds = the highest id ever used in each table, kept on this computer only (it is not synced).
  const keys = safe(file);
  const setGet = (k, d) => { if (keys && SECRET.includes(k)) { const v = keys.get(k); return v === undefined ? d : typeof v === 'object' && v ? structuredClone(v) : v; } const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); try { return r ? JSON.parse(r.v) : d; } catch { return d; } };
  const setSet = (k, v) => keys && SECRET.includes(k) ? keys.set(k, v) : db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v));
  // those of a library from before v3.0.0 move out of it once: written to the new file first, then taken out of the old place
  if (keys) { let moved = false; for (const k of SECRET) { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); if (!r) continue; if (keys.get(k) === undefined) try { keys.set(k, JSON.parse(r.v)); } catch { continue; } db.pragma('secure_delete = ON'); db.prepare('DELETE FROM settings WHERE k=?').run(k); moved = true; } if (moved) try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch {} }
  const top = t => Math.max(setGet('lastIds', {})[t] || 0, db.prepare('SELECT MAX(id) FROM ' + t).pluck().get() || 0);
  const noteId = (t, n = 0) => { const l = setGet('lastIds', {}), m = Math.max(top(t), n); if (m !== l[t]) setSet('lastIds', { ...l, [t]: m }); };
  const noteIds = () => {   // counts ids that are still mentioned somewhere although the item has gone
    const most = a => Math.max(0, ...a.map(Number).filter(Number.isSafeInteger)), bg = setGet('ownBg', {}), was = setGet('songBg', {}), seen = [];
    for (const { data } of db.prepare('SELECT data FROM pres').all()) try { JSON.parse(data, (k, x) => { if (/^(img|fimg|bgi|bg|poster|deck)$/.test(k)) seen.push(x); return x; }); } catch {}
    noteId('songs', most([...Object.keys(bg), ...Object.keys(was), ...Object.keys(setGet('styles', {}).songs || {})])); noteId('media', most([...Object.values(bg), ...Object.values(was), setGet('bg', 0), setGet('presBg', 0), setGet('bibleBg', 0), ...Object.values(setGet('slideBg', {})).flatMap(m => Object.values(m || {})), ...seen])); noteId('pres');
  };
  noteIds();
  // With Google Drive, laptops must not give two different songs the same number: each laptop then numbers its new items from its own block
  const BLOCK = 1e5, own = t => { const b = setGet('idBlock', 0); if (!b) return top(t) + 1; const last = setGet('blockIds', {})[t] || b, n = Math.max(last, db.prepare(`SELECT MAX(id) FROM ${t} WHERE id>=? AND id<?`).pluck().get(b, b + BLOCK) || 0) + 1; setSet('blockIds', { ...setGet('blockIds', {}), [t]: n }); return n; };
  // the id to insert under: a deleted item that is saved again gets its own id back, so the save is not lost
  const newId = (t, id) => Number.isSafeInteger(+id) && +id > 0 && +id <= top(t) ? +id : own(t);
  const save = s => { if (s.id && upd.run(...v(s), s.id).changes) return s.id; const id = newId('songs', s.id); ins.run(...v(s), id); return id; };
  const put = (t, r) => { const cols = db.prepare('PRAGMA table_info(' + t + ')').all().map(c => c.name), use = Object.keys(r).filter(c => cols.includes(c)); db.prepare(`INSERT OR REPLACE INTO ${t}(${use}) VALUES(${use.map(() => '?')})`).run(...use.map(c => r[c])); };
  const row = (t, id) => db.prepare(`SELECT * FROM ${t} WHERE id=?`).get(id);
  // ---- Recently deleted: what was deleted is kept as it was, with its background, text style and pictures
  const toBin = (kind, r, more = {}) => r && db.prepare('INSERT INTO bin(kind,title,at,data) VALUES(?,?,?,?)').run(kind, r.title || r.name || '', Date.now(), JSON.stringify({ row: r, ...more }));
  const binSong = (id, r = row('songs', id)) => toBin('song', r, { bg: setGet('ownBg', {})[id], slides: setGet('slideBg', {})[id], style: (setGet('styles', {}).songs || {})[id] });
  const binPres = (id, r = row('pres', id)) => toBin('pres', r, { media: db.prepare("SELECT * FROM media WHERE scope='pres' AND owner=?").all(id) });
  const binMedia = (id, r = row('media', id)) => toBin('media', r, { songs: Object.entries(setGet('ownBg', {})).filter(([, m]) => m === id).map(([s]) => s), def: setGet('bg', null) === id });
  // ---- services
  const svcRow = r => { let items = []; try { items = JSON.parse(r.items); } catch {} return { uid: r.uid, name: r.name, day: r.day || '', items: Array.isArray(items) ? items : [], ...(r.bg ? { bg: r.bg === 'none' ? 'none' : +r.bg } : {}), ...(r.tpl ? { tpl: true } : {}), updated: r.updated }; };
  const services = () => db.prepare('SELECT * FROM services ORDER BY day DESC, updated DESC').all().map(svcRow);
  const service = uid => { const r = db.prepare('SELECT * FROM services WHERE uid=?').get(String(uid || '')); return r ? svcRow(r) : null; };
  const putService = s => { db.prepare('INSERT OR REPLACE INTO services(uid,name,day,items,updated,bg,tpl) VALUES(?,?,?,?,?,?,?)').run(s.uid, s.name, s.day, JSON.stringify(s.items), s.updated, s.bg ? String(s.bg) : null, s.tpl ? 1 : null); return service(s.uid); };
  const binRestore = db.transaction(id => {
    const b = db.prepare('SELECT * FROM bin WHERE id=?').get(id); if (!b) return null; const { row: r, ...d } = JSON.parse(b.data), t = { song: 'songs', pres: 'pres', media: 'media' }[b.kind];
    if (b.kind === 'service') { putService({ ...r, uid: service(r.uid) ? randomUUID() : r.uid, updated: Date.now() }); }
    else {
      if (row(t, r.id)) r.id = own(t);   // the other version of something that is still there
      if ('updated' in r) r.updated = Date.now(); put(t, r);
      if (b.kind === 'pres') for (const m of d.media || []) if (!row('media', m.id)) put('media', { ...m, owner: r.id });
      if (b.kind === 'song') { if (d.bg != null) setSet('ownBg', { ...setGet('ownBg', {}), [r.id]: d.bg }); if (d.slides) setSet('slideBg', { ...setGet('slideBg', {}), [r.id]: d.slides }); if (d.style) { const st = setGet('styles', {}); setSet('styles', { ...st, songs: { ...st.songs, [r.id]: d.style } }); } }
      if (b.kind === 'media') { const bg = setGet('ownBg', {}); for (const s of d.songs || []) if (!(s in bg)) bg[s] = r.id; setSet('ownBg', bg); if (d.def && setGet('bg', null) == null) setSet('bg', r.id); }
    }
    db.prepare('DELETE FROM bin WHERE id=?').run(id); return { kind: b.kind, title: b.title, id: r.id || r.uid };
  });
  const extraOut = () => ({ services: Object.fromEntries(services().sort((a, b) => a.uid < b.uid ? -1 : 1).map(s => [s.uid, s])), plays: Object.fromEntries(db.prepare('SELECT * FROM plays ORDER BY song, day').all().map(p => [p.song + '|' + p.day, p])) });
  return {
    save,
    // ---- v2.8
    useBlock: () => { if (!setGet('idBlock', 0)) setSet('idBlock', randomInt(1000, 1e6) * BLOCK); },
    services, service,
    saveService: s => { const was = s.uid && service(s.uid), txt = (v, d, n) => v === undefined ? d : String(v).trim().slice(0, n);
      return putService({ uid: was ? was.uid : /^[\w-]{8,64}$/.test(s.uid || '') ? s.uid : randomUUID(), name: txt(s.name, was ? was.name : '', 120) || 'Service', day: /^(\d{4}-\d\d-\d\d)?$/.test(s.day === undefined ? 'x' : s.day) ? s.day : was ? was.day : '',
        items: (Array.isArray(s.items) ? s.items : was ? was.items : []).filter(x => x && typeof x === 'object').slice(0, 500).map(x => ({ ...x, k: x.k || randomUUID().slice(0, 8) })), bg: s.bg === undefined ? was && was.bg : s.bg === 'none' || +s.bg > 0 ? s.bg : null, tpl: s.tpl === undefined ? was && was.tpl : s.tpl, updated: Date.now() }); },
    removeService: uid => { const s = service(uid); if (s) { toBin('service', s); db.prepare('DELETE FROM services WHERE uid=?').run(uid); } return !!s; },
    play: (id, day) => { const s = row('songs', id); if (s) db.prepare('INSERT OR REPLACE INTO plays(song,day,title,author,ccli) VALUES(?,?,?,?,?)').run(id, day, s.title, s.author || '', s.ccli || ''); },
    unplay: (id, day) => db.prepare('DELETE FROM plays WHERE song=? AND day=?').run(id, day).changes,
    // one line for each song: the current title if it is still in the library
    plays: since => db.prepare(`SELECT p.song AS id, COALESCE(s.title, p.title) AS title, COALESCE(s.author, p.author) AS author, COALESCE(NULLIF(s.ccli,''), p.ccli) AS ccli, s.id IS NULL AS gone, COUNT(*) AS n, MAX(p.day) AS last, GROUP_CONCAT(p.day) AS days
      FROM plays p LEFT JOIN songs s ON s.id=p.song WHERE p.day>=? GROUP BY p.song ORDER BY last DESC, n DESC, title COLLATE NOCASE`).all(since || '').map(r => ({ ...r, gone: !!r.gone, days: r.days.split(',').sort().reverse() })),
    binSong, binPres, binMedia, binRestore,
    binList: () => db.prepare('SELECT id,kind,title,at FROM bin ORDER BY at DESC, id DESC').all(),
    // takes entries out for good (older than `before`, or the ones named) and says which files nothing needs any more
    binDrop: db.transaction(({ before, ids }) => {
      const l = ids ? ids.map(id => db.prepare('SELECT * FROM bin WHERE id=?').get(id)).filter(Boolean) : db.prepare('SELECT * FROM bin WHERE at<?').all(before), files = d => { const x = JSON.parse(d); return [x.row, ...(x.media || [])].filter(m => m.file && !['youtube', 'link'].includes(m.type)).map(m => m.file); };
      for (const b of l) db.prepare('DELETE FROM bin WHERE id=?').run(b.id);
      const kept = new Set([...db.prepare('SELECT file FROM media').pluck().all(), ...db.prepare('SELECT data FROM bin').pluck().all().flatMap(files)]);
      return l.flatMap(b => files(b.data)).filter(f => !kept.has(f));
    }),
    exportExtra: extraOut,
    importExtra: db.transaction(x => {
      const had = extraOut(); for (const [uid, s] of Object.entries(had.services)) if (!x.services[uid]) toBin('service', s);
      db.exec('DELETE FROM services; DELETE FROM plays'); for (const s of Object.values(x.services || {})) if (s && /^[\w-]{1,64}$/.test(s.uid)) putService({ ...s, name: String(s.name || 'Service'), day: String(s.day || ''), items: (Array.isArray(s.items) ? s.items : []).filter(i => i && typeof i === 'object') }); for (const p of Object.values(x.plays || {})) put('plays', p);
    }),
    // v1.2 Drive sync: the library as plain rows. core = songs, media, presentations, shared settings; bible = Bible text
    exportLib: part => {
      const all = n => db.prepare('SELECT * FROM ' + n).all();
      return part === 'bible' ? { bible_books: all('bible_books'), bible_verses: all('bible_verses') }
        : { songs: all('songs').map(({ langs, ...s }) => langs === null ? s : { ...s, langs }), media: all('media'), pres: all('pres'), settings: db.prepare("SELECT k,v FROM settings WHERE k IN ('bg','bibleBg','presBg','ownBg','slideBg','styles','service','folders') ORDER BY k").all() };
    },
    // bin: whatever this takes away goes to Recently deleted
    importLib: (given, bin) => db.transaction(() => {
      const lib = Object.fromEntries(PARTS.filter(t => Object.hasOwn(given, t)).map(t => [t, rowsOk(t, given[t])]));
      noteIds();
      if (bin && lib.songs) { const gone = (t, w = '') => { const has = new Set(lib[t].map(r => r.id)); return db.prepare(`SELECT id FROM ${t} ${w}`).pluck().all().filter(id => !has.has(id)); };
        gone('songs').forEach(id => binSong(id)); gone('pres').forEach(id => binPres(id)); gone('media', "WHERE COALESCE(scope,'media')<>'pres'").forEach(id => binMedia(id)); }
      for (const [t, rows] of Object.entries(lib)) {
        const cols = db.prepare('PRAGMA table_info(' + t + ')').all().map(c => c.name);
        if (t === 'settings') db.prepare("DELETE FROM settings WHERE k IN ('bg','bibleBg','presBg','ownBg','slideBg','styles','service')" + (rows.some(r => r.k === 'folders') ? " OR k='folders'" : '')).run(); else db.prepare('DELETE FROM ' + t).run();
        if (!rows.length) continue;
        const given = new Set(rows.flatMap(r => Object.keys(r))), use = cols.filter(c => given.has(c)), ins = db.prepare(`INSERT OR REPLACE INTO ${t}(${use}) VALUES(${use.map(() => '?')})`);
        for (const r of rows) ins.run(...use.map(c => r[c] === undefined ? null : r[c]));
      }
      noteIds();
    })(),
    isEmpty: part => !db.prepare(part === 'bible' ? 'SELECT 1 FROM bible_verses LIMIT 1' : 'SELECT 1 FROM songs UNION SELECT 1 FROM pres LIMIT 1').get(),
    mediaNames: () => Object.fromEntries(db.prepare('SELECT file, name FROM media').all().map(r => [r.file, r.name])),
    backup: dest => db.backup(dest),
    saveMany: db.transaction(a => a.map(save)),
    get: id => db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli,timesig FROM songs WHERE id=?').get(id),
    langs: id => { try { return JSON.parse(db.prepare('SELECT langs FROM songs WHERE id=?').pluck().get(id)) || {}; } catch { return {}; } },
    remove: id => {   // its own background and text style go with it
      noteId('songs'); db.prepare('DELETE FROM songs WHERE id=?').run(id);
      const bg = setGet('ownBg', {}), sb = setGet('slideBg', {}), st = setGet('styles', {});
      if (id in bg) { delete bg[id]; setSet('ownBg', bg); }
      if (id in sb) { delete sb[id]; setSet('slideBg', sb); }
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
    songWords: () => db.prepare('SELECT id,title,tags,body FROM songs ORDER BY title COLLATE NOCASE').all(),
    // ---- media library (files live in the media folder; this is the index)
    // scope: 'media' (Media tab), 'music' (Music tab: type audio, or link with the address as its file), 'bg' (Backgrounds tab), 'pres' (pictures that belong to one presentation; owner = its id, null while a draft)
    mediaList: () => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media ORDER BY added DESC, id DESC").all(),
    mediaGet: id => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media WHERE id=?").get(id),
    mediaAdd: (name, type, file, scope = 'media') => Number(db.prepare('INSERT INTO media(id,name,type,file,added,scope) VALUES(?,?,?,?,?,?)').run(newId('media'), name, type, file, Date.now(), scope).lastInsertRowid),
    mediaOwned: owner => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner=?").all(owner),
    mediaOrphans: () => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner IS NULL").all(),
    mediaSetOwner: (id, owner) => db.prepare("UPDATE media SET owner=? WHERE id=? AND scope='pres'").run(owner, id),
    mediaRename: (id, name) => db.prepare('UPDATE media SET name=? WHERE id=?').run(name, id),
    mediaRemove: id => {   // songs that used it as their background go back to the default one
      noteId('media'); db.prepare('DELETE FROM media WHERE id=?').run(id);
      const bg = setGet('ownBg', {}), keep = Object.entries(bg).filter(([, m]) => m !== id);
      if (keep.length < Object.keys(bg).length) setSet('ownBg', Object.fromEntries(keep));
      if (setGet('bg', null) === id) setSet('bg', null); if (setGet('presBg', null) === id) setSet('presBg', null); if (setGet('bibleBg', true) === id) setSet('bibleBg', true);
    },
    // ---- presentations: data = JSON {bg, tr, slides:[{text, img, bg, tr, trd, loop}]}
    presList: () => db.prepare('SELECT id,title,data FROM pres ORDER BY title COLLATE NOCASE').all().map(r => { let n = 0, b = 0; try { const d = JSON.parse(r.data); n = d.slides.length; b = d.bible; } catch {} return { id: r.id, title: r.title, n, b }; }).filter(r => !r.b).map(({ id, title, n }) => ({ id, title, n })),   // Bible passages are presentations too, but not listed
    presBibleId: title => { for (const r of db.prepare('SELECT id,data FROM pres WHERE title=?').all(title)) { try { if (JSON.parse(r.data).bible) return r.id; } catch {} } return undefined; },
    presGet(id) { const r = db.prepare('SELECT id,title,data FROM pres WHERE id=?').get(id); if (!r) return null; let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, title: r.title, ...(d.deck ? { deck: d.deck, fv: d.fv } : {}), bg: d.bg == null ? null : d.bg, tr: d.tr || '', slides: d.deck ? (d.slides || []).map((s, pn) => ({ ...s, pn })) : d.slides || [], ...(d.bible ? { bible: 1 } : {}) }; },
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
    // ---- settings: bg = global background media id (or null), ownBg = {songId: mediaId | 'none'} (called songBg before v2.8.2), slideBg = {songId: {place in the song: mediaId}} (see slideBg in chords.js), bibleBg = true (as songs) | false | a media id, presBg = a media id or null
    setGet, setSet,
    search(q, f = {}) {
      const w = [], p = [];
      if (f.key) { w.push('s.skey=?'); p.push(f.key); }
      if (f.time) { w.push('s.timesig=?'); p.push(f.time); }
      if (f.theme) { w.push("(',' || replace(replace(lower(s.tags),', ',','),' ,',',') || ',') LIKE ?"); p.push('%,' + f.theme.toLowerCase() + ',%'); }
      if (Array.isArray(f.ids)) { w.push('s.id IN (SELECT value FROM json_each(?))'); p.push(JSON.stringify(f.ids)); }   // the songs of a folder
      if (f.chords) w.push("s.body " + (f.chords === 'no' ? 'NOT ' : '') + "LIKE '%[%]%'");
      if (f.min) { w.push('CAST(s.tempo AS REAL)>=?'); p.push(+f.min || 0); }
      if (f.max) { w.push("s.tempo<>'' AND CAST(s.tempo AS REAL)<=?"); p.push(+f.max || 0); }
      const rows = db.prepare("SELECT s.id,s.title,s.author,s.skey AS key,s.tempo,s.tags,s.body LIKE '%[%]%' AS chords, (s.langs LIKE '%\"t\":{\"%' OR s.body LIKE '%{tr:%') AS more FROM songs s" + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY s.title COLLATE NOCASE').all(...p);
      if (!q.trim()) return f.all ? rows : rows.slice(0, 500);
      const ver = db.prepare('SELECT total_changes()').pluck().get();   // rebuild the word index only after something changed
      if (!index || index.ver !== ver) index = { ver, ...songSearch.makeIndex(db.prepare('SELECT id,title,author,tags,body,langs FROM songs').all().map(s => { let t = {}; try { t = JSON.parse(s.langs).t || {}; } catch {} return { ...s, body: s.body + '\n' + Object.values(t).flat().map(x => x[1]).join('\n') }; })) };
      const byId = new Map(rows.map(r => [r.id, r]));
      return songSearch.find(index, q).map(id => byId.get(id)).filter(Boolean).slice(0, 200);
    },
    // songs close in meaning to what was typed, best first, each with why; `want` = what an AI made of it. not: found already
    like(q, not = [], want = null) {
      const w = want || meaning.read(q); if (!meaning.worth(w)) return []; const ver = db.prepare('SELECT total_changes()').pluck().get();
      if (!near || near.ver !== ver) near = { ver, ...meaning.index(db.prepare('SELECT id,title,author,tags,body,langs,tempo,skey AS key FROM songs').all().map(({ langs, ...s }) => { let t = {}; try { t = JSON.parse(langs).t || {}; } catch {} return { ...s, more: Object.values(t).flat().map(x => x[1]).join('\n') }; })) };
      const l = near.find(w, new Set(not)), row = db.prepare("SELECT s.id,s.title,s.author,s.skey AS key,s.tempo,s.tags,s.body LIKE '%[%]%' AS chords, (s.langs LIKE '%\"t\":{\"%' OR s.body LIKE '%{tr:%') AS more FROM songs s WHERE s.id=?");
      return l.map(x => ({ ...row.get(x.id), why: x.why }));
    },
    facets() {
      const col = c => db.prepare(`SELECT DISTINCT ${c} AS v FROM songs WHERE ${c}<>'' ORDER BY ${c}`).all().map(r => r.v);
      const themes = new Set();
      db.prepare("SELECT tags FROM songs WHERE tags<>''").all().forEach(r => r.tags.split(',').map(x => x.trim()).filter(Boolean).forEach(x => themes.add(x)));
      return { keys: col('skey'), times: col('timesig'), tempo: db.prepare("SELECT MIN(CAST(tempo AS REAL)) AS lo, MAX(CAST(tempo AS REAL)) AS hi FROM songs WHERE CAST(tempo AS REAL)>0").get(), themes: [...themes].sort((a, b) => a.localeCompare(b)) };
    }
  };
};
