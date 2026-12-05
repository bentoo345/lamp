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
  const ins = db.prepare('INSERT INTO songs(title,author,skey,tempo,tags,body,updated,ccli,timesig) VALUES(?,?,?,?,?,?,?,?,?)');
  const upd = db.prepare('UPDATE songs SET title=?,author=?,skey=?,tempo=?,tags=?,body=?,updated=?,ccli=?,timesig=? WHERE id=?');
  const v = s => [s.title || 'Untitled', s.author || '', s.key || '', s.tempo || '', s.tags || '', s.body || '', Date.now(), s.ccli || '', s.timesig || ''];
  const save = s => s.id ? (upd.run(...v(s), s.id), s.id) : Number(ins.run(...v(s)).lastInsertRowid);
  return {
    save,
    saveMany: db.transaction(a => a.map(save)),
    get: id => db.prepare('SELECT id,title,author,skey AS key,tempo,tags,body,ccli,timesig FROM songs WHERE id=?').get(id),
    remove: id => db.prepare('DELETE FROM songs WHERE id=?').run(id),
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
