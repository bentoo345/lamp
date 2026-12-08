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
  const ins = db.prepare('INSERT INTO songs(title,author,skey,tempo,tags,body,updated,ccli) VALUES(?,?,?,?,?,?,?,?)');
  const upd = db.prepare('UPDATE songs SET title=?,author=?,skey=?,tempo=?,tags=?,body=?,updated=?,ccli=? WHERE id=?');
  const v = s => [s.title || 'Untitled', s.author || '', s.key || '', s.tempo || '', s.tags || '', s.body || '', Date.now(), s.ccli || ''];
  const save = s => s.id ? (upd.run(...v(s), s.id), s.id) : Number(ins.run(...v(s)).lastInsertRowid);
  return {
    save,
    saveMany: db.transaction(a => a.map(save)),
    get: id => db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli FROM songs WHERE id=?').get(id),
    remove: id => db.prepare('DELETE FROM songs WHERE id=?').run(id),
    search(q) {
      const t = q.trim().split(/\s+/).map(w => w.replace(/"/g, '')).filter(Boolean).map(w => `"${w}"*`);
      return t.length
        ? db.prepare('SELECT s.id,s.title,s.author,s.skey AS key FROM fts f JOIN songs s ON s.id=f.rowid WHERE fts MATCH ? ORDER BY rank LIMIT 200').all(t.join(' '))
        : db.prepare('SELECT id,title,author,skey AS key FROM songs ORDER BY title COLLATE NOCASE LIMIT 500').all();
    }
  };
};
