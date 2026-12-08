const Database = require('better-sqlite3');
module.exports = file => {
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
  const ins = db.prepare('INSERT INTO songs(title,author,skey,tempo,tags,body,updated,ccli,timesig) VALUES(?,?,?,?,?,?,?,?,?)');
  const upd = db.prepare('UPDATE songs SET title=?,author=?,skey=?,tempo=?,tags=?,body=?,updated=?,ccli=?,timesig=? WHERE id=?');
  const v = s => [s.title || 'Untitled', s.author || '', s.key || '', s.tempo || '', s.tags || '', s.body || '', Date.now(), s.ccli || '', s.timesig || ''];
  const save = s => s.id ? (upd.run(...v(s), s.id), s.id) : Number(ins.run(...v(s)).lastInsertRowid);
  return {
    save,
    saveMany: db.transaction(a => a.map(save)),
    get: id => db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli,timesig FROM songs WHERE id=?').get(id),
    remove: id => db.prepare('DELETE FROM songs WHERE id=?').run(id),
    // ---- media library (files live in the media folder; this is the index)
    // scope: 'media' (Media tab), 'bg' (Backgrounds tab), 'pres' (pictures that belong to one presentation; owner = its id, null while a draft)
    mediaList: () => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media ORDER BY added DESC, id DESC").all(),
    mediaGet: id => db.prepare("SELECT id,name,type,file,COALESCE(scope,'media') AS scope,owner FROM media WHERE id=?").get(id),
    mediaAdd: (name, type, file, scope = 'media') => Number(db.prepare('INSERT INTO media(name,type,file,added,scope) VALUES(?,?,?,?,?)').run(name, type, file, Date.now(), scope).lastInsertRowid),
    mediaOwned: owner => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner=?").all(owner),
    mediaOrphans: () => db.prepare("SELECT id,file FROM media WHERE scope='pres' AND owner IS NULL").all(),
    mediaSetOwner: (id, owner) => db.prepare("UPDATE media SET owner=? WHERE id=? AND scope='pres'").run(owner, id),
    mediaRename: (id, name) => db.prepare('UPDATE media SET name=? WHERE id=?').run(name, id),
    mediaRemove: id => db.prepare('DELETE FROM media WHERE id=?').run(id),
    // ---- presentations: data = JSON {bg, tr, slides:[{text, img, bg, tr, trd, loop}]}
    presList: () => db.prepare('SELECT id,title,data FROM pres ORDER BY title COLLATE NOCASE').all().map(r => { let n = 0; try { n = JSON.parse(r.data).slides.length; } catch {} return { id: r.id, title: r.title, n }; }),
    presGet(id) { const r = db.prepare('SELECT id,title,data FROM pres WHERE id=?').get(id); if (!r) return null; let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, title: r.title, bg: d.bg == null ? null : d.bg, tr: d.tr || '', slides: d.slides || [] }; },
    presSave(p) { const d = JSON.stringify({ bg: p.bg == null ? null : p.bg, tr: p.tr || '', slides: p.slides || [] }), t = p.title || 'Untitled';
      if (p.id) { db.prepare('UPDATE pres SET title=?,data=?,updated=? WHERE id=?').run(t, d, Date.now(), p.id); return p.id; }
      return Number(db.prepare('INSERT INTO pres(title,data,updated) VALUES(?,?,?)').run(t, d, Date.now()).lastInsertRowid); },
    presRemove: id => db.prepare('DELETE FROM pres WHERE id=?').run(id),
    // ---- settings: bg = global background media id (or null), songBg = {songId: mediaId | 'none'}
    setGet(k, d) { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); try { return r ? JSON.parse(r.v) : d; } catch { return d; } },
    setSet: (k, v) => db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    search(q, f = {}) {
      const t = q.trim().split(/\s+/).map(w => w.replace(/"/g, '')).filter(Boolean).map(w => `"${w}"*`);
      const w = [], p = [];
      if (f.key) { w.push('s.skey=?'); p.push(f.key); }
      if (f.time) { w.push('s.timesig=?'); p.push(f.time); }
      if (f.theme) { w.push("(',' || replace(replace(lower(s.tags),', ',','),' ,',',') || ',') LIKE ?"); p.push('%,' + f.theme.toLowerCase() + ',%'); }
      const W = w.length ? (t.length ? ' AND ' : ' WHERE ') + w.join(' AND ') : '';
      return t.length
        ? db.prepare('SELECT s.id,s.title,s.author,s.skey AS key FROM fts f JOIN songs s ON s.id=f.rowid WHERE fts MATCH ?' + W + ' ORDER BY rank LIMIT 200').all(t.join(' '), ...p)
        : db.prepare('SELECT s.id,s.title,s.author,s.skey AS key FROM songs s' + W + ' ORDER BY s.title COLLATE NOCASE LIMIT 500').all(...p);
    },
    facets() {
      const col = c => db.prepare(`SELECT DISTINCT ${c} AS v FROM songs WHERE ${c}<>'' ORDER BY ${c}`).all().map(r => r.v);
      const themes = new Set();
      db.prepare("SELECT tags FROM songs WHERE tags<>''").all().forEach(r => r.tags.split(',').map(x => x.trim()).filter(Boolean).forEach(x => themes.add(x)));
      return { keys: col('skey'), times: col('timesig'), themes: [...themes].sort((a, b) => a.localeCompare(b)) };
    }
  };
};
