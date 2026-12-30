// Song search that copes with typing mistakes. Exact wording ranks first: if a song contains the words as typed (in a row), only
// those songs are returned, so scattered common words ("your", "is", "the") no longer drag in unrelated songs.
const norm = s => String(s || '').replace(/\[[^\]]*\]/g, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// true if a and b differ by at most max typos (wrong, missing, extra or swapped letters)
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let p2, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    if (Math.min(...c) > max) return false;
    p2 = p; p = c;
  }
  return p[b.length] <= max;
}

const makeIndex = rows => {
  const songs = rows.map(r => { const title = ' ' + norm(r.title), all = title + ' ' + norm(r.author) + ' ' + norm(r.tags) + ' ' + norm(r.body); return { id: r.id, title, all }; });
  return { songs, vocab: [...new Set(songs.flatMap(s => s.all.split(' ')))].filter(Boolean) };
};

// ids of matching songs, best first
function find({ songs, vocab }, q) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  // each typed word -> the spellings it may stand for
  const alts = words.map((w, i) => {
    const last = i === words.length - 1;
    if (vocab.some(v => last ? v.startsWith(w) : v === w)) return [w];
    const max = w.length >= 8 ? 2 : w.length >= 3 ? 1 : 0;
    const close = max ? vocab.filter(v => near(w, v, max) || (last && v.length > w.length && near(w, v.slice(0, w.length), max))) : [];
    return close.length ? close : [w];
  });
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), alt = a => '(?:' + a.map(esc).join('|') + ')';
  const phrase = new RegExp(' ' + alts.map(alt).join(' ')), each = alts.map(a => new RegExp(' ' + alt(a)));
  const exact = [], loose = [];
  for (const s of songs) {
    if (phrase.test(s.title)) exact.push([s, 2]);
    else if (phrase.test(s.all)) exact.push([s, 1]);
    else if (each.every(r => r.test(s.all))) loose.push([s, each.filter(r => r.test(s.title)).length / each.length]);
  }
  return (exact.length ? exact : loose).sort((a, b) => b[1] - a[1] || a[0].title.localeCompare(b[0].title)).map(x => x[0].id);
}
module.exports = { norm, near, makeIndex, find };
