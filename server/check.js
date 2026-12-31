// The Sunday service check (v3.4): what would go wrong halfway through a service, found in the library and on the disk. The words and the buttons are in public/sunday.js.
// (service) -> [{ k: the item, what, id, title, … }]
const { C } = require('../lib/pdf');   // C = public/chords.js
const SMALL = 1 / 30, LONG = 12;   // letters under a thirtieth of the slide's height (18 points on a normal slide); more lines than this on one song slide

// the slides on which most of the letters are small. A small line at the foot, such as a licence, does not count
const small = slides => slides.flatMap((s, i) => {
  const H = +s.h || 540; let all = 0, tiny = 0; for (const e of s.els || []) for (const p of e.paras || []) for (const r of p.runs || []) { const n = String(r.t || '').trim().length; all += n; if (r.sz && r.sz / H < SMALL) tiny += n; }
  return all > 20 && tiny > all / 2 ? [i + 1] : [];
});
const WEIGHTS = /[\s-]+(thin|(?:extra|ultra|semi|demi)?[\s-]?(?:light|bold)|regular|medium|black|heavy)$/i;

module.exports = ({ db, files, fonts, live }) => sv => {
  const out = [], seen = new Set(), say = (x, what, more = {}) => { const key = what + (x.t || 'song') + x.id; if (what !== 'gone' && seen.has(key)) return; seen.add(key); out.push({ k: x.k, t: x.t || 'song', id: x.id, title: String(x.title || ''), what, ...more }); };   // the same song twice in a service is one thing to mend
  const lost = l => fonts.missing([...new Set(l.filter(Boolean).map(String))]).filter(f => { const base = f.replace(WEIGHTS, ''); return base === f || fonts.missing([base]).length; });   // "Poppins Bold" is there when Poppins is
  const onDisk = m => ['youtube', 'link'].includes(m.type) || !!files.fileOf(m.id), styles = db.setGet('styles', {});
  for (const x of sv.items) {
    const t = x.t || 'song';
    if (t === 'song') {
      const s = db.get(x.id); if (!s) { say(x, 'gone'); continue; } x.title = s.title;
      const g = C.plan({ ...s, langs: db.langs(s.id) }, Array.isArray(x.order) ? x.order : null, String(x.lang || '')), words = s.body.replace(/\{[^}]*\}|\[[^\]]*\]/g, '').trim(); if (!words) { say(x, 'empty'); continue; }
      if (!s.key && /\[[A-G][^\]]*\]/.test(s.body)) say(x, 'nokey');
      if (C.live(g.body, live.state.lps).some(l => (l.lines || []).length > LONG)) say(x, 'long');
      const own = (styles.songs || {})[s.id], f = lost([(own && own.on !== false ? { ...styles.song, ...own } : styles.song || {}).font]); if (f.length) say(x, 'font', { fonts: f });
    } else if (t === 'pres') {
      const p = db.presGet(x.id); if (!p) { say(x, 'gone'); continue; } x.title = p.title || x.title; if (!p.slides.length) { say(x, 'noslides'); continue; }
      const f = lost(p.bible ? [(styles.bible || {}).font] : p.slides.flatMap(s => (s.els || []).flatMap(e => (e.paras || []).flatMap(q => (q.runs || []).map(r => r.f))))), l = small(p.slides); if (f.length) say(x, 'font', { fonts: f }); if (l.length) say(x, 'small', { slides: l });
      const pics = new Set(p.slides.flatMap(s => [s.img, s.bgi, ...(s.els || []).map(e => e.img || e.fimg)]).filter(Boolean)), away = [...pics].filter(id => { const m = db.mediaGet(id); return !m || !onDisk(m); }); if (away.length) say(x, 'pictures', { n: away.length });
    } else if (t === 'media' || t === 'track') { const m = db.mediaGet(x.id); if (!m) say(x, 'gone'); else { x.title = m.name; if (!onDisk(m)) say(x, 'nofile'); else if (m.type === 'youtube' || m.type === 'link') say(x, 'online'); } }
    if (+x.bg) { const m = db.mediaGet(+x.bg); if (m && !onDisk(m)) say({ ...x, id: x.bg }, 'background'); }
  }
  if (+sv.bg) { const m = db.mediaGet(+sv.bg); if (m && !onDisk(m)) out.push({ k: '', t: 'service', id: +sv.bg, title: sv.name, what: 'background' }); }
  return out;
};
module.exports.small = small;
