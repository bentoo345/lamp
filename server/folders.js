// Folders for songs, presentations and media (v3.4). A folder is a list of names pointing at things: one thing may be in several, and nothing is moved or deleted with a folder.
// Kept as one shared setting, so Google Drive carries it: { id: { kind, name, items: { song number: 1 } } }. What was deleted stays in the list unseen, so it is back in its folder when it is restored.
const { randomUUID } = require('crypto');
// Pinned presentations (v3.6.3) are a folder too, with an id of its own, so Google Drive and an older LAMP already know how to carry them.
const PINS = 'pinned', KINDS = ['songs', 'pres', 'media'], MOST = 500, own = (o, k) => Object.hasOwn(o, k);
const nums = l => (Array.isArray(l) ? l : []).map(Number).filter(n => Number.isSafeInteger(n) && n > 0);
module.exports = db => {
  // it may have come from Google Drive: only what belongs in a folder is read
  const all = () => { const f = db.setGet('folders', {}), out = {}; if (f && typeof f === 'object') for (const id of Object.keys(f)) { const x = f[id]; if (/^[\w-]{4,64}$/.test(id) && id !== '__proto__' && x && KINDS.includes(x.kind)) out[id] = { kind: x.kind, name: String(x.name || '').slice(0, 80), items: Object.fromEntries(nums(Object.keys(x.items || {})).map(n => [n, 1])) }; } return out; };
  const here = { songs: () => db.songIndex().map(s => s.id), pres: () => db.presList().map(p => p.id), media: () => db.mediaList().filter(m => m.scope === 'media').map(m => m.id) };
  const list = () => { const have = Object.fromEntries(KINDS.map(k => [k, new Set(here[k]())])); return Object.entries(all()).map(([id, f]) => ({ id, kind: f.kind, name: f.name, ids: Object.keys(f.items).map(Number).filter(n => have[f.kind].has(n)) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })); };
  // { id, name, add, drop, remove }; without an id: a new folder of that kind. A name that is taken: that folder
  function change(b) {
    const f = all(), name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80); let id = String(b.id || ''); if (id === PINS && !own(f, id)) f[id] = { kind: 'pres', name: 'Pinned', items: {} };
    if (id && !own(f, id)) return { error: 'That folder is no longer here.' };
    if (b.remove) { if (id) delete f[id]; } else {
      const twin = name && Object.keys(f).find(x => x !== id && x !== PINS && f[x].kind === (id ? f[id].kind : b.kind) && f[x].name.toLowerCase() === name.toLowerCase());
      if (id && twin) return { error: 'There is a folder with that name already.' };
      if (!id) { if (!KINDS.includes(b.kind) || !name) return { error: 'Give the folder a name.' }; if (twin) id = twin; else { if (Object.keys(f).length >= MOST) return { error: 'There are too many folders.' }; id = randomUUID().slice(0, 13); f[id] = { kind: b.kind, name, items: {} }; } }
      if (name && !twin) f[id].name = name; for (const n of nums(b.add)) f[id].items[n] = 1; for (const n of nums(b.drop)) delete f[id].items[n];
    }
    db.setSet('folders', f); return { id, folders: list() };
  }
  return { list, change, ids: id => { const f = all(); return own(f, String(id)) ? Object.keys(f[id].items).map(Number) : []; } };
};
