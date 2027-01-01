// What the lights hear of the service: the part that is live, the tempo, the words for the screen in the picture, and the plan. In LAMP itself, not in the lights' own process.
const { C } = require('../../lib/pdf');
const kind = name => { const n = String(name || '').toLowerCase(); return /pre[- ]?chorus|^pre\b/.test(n) ? 'pre' : /chorus|refrain|hook/.test(n) ? 'chorus' : /bridge/.test(n) ? 'bridge' : /intro|empty/.test(n) ? 'intro' : /inst|inter|solo|turn/.test(n) ? 'inst' : /tag|end|outro|coda|vamp/.test(n) ? 'end' : /verse|stanza/.test(n) ? 'verse' : 'other'; };
module.exports = ({ db, live, tell }) => {
  let was = '', due = 0; const S = live.state, cache = new Map();
  const words = s => [s.text, ...(s.els || []).map(e => (e.paras || []).map(p => (p.runs || []).map(r => r.t || '').join('')).join('\n'))].filter(Boolean).join('\n');   // for a computer that may not see the slides themselves
  const names = (id, order) => { const s = db.get(id); if (!s) return []; const k = id + '|' + (order || []).join() + '|' + s.body.length + '|' + (s.updated || ''), old = cache.get(k); if (old) return old; let l = []; try { l = C.parts(order && order.length ? C.arrange(s.body, order) : s.body).map(p => p.name).filter(Boolean); } catch {} if (cache.size > 300) cache.clear(); cache.set(k, l); return l; };
  const plan = () => { const s = db.service(db.setGet('service.open', '')); return s ? s.items.filter(x => !['head', 'track'].includes(x.t || 'song')).slice(0, 80).map(x => { const t = x.t || 'song'; return { k: x.k || '', t: ['song', 'pres', 'bible', 'media', 'timer'].includes(t) ? t : 'pres', id: x.id, title: String(x.title || x.name || (t === 'timer' ? 'Countdown' : '')).slice(0, 80), secs: t === 'song' ? names(x.id, x.order) : [] }; }) : []; };
  function now() {
    const { song, pres, media, slide, blank } = S, m = S.metro; let o = { k: '', kind: '', sec: '', title: '', text: '', next: '' };
    if (song) { const l = C.live(song.body, S.lps), s = l[slide] || {}, sec = s.empty ? 'Intro' : s.name || ''; let i = slide; while (i > 0 && l[i - 1] && l[i - 1].name === s.name) i--; o = { k: ['song', song.id, S.part, sec, i].join(), kind: s.empty ? 'intro' : kind(sec), song: song.id, sec, part: S.part, title: song.title, text: s.empty || blank || S.clear ? '' : (s.lines || []).map(x => String(x.text ?? x).replace(/\[[^\]]*\]/g, '').trim()).join('\n'), next: live.nextName() }; }
    else if (pres) { const s = (pres.slides || [])[slide] || {}, t = pres.timer || s.timer; o = { k: ['pres', pres.id, S.part].join(), kind: t ? 'timer' : pres.bible ? 'bible' : 'slides', part: S.part, title: pres.title || '', text: blank || S.clear ? '' : t ? '' : words(s), sec: '', next: '' }; }
    else if (media) o = { k: ['media', media.id, S.part].join(), kind: 'media', part: S.part, title: media.name || '', sec: '', text: '', next: '' };
    const own = pres && (pres.slides || [])[slide], b = own && own.img && live.withPic(own).im || live.bg && live.bg(); return { ...o, screens: live.screens().map(s => ({ id: s.id, name: s.name })), bg: b && b.file ? { file: b.file, type: b.type } : null, text: String(o.text).slice(0, 400), bpm: song && m.bpm ? m.bpm : 0, beats: m.beats || 0, t0: m.t0 || 0, plan: plan(), lang: live.genCfg().lang || '' };
  }
  const send = () => { due = 0; let m; try { m = now(); } catch (e) { return console.error('Lights, live:', e.message); } const j = JSON.stringify(m); if (j !== was) { was = j; tell(m); } };
  return { hear: () => { if (!due) due = setTimeout(send, 15); }, now };
};
module.exports.kind = kind;
