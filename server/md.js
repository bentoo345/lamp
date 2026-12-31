// The music director (MD): one phone on stage, with its own PIN, that cues sections and songs and calls out chords (public/md.js). It has nothing of the phone remote: no library, no messages, no black screen.
const { C } = require('../lib/pdf');
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
const CHORD = /^[A-G][#b]?(m|dim)?(7|sus4|sus2|maj7)?(\/[A-G][#b]?)?$/;

module.exports = ({ db, live, tell: toWindow = () => {} }) => {
  const S = live.state, service = () => db.service(db.setGet('service.open', '')), shown = x => !['head', 'track'].includes(x.t || 'song');
  const QUICK = ['Lower', 'Higher', 'Speed up', 'Slow down'];   // always at hand on the MD's page
  const tell = t => live.setMsg({ text: t, to: ['phones', ...live.screens().filter(x => x.type === 'stage').map(x => x.id)], secs: 6 });   // everyone who plays
  // an item of the open service, sent live the way the main window does it
  const item = x => {
    const t = x.t || 'song', part = x.k;
    if (t === 'timer') return live.go({ timer: { k: x.k, title: x.title, mins: x.mins, until: x.until, bg: x.bg, auto: x.auto, font: x.font, size: x.size, color: x.color }, part, blank: false });
    live.go({ part, ...(t === 'song' ? { order: x.order || null, lang: x.lang || '' } : {}), [t === 'song' ? 'songId' : t === 'pres' ? 'presId' : 'mediaId']: x.id, slide: 0, blank: false });
  };
  const exists = x => (x.t || 'song') === 'song' ? !!db.get(x.id) : x.t === 'pres' ? !!db.presGet(x.id) : x.t === 'media' ? !!db.mediaGet(x.id) : true;
  const MD = {
    list: () => { const s = service(); return { name: s ? s.name : '', items: s ? live.setlist(s) : [] }; },
    tell, say: b => { const t = QUICK[+b.n]; if (t) tell(t); },
    // start, stop, or another tempo for this song until the next one; the song in the library keeps its own
    metro: b => live.go({ metro: { ...(typeof b.on === 'boolean' ? { on: b.on } : {}), ...(+b.bpm ? { bpm: +b.bpm, give: true } : {}) } }),
    pad: b => live.pad({ on: b.on, key: b.key, vol: b.n }),   // v3.6.3
    item: b => { const own = /^id(\d+)$/.exec(b.k || ''); if (own) return db.get(+own[1]) ? void live.go({ songId: +own[1], slide: 0, blank: false }) : { error: 'That song is no longer in the library.' };   // named aloud, not in the service
      const s = service(), x = s && s.items.find(x => x.k === b.k && shown(x)); if (!x || !exists(x)) return { error: 'That is no longer in the service.' }; item(x); },
    cue: b => { if (S.song) live.cue(String(b.tok || ''), !!b.now); },
    // a kind of section, from a pedal, a pad or the MD's own pedal: the one that is meant, without knowing the song. Verse is the next verse
    section: b => {
      if (!S.song) return; const kind = { verse: /^V\d*$/, pre: /^Pre-C/, chorus: /^C\d*$/, bridge: /^B\d*$/ }[b.kind], all = kind ? C.parts(S.song.src || S.song.body).filter(p => kind.test(C.short(p.name))) : []; if (!all.length) return;
      const sung = C.live(S.song.body, S.lps).slice(0, S.slide + 1).map(x => x.name).reverse().find(n => all.some(p => p.name === n)), i = all.findIndex(p => p.name === sung);
      live.cue((b.kind === 'verse' ? all[Math.min(i + 1, all.length - 1)] : all[Math.max(i, 0)]).tok, !!b.now);
    },
    follow: b => live.follow(!!b.on),
    // v3.5. key: { by } or { to: 'A' }, { home }, { go }, or nothing to take it back. Only while it is ticked in Settings, Connections
    key: b => {
      if (!db.setGet('remote', {}).keys) return { error: 'Key changes are switched off in LAMP, under Settings, Connections.' }; const k = S.song && PC[(/^[A-G][#b]?/.exec(live.keyOf(S.song)) || [])[0]], to = PC[b.to];
      if (b.to !== undefined) { if (to === undefined) return; if (k === undefined) return live.rise({ by: 1 }); const d = (to - k + 17) % 12 - 5; live.rise({}); return d ? live.rise({ by: d }) : undefined; }
      if (MD.settle && !b.by) MD.settle(); return live.rise({ by: Math.max(-6, Math.min(6, Math.round(+b.by) || 0)), home: !!b.home, go: !!b.go });
    },
    loop: b => live.loop(!!b.on), countin: () => live.countIn(),
    again: () => { if (!S.song) return; const at = C.sections(C.live(S.song.body, S.lps)).filter(x => x.i <= S.slide).pop(); if (at) live.go({ slide: at.i, step: 0, blank: false, again: true }); },
    // one slide or click on, or back; after the last one, the next item of the service
    step: b => {
      const d = b.d < 0 ? -1 : 1, p = S.pres, clicks = i => p && p.slides[i] ? C.steps(p.slides[i]) : 0, n = S.song ? C.live(S.song.body, S.lps).length : p ? p.slides.length : S.media ? 1 : 0;
      if (d > 0 ? S.step < clicks(S.slide) : S.step > 0) return live.go({ step: S.step + d, blank: false });
      const to = S.slide + d; if (n && to >= 0 && (to < n || S.loop && !S.cued)) return live.go({ slide: to, step: d < 0 ? clicks(to) : 0, blank: false });
      const s = d > 0 && service(), at = s ? s.items.findIndex(x => x.k === S.part) : -1; if (!s || (n && (at < 0 || S.svc !== s.uid))) return;
      const next = s.items.slice(at + 1).find(x => shown(x) && exists(x)); if (next) item(next);
    },
    // a chord of the section that is live (or of sec) becomes another one, in everybody's chart. at: only that one, counted from the start of the section
    // find: where that chord is in the section, each place once: { sec, from, l: [{ n, t: the words after it }] }
    find: b => {
      if (!S.song) return { error: 'No song is live.' }; const sl = C.live(S.song.body, S.lps), sec = b.sec ? String(b.sec) : (sl.slice(S.slide).find(x => !x.empty) || {}).name, all = C.chordsIn(sl).filter(x => x.sec === sec), root = c => C.tr(c, 0, false);
      const from = all.some(x => x.c === b.from) ? b.from : (all.find(x => root(x.c) === root(String(b.from))) || all.find(x => /^[A-G][#b]?m?(?!aj)/.exec(root(x.c))[0] === /^[A-G]?[#b]?m?(?!aj)/.exec(root(String(b.from)))[0]) || {}).c; if (!from) return { error: 'That chord is not in this section.' };
      return { sec, from, l: all.filter((x, i) => x.c === from && all.findIndex(y => y.n === x.n && y.c === x.c) === i).map(x => ({ n: x.n, t: x.t })) };
    },
    swap: b => {
      if (!S.song || !CHORD.test(b.to)) return; const f = MD.find(b); if (f.error) return f;
      live.swap({ sec: f.sec, from: f.from, to: b.to, ...(Number.isInteger(b.at) ? { at: b.at } : {}) });
    },
    original: () => live.chart(),
    // the Rehearsal card: what is kept with this service for the live song, and keeping it. The library is not changed
    plan: () => { const m = live.mine(); return !S.song ? { error: 'No song is live.' } : !m ? { error: 'This song is not in the open service. Add it there first.' } : { sv: m.s.name, order: m.x.order || null, bpm: +m.x.bpm || 0, band: m.x.band || '', notes: m.x.bandIn || {} }; },
    keep: b => {
      const m = live.mine(); if (!m) return MD.plan(); if (b.id !== undefined && b.id !== S.song.id) return { error: 'Another song is live now.' }; const { x } = m, have = C.parts(S.song.src || S.song.body).map(p => p.tok), p = {};
      if (Array.isArray(b.order)) { const l = b.order.map(String).filter(t => have.includes(t)).slice(0, 200); p.order = !l.length || l.join('\n') === have.join('\n') ? null : l; }
      if (Array.isArray(b.swaps)) { const l = S.swaps.filter(s => b.swaps.some(y => y && y.sec === s.sec && y.from === s.from && y.to === s.to && y.at === s.at)); p.swaps = l.length ? { key: S.song.key || '', l } : null; }   // only changes that are there now
      if ('bpm' in b) p.bpm = +b.bpm >= 30 && +b.bpm <= 300 ? Math.round(+b.bpm) : null;
      const line = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if ('band' in b) p.band = line(b.band) || null;
      if (b.notes && typeof b.notes === 'object') { const names = new Set(C.parts(S.song.src || S.song.body).map(q => q.name)), l = Object.entries(b.notes).filter(([k, v]) => names.has(k) && line(v)).map(([k, v]) => [k, line(v)]); p.bandIn = l.length ? Object.fromEntries(l) : null; }
      const put = i => { i = { ...i }; for (const k in p) if (p[k] === null) delete i[k]; else i[k] = p[k]; return i; }, was = JSON.stringify(x.order || null);
      db.saveService({ uid: m.s.uid, items: m.s.items.map(i => i.k === x.k ? put(i) : i) }); toWindow({ type: 'kept', uid: m.s.uid, k: x.k, set: p });
      if (p.swaps !== undefined) S.swaps = p.swaps ? p.swaps.l : [];
      if (p.order !== undefined && JSON.stringify(p.order) !== was) live.go({ order: p.order }); else live.bcast();
      return { kept: 1 };
    },
    // list: the chords called, in the key given; row: they are played round and round. Nothing = back to the chart
    chords: b => { const l = (Array.isArray(b.list) ? b.list : []).map(String).filter(c => CHORD.test(c)).slice(0, 8), key = /^[A-G][#b]?m?$/.test(b.key) ? b.key : ''; live.call(l.length && key ? { key, list: b.row ? l : l.slice(-1), row: !!b.row } : null); },
  };
  return MD;
};
