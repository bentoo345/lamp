// Three-way merging for Google Drive sync (v2.8): several people plan on their own laptops, and nobody is asked which copy to keep.
// base = how things were the last time this laptop and Google Drive agreed.
const crypto = require('crypto');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hash = o => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');

// one value: whoever changed it wins; if both did, `both` decides (Google Drive's by default)
const value = (b, m, t, both = (m, t) => t) => same(m, t) ? m : same(m, b) ? t : same(t, b) ? m : both(m, t);

// { key: value } on each side. A change beats a deletion; an item only one side has is new, unless it was there before (then the other side deleted it)
function map(b = {}, m = {}, t = {}, both) {
  const out = {};
  for (const k of [...new Set([...Object.keys(t), ...Object.keys(m)])].sort()) {
    const inB = k in b, inM = k in m, inT = k in t;
    if (inM && inT) out[k] = value(inB ? b[k] : undefined, m[k], t[k], both);
    else if (inM ? !inB || !same(m[k], b[k]) : !inB || !same(t[k], b[k])) out[k] = inM ? m[k] : t[k];
  }
  return out;
}

// a service order: items have their own key `k`. The order comes from whoever moved things (the newer copy if both did), and items added on the other side go in after the item they followed there
function list(b, m, t, mineNewer) {
  const by = a => Object.fromEntries(a.map(x => [x.k, x])), B = by(b || []), M = by(m), T = by(t), pick = mineNewer ? x => x : (x, y) => y;
  const keep = map(B, M, T, (x, y) => { const o = pick(x, y), was = B[x.k]; if (!was) return o; const r = {}; for (const f of new Set([...Object.keys(x), ...Object.keys(y)])) { const v = value(was[f], x[f], y[f], pick); if (v !== undefined) r[f] = v; } return r; });
  const ks = a => a.map(x => x.k).filter(k => k in B && k in M && k in T).join(), was = ks(b || []);   // did this side move anything?
  const lead = ks(m) === was ? t : ks(t) === was ? m : mineNewer ? m : t, rest = lead === m ? t : m, out = lead.map(x => x.k).filter(k => k in keep);
  rest.forEach((x, i) => { if (!(x.k in keep) || out.includes(x.k)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const p = out.indexOf(rest[j].k); if (p >= 0) { at = p + 1; break; } } out.splice(at, 0, x.k); });
  return out.map(k => keep[k]);
}

// { services: { uid: { name, day, items, updated } }, plays: { 'song|day': {...} } }
function extra(b, m, t) {
  b = b || {};
  return {
    services: map(b.services, m.services, t.services, (x, y) => {
      const was = (b.services || {})[x.uid] || {}, newer = (x.updated || 0) > (y.updated || 0), pick = newer ? x => x : (x, y) => y;
      return { uid: x.uid, name: value(was.name, x.name, y.name, pick), day: value(was.day, x.day, y.day, pick), ...(bg => bg ? { bg } : {})(value(was.bg, x.bg, y.bg, pick)), ...(x.tpl || y.tpl ? { tpl: true } : {}), items: list(was.items, x.items || [], y.items || [], newer), updated: Math.max(x.updated || 0, y.updated || 0) };
    }),
    plays: map(b.plays, m.plays, t.plays),
  };
}

// songs, media, presentations and shared settings as plain rows. base holds only a hash for each row. lost = versions that gave way to a newer one
const rowsBase = lib => ({ ...Object.fromEntries(['songs', 'media', 'pres'].map(n => [n, Object.fromEntries(lib[n].map(r => [r.id, hash(r)]))])), settings: Object.fromEntries(lib.settings.map(r => [r.k, r.v])) });
function core(base, m, t) {
  const lost = [], out = {};
  for (const n of ['songs', 'media', 'pres']) {
    const B = base[n] || {}, M = new Map(m[n].map(r => [r.id, r])), T = new Map(t[n].map(r => [r.id, r])), rows = [];
    for (const id of [...new Set([...M.keys(), ...T.keys()])].sort((a, b) => a - b)) {
      const x = M.get(id), y = T.get(id), hx = x && hash(x), hy = y && hash(y), was = B[id];
      if (x && y) { const mine = hx === hy || hy === was || (hx !== was && (x.updated || 0) > (y.updated || 0)); { const [a, o] = mine ? [x, y] : [y, x]; rows.push(n === 'songs' && !('langs' in a) && 'langs' in o ? { ...a, langs: o.langs } : a); }   // a laptop with an older LAMP knows nothing of the other languages
        if (hx !== hy && hx !== was && hy !== was && n !== 'media') lost.push({ table: n, row: mine ? y : x }); }
      else if (!was || (x ? hx : hy) !== was) rows.push(x || y);
    }
    out[n] = rows;
  }
  const get = (s, k) => { try { return JSON.parse(s[k]); } catch { return undefined; } }, asMap = l => Object.fromEntries(l.map(r => [r.k, r.v])), S = [base.settings || {}, asMap(m.settings), asMap(t.settings)], three = k => S.map(s => get(s, k));
  const res = {}, st = three('styles').map(x => x || {});
  for (const k of ['bg', 'bibleBg', 'service']) res[k] = value(...three(k));
  const newer = (k, f) => { const [b, x, y] = three(k); if (x !== undefined || y !== undefined) res[k] = x === undefined ? y : y === undefined ? x : f(b, x, y); };   // a laptop with a LAMP from before v2.10 does not send these
  newer('presBg', value); for (const k of ['ownBg', 'slideBg']) newer(k, (b, x, y) => map(b || {}, x || {}, y || {}));
  // folders: a name, and which things are in it. What either side put in or took out counts
  newer('folders', (b, x, y) => { b = b || {}; const out = map(b, x || {}, y || {}, () => null); for (const k in out) if (!out[k]) { const w = b[k] || {}, m = x[k], t = y[k]; out[k] = { kind: t.kind, name: value(w.name, m.name, t.name), items: map(w.items, m.items || {}, t.items || {}) }; } return out; });
  res.styles = { ...map(...st.map(({ songs, ...x }) => x)), songs: map(...st.map(x => x.songs || {})) };
  out.settings = Object.keys(res).sort().filter(k => S[1][k] !== undefined || S[2][k] !== undefined).map(k => ({ k, v: JSON.stringify(res[k] === undefined ? null : res[k]) }));
  return { lib: out, lost };
}

// Bibles: every version that either side has
function bible(m, t) {
  const has = new Set(t.bible_verses.map(v => v.ver)), books = new Map([...m.bible_books, ...t.bible_books].map(b => [b.id, b]));
  return { bible_books: [...books.values()].sort((a, b) => a.id - b.id), bible_verses: [...t.bible_verses, ...m.bible_verses.filter(v => !has.has(v.ver))] };
}
module.exports = { value, map, list, extra, core, bible, rowsBase, hash };
