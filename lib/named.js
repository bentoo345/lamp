// Songs of the library that a team message names: "Amazing Grace", or "let's do Amazing Grace next" (public/team.js). Capitals, accents and punctuation do not matter; a title may leave out what stands in brackets.
const flat = t => ` ${String(t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’`.,]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const WIDE = /[\p{Script=Han}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Hiragana}\p{Script=Katakana}]/u;   // written without spaces
// inside a sentence, a short title of one word ("Holy") would be found everywhere, so it counts only when it is the whole message
const inside = (said, t) => WIDE.test(t) ? t.trim().length > 2 && said.includes(t.trim()) : said.includes(t) && (t.trim().includes(' ') || t.length > 8);

// -> for each text at most three songs: { id, title, author }
module.exports = (db, texts) => {
  const all = db.songIndex().map(s => ({ id: s.id, title: s.title, names: [...new Set([flat(s.title), flat(String(s.title).replace(/\(.*?\)|\[.*?\]/g, ' '))])].filter(n => n.trim()) }));
  return texts.map(text => {
    const said = flat(text); if (!said.trim()) return [];
    let l = all.filter(s => s.names.includes(said)).map(s => ({ s, n: said }));
    if (!l.length) { l = all.flatMap(s => { const n = s.names.filter(n => inside(said, n)).sort((a, b) => b.length - a.length)[0]; return n ? [{ s, n }] : []; }); l = l.filter(a => !l.some(b => b.n.length > a.n.length && b.n.includes(a.n.trim()))); }   // the longest title wins
    return l.slice(0, 3).map(({ s }) => ({ id: s.id, title: s.title, author: (db.get(s.id) || {}).author || '' }));
  });
};
