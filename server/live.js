// What is live: one state object, the only function that changes it (go), and what every screen is told about it (view).
const Screens = require('../public/screens'), { C } = require('../lib/pdf');   // C = public/chords.js

const LEAD = 200;   // ms before beat one, so that every screen and phone hears of a new song in time to play its first click
const LANGS = ['', 'zh-Hans', 'zh-Hant', 'ms', 'id', 'ta', 'vi', 'km'];

// db: the library. fonts: the fonts added to LAMP. send(message): to every screen, phone and window
module.exports = ({ db, fonts, send }) => {
  const state = {
    svc: '', part: '',   // the service it was sent from, and the key of that item; empty when it came from the library
    song: null, pres: null, media: null, slide: 0, step: 0,
    blank: false, clear: false, fade: 0, lps: 2,
    vid: { play: true, loop: false, mute: false, rs: 0, pos: 0, since: Date.now() },
    metro: { bpm: 0, beats: 0, sig: '', src: '', t0: 0 },
    talk: { secs: 1800, end: 0, left: 0 }, msg: null,
    follow: false,   // the chords played on the MD's keyboard are called out, until the next song or section (midi.js)
    swaps: [],   // chords the MD has changed in the song's own chart: [{ sec, from, to, at }], see swap in chords.js. Never written into the library
    call: null, cued: null,   // from the music director (md.js): the chords called out, and the section that comes after this one
  };
  const bcast = () => send({ type: 'state', ...view() });
  const today = () => new Date().toLocaleDateString('en-CA');

  // ---- settings that the screens follow
  const screens = () => db.setGet('screens', []).map(Screens.clean);
  const mainCfg = () => Screens.clean(db.setGet('main', null) || { ...Screens.PRESETS.audience, id: 'main', name: 'Main screen' });
  const phoneCfg = () => Screens.phone(db.setGet('phone', null));
  // Settings > General: the language, the clock and the metronome's sound
  const genCfg = () => { const g = db.setGet('general', null) || {}; return { lang: LANGS.includes(g.lang) ? g.lang : '', clock: ['12', '24'].includes(g.clock) ? g.clock : '', click: Screens.clickCfg(g.click), calm: !!g.calm }; };   // calm: nothing flashes on the beat
  const styleNow = () => {
    const st = db.setGet('styles', {});
    if (state.song) { const own = (st.songs || {})[state.song.id]; return own && own.on !== false ? { ...st.song, ...own } : st.song || {}; }
    return state.pres && state.pres.bible ? st.bible || {} : null;
  };

  // ---- the metronome belongs to the live song: it needs both a tempo and a time signature. Start/Stop is remembered
  const songTempo = (s, restart) => {
    if (!s) return; const src = s.tempo + '|' + s.timesig; if (!restart && src === state.metro.src) return;
    const bpm = Screens.bpmOf(s.tempo, 0), beats = Screens.beatsOf(s.timesig, 0); state.metro = { bpm, beats, sig: beats ? String(s.timesig) : '', src, t0: Date.now() + LEAD };
  };
  const metroNow = () => { const m = state.metro, ready = !!(state.song && m.bpm && m.beats), armed = db.setGet('metroOn', true); return { ...m, ready, armed, on: ready && armed }; };
  const setMetro = on => { if (on && !db.setGet('metroOn', true)) state.metro.t0 = Date.now() + LEAD; db.setSet('metroOn', on); };   // starting begins on beat one
  const goMetro = c => {
    const now = Date.now(); let o = state.metro;
    if (c.give && state.song && !(o.bpm && o.beats)) o = state.metro = { ...o, bpm: Screens.bpmOf(c.bpm, 100), beats: o.beats || 4, sig: o.sig || '4/4', t0: now + LEAD };   // the MD gives a tempo to a song that has none
    if (o.bpm && /^([1-9]|1[0-6])\/(2|4|8|16)$/.test(c.sig) && c.sig !== o.sig) o = state.metro = { ...o, sig: c.sig, beats: Screens.beatsOf(c.sig, o.beats), t0: now + LEAD };   // a new bar starts
    if (c.on !== undefined) setMetro(!!c.on);
    const bpm = o.bpm && Screens.bpmOf(c.bpm, o.bpm);
    if (bpm !== o.bpm) state.metro = { ...o, bpm, t0: now - (now - o.t0) * o.bpm / bpm };   // carries on from the same point in the bar
  };

  // ---- pictures and backgrounds
  const mediaOf = id => id && id !== 'none' ? db.mediaGet(+id) || null : null;
  const sent = new Set();   // fonts of slides that phones and screens have been shown
  const withPic = s => { for (const e of s.els || []) for (const p of e.paras || []) for (const r of p.runs) if (r.f) sent.add(r.f); return { ...s, im: mediaOf(s.img) }; };
  const picsOf = s => [s.bgi, ...(s.els || []).map(e => e.img || e.fimg)].filter(Boolean);
  const presFiles = p => { const o = {}; for (const s of p.slides) for (const id of picsOf(s)) { const m = mediaOf(id); if (m) o[id] = m.file; } return o; };   // media id -> file, for designed slides
  // the background of what is live, by the rule in chords.js (bgOf). Something sent live from a service also looks at what is planned there
  const baseBg = () => {
    const p = state.pres, tab = !p || p.timer ? 'songs' : p.bible ? 'bible' : 'pres', s = tab !== 'pres' && state.part && db.service(state.svc);   // slides keep their own look in a service too
    return mediaOf(C.bgOf({ tab, song: state.song && state.song.id, ...(s ? { sv: s, i: s.items.findIndex(x => x.k === state.part) } : {}) }, { bg: db.setGet('bg', null), bibleBg: db.setGet('bibleBg', true), presBg: db.setGet('presBg', null), songBg: db.setGet('ownBg', {}) }, mediaOf).bg);
  };
  const effBg = () => {
    if (state.song) { const m = C.slideBg(songSlides(), state.slide, db.setGet('slideBg', {})[state.song.id], mediaOf); return m ? mediaOf(m.bg) : baseBg(); }   // put on this slide, or on one before it
    if (!state.pres) return null;
    const sl = state.pres.slides[state.slide]; if (!sl || sl.img) return null;
    const own = [sl.bg, state.pres.bg].find(v => v != null && v !== ''); return own != null ? mediaOf(own) : sl.els && !sl.clear ? null : baseBg();   // a designed slide has a background of its own
  };
  let bgFile = '', bgAt = 0;   // since when this background has been playing: every screen, and the preview, picks a looping video up at the same moment
  const bgNow = () => { const bg = effBg(), f = bg ? bg.file : ''; if (f !== bgFile) { bgFile = f; bgAt = Date.now(); } return { bg, bgAt, base: baseBg() }; };

  // ---- what the screens are told, and what they may fetch
  // the live song in the languages that added screens ask for: { zh: its words }. A song without that language is shown as on the main screen
  const otherWords = () => {
    const o = {}, s = state.song, want = s ? [...new Set(screens().map(x => x.lang).filter(Boolean))] : []; if (!want.length) return o; const L = db.langs(s.id);
    for (const l of want) if (l === 'orig' || l === L.on || (L.t || {})[l]) { const x = inOrder(s.id, s.order, l); if (x) o[l] = x.body; } return o;
  };
  const view = () => ({ ...state, ...(state.song ? { song: { ...state.song, alt: otherWords() } } : {}), metro: metroNow(), now: Date.now(), screens: screens(), phone: phoneCfg(), gen: genCfg(), md: !!db.setGet('remote', {}).md, voice: voiceOn(), mic: micAt(), keys, ...kept(), main: mainCfg(), fontsV: fonts.v, ...bgNow(), style: styleNow(), pres: state.pres && { ...state.pres, files: presFiles(state.pres), slides: state.pres.slides.map(withPic) } });
  // files on screen now: the slide (and the next one, for "Next slide"), and the background or media item
  const liveFiles = () => {
    const v = view(), slides = new Set(), other = new Set();
    for (const x of [v.bg, v.media]) if (x && x.file) other.add(x.file);
    if (v.pres) for (const s of [v.pres.slides[v.slide], v.pres.slides[v.slide + 1]]) if (s) { if (s.im) slides.add(s.im.file); for (const id of picsOf(s)) if (v.pres.files[id]) slides.add(v.pres.files[id]); }
    return { slides, other };
  };
  // the only fonts other devices may fetch: those on the live presentation and on added screens
  const liveFonts = () => new Set([...(state.pres ? state.pres.slides.flatMap(s => (s.els || []).flatMap(e => (e.paras || []).flatMap(p => p.runs.map(r => r.f)))) : []), ...screens().flatMap(s => [s.font, s.pres && s.pres.font]), ...sent].filter(Boolean));
  // a short account, for assistants
  const liveNow = () => {
    const { song, pres, media, slide, step, blank, clear, fade, lps, vid } = state, m = metroNow();
    const item = song ? { type: 'song', id: song.id, title: song.title, ...(song.order ? { order: song.order } : {}) } : pres ? { type: pres.timer ? 'countdown' : 'presentation', id: pres.id, title: pres.title } : media ? { type: 'media', id: media.id, title: media.name } : null;
    return { item, slide, step, blank, clear, fade, lps, vid: { play: vid.play, loop: vid.loop, mute: vid.mute }, metro: { on: m.on, bpm: m.bpm, sig: m.sig } };
  };

  // ---- the order of a song. The live song's words are laid out in the order it is sung, so every screen and phone follows that order without knowing about it.
  // order = section names (chords.js, parts); src = the song as written
  const songSlides = () => state.song ? C.live(state.song.body, state.lps) : [];
  const inOrder = (id, order, lang) => { const s = db.get(id); return s ? C.plan({ ...s, langs: db.langs(id) }, Array.isArray(order) ? order.slice(0, 200).map(String) : null, String(lang || '')) : null; };   // lang: which languages, see chords.js inLang
  // the service as a list for reading: on the run sheet (notes too) and on musicians' phones
  const setlist = (s, notes) => s.items.map(x => {
    const t = x.t || 'song', g = t === 'song' ? db.get(x.id) : null, ps = g && Array.isArray(x.order) && x.order.length ? C.parts(g.body) : [];
    const order = ps.length ? x.order.map(k => (ps.find(p => p.tok === k) || {}).code).filter(Boolean) : g ? C.parts(g.body).map(p => p.code) : [];
    return { k: x.k, t, title: g ? g.title : x.title || (t === 'timer' ? 'Countdown' : ''), ...(g ? { id: g.id, key: g.key, tempo: x.bpm || g.tempo, order: order.reduce((a, c) => { const l = a[a.length - 1]; if (l && l.c === c) l.n++; else a.push({ c, n: 1 }); return a; }, []).map(o => o.c + (o.n > 1 ? '×' + o.n : '')).join(' ') } : {}), ...(t === 'timer' ? { mins: x.mins, until: x.until } : {}), ...(notes && (x.note || x.band || x.bandIn) ? { note: [x.band, ...Object.entries(x.bandIn || {}).map(([k, v]) => C.short(k) + ': ' + v), x.note].filter(Boolean).join(' · ') } : {}) };
  });
  // what phones may read of the open service: its list, and one of its songs. Nothing else in the library
  const phoneList = k => {
    const s = phoneCfg().setlist && db.service(db.setGet('service.open', '')); if (!s) return { items: [] };
    if (!k) return { name: s.name, day: s.day, uid: s.uid, items: setlist(s) };
    const x = s.items.find(x => x.k === k && (x.t || 'song') === 'song'), g = x && inOrder(x.id, x.order, x.lang); return g ? { song: { id: g.id, title: g.title, key: g.key, body: g.body }, swaps: keptSwaps(x, g.key), band: x.band || '', notes: x.bandIn || {} } : {};
  };
  // the order planned for a song in the service that is open
  const planned = id => { const s = db.service(db.setGet('service.open', '')), l = s ? s.items.filter(x => (x.t || 'song') === 'song' && x.id === id) : []; return { order: (l.find(x => x.order) || {}).order || null, lang: (l.find(x => x.lang) || {}).lang || '' }; };
  // what was kept at a rehearsal for a song of a service (md.js, keep): its item has swaps (with the key they were made in), bpm, band, a note for the musicians, and bandIn, notes for parts of the song: { 'Verse 1': 'Keys only' }. The song in the library stays as it is
  const itemOf = (id, part, uid) => { const s = db.service(uid || db.setGet('service.open', '')), l = s ? s.items.filter(x => (x.t || 'song') === 'song' && x.id === id) : [], x = l.find(x => x.k === part) || l[0]; return x ? { s, x } : null; };
  const mine = () => state.song ? itemOf(state.song.id, state.part, state.svc) : null;
  const keptSwaps = (x, key) => x && x.swaps && Array.isArray(x.swaps.l) ? C.moved(x.swaps.l, x.swaps.key, key) : [];
  const kept = () => { const m = mine(); return { band: m && m.x.band || '', notes: m && m.x.bandIn || {}, kept: !!m && JSON.stringify(state.swaps) === JSON.stringify(keptSwaps(m.x, state.song.key)) }; };
  const reorder = order => { const p = C.place(songSlides(), state.slide); state.song = inOrder(state.song.id, order, state.song.lang); state.slide = C.findPlace(songSlides(), p); };
  // on the spot: sing this section after the one that is live now (or go straight to it)
  const insert = (tok, jump) => {
    const src = state.song.src || state.song.body, have = C.parts(src).map(p => p.tok); if (!have.includes(tok)) return;
    const order = (state.song.order || have).filter(t => have.includes(t)); state.song = inOrder(state.song.id, order, state.song.lang);   // the same slides as before, now with every section marked
    const sung = () => C.sections(songSlides()).filter(s => !s.empty), at = sung().filter(s => s.i <= state.slide).length;
    order.splice(at, 0, tok); state.song = inOrder(state.song.id, order, state.song.lang);
    if (jump) { state.slide = sung()[at].i; state.step = 0; state.blank = state.clear = false; }
  };

  // the music director's cue: now, or after the section that is live. Another cue takes the place of one still waiting; the same one again takes it back
  const partAt = () => (C.sections(songSlides()).filter(s => s.i <= state.slide).pop() || { i: 0 }).i;
  const nth = () => C.sections(songSlides()).filter(s => !s.empty && s.i <= state.slide).length;
  const cue = (tok, now) => {
    const was = state.cued, p = C.parts(state.song.src || state.song.body).find(p => p.tok === tok); if (!p) return;
    if (was) { reorder(was.before); state.cued = null; if (!now && was.tok === tok) return bcast(); }
    const before = state.song.order || null; insert(tok, now); if (now) { state.call = null; state.follow = false; } else state.cued = { tok, name: p.name, before, at: nth() };
    count(); bcast();
  };
  const root = c => /^[A-G][#b]?/.exec(c)[0];   // C to C/E is the same chord, changed
  const call = c => { state.call = c ? { ...c, was: c.row || !state.call || state.call.row || state.call.key !== c.key ? '' : root(state.call.list[0]) === root(c.list[0]) ? state.call.was : state.call.list[0] } : null; if (!c) state.follow = false; bcast(); };
  const follow = on => { state.follow = !!on; if (!on) state.call = null; bcast(); };
  // a chord changed in the chart of one section, for as long as this song is live. at: only that one place; otherwise everywhere in the section
  const swap = x => { state.swaps = state.swaps.filter(y => !(y.sec === x.sec && y.from === x.from && (y.at === x.at || x.at === undefined))); if (x.to !== x.from || (x.at !== undefined && state.swaps.some(y => y.sec === x.sec && y.from === x.from))) state.swaps.push(x); state.call = null; state.follow = false; bcast(); };
  const chart = () => { state.swaps = []; call(null); };   // every chord as written
  // how things are now -> a function that puts them back, as long as the same item is live
  const snap = () => { const k = { ...state }, id = k.song && k.song.id, m = db.setGet('metroOn', true); return () => {
    if (id !== (state.song && state.song.id) || k.part !== state.part || (state.pres && state.pres.id) !== (k.pres && k.pres.id)) return bcast();
    if (id) state.song = inOrder(id, k.song.order, k.song.lang); for (const x of ['slide', 'step', 'blank', 'clear', 'cued', 'call', 'follow', 'swaps']) state[x] = k[x]; setMetro(m); if (state.msg !== k.msg) setMsg({}); else bcast(); }; };
  // the same for a change of song: call it before; the function it gives goes back to what was live, unless somebody has moved on to yet another item
  const before = () => { const k = { ...state }, m = db.setGet('metroOn', true); let id = 0; return { now: () => { id = state.song && state.song.id; }, back: () => {
    if (!id || !state.song || state.song.id !== id) return false; const { msg, lps, ...rest } = k; const rs = state.vid.rs + 1; Object.assign(state, rest); state.vid = { ...k.vid, rs }; if (k.song) state.song = inOrder(k.song.id, k.song.order, k.song.lang) || k.song; setMetro(m); bcast(); return true; } }; };
  let voiceOn = () => false; const setVoice = f => { voiceOn = f; }; let micAt = () => 0; const setMic = f => { micAt = f; };   // the port of the secure address, server/secure.js
  let keys = 0; const setKeys = n => { if (n !== keys) { keys = n; bcast(); } };   // MIDI devices connected: the MD's phone then offers to follow the keyboard

  // ---- a countdown is a slide like any other, whose time is filled in by each screen (chords.js, class cd)
  const countdown = t => {
    const now = new Date(), at = /^(\d\d?):(\d\d)$/.exec(t.until || ''); let end = t.end > 0 ? +t.end : 0;
    if (!end && at) { const d = new Date(now); d.setHours(+at[1], +at[2], 0, 0); if (d - now < -3600000) d.setDate(d.getDate() + 1); end = +d; }   // a time that has long gone means tomorrow's
    if (!end) end = +now + Math.max(5, Math.min(86400, Math.round((+t.mins || 5) * 60))) * 1000;
    const title = String(t.title || '').slice(0, 120), k = String(t.k || 'now').slice(0, 40);
    const look = { font: String(t.font || '').slice(0, 80), size: Math.min(140, Math.max(50, +t.size || 100)), color: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#ffffff' };
    return { id: 't' + k, title: title || 'Countdown', timer: { k, end, auto: !!t.auto, ...look }, bg: t.bg || null, tr: '', slides: [C.cdSlide(title, end, '', look)] };
  };
  // the speaker's timer: runs by itself, whatever is live
  const goTalk = t => {
    const o = state.talk, now = Date.now();
    if (+t.mins > 0) { const secs = Math.round(Math.min(300, +t.mins) * 60); state.talk = { secs, end: o.end ? o.end + (secs - o.secs) * 1000 : 0, left: 0 }; }
    if (t.on === true && !o.end) state.talk = { ...state.talk, end: now + (state.talk.left || state.talk.secs * 1000), left: 0 };
    else if (t.on === false && o.end) state.talk = { ...state.talk, end: 0, left: o.end - now || 1 };
    if (t.reset) state.talk = { ...state.talk, end: 0, left: 0 };
  };

  // ---- a song counts as used once it has been live for a minute
  let playT = 0, playing = 0;
  const count = () => {
    const id = state.song ? state.song.id : 0; if (id === playing) return; playing = id; clearTimeout(playT); if (!id) return;
    playT = setTimeout(() => { if (state.song && state.song.id === id) db.play(id, today()); }, +process.env.LAMP_PLAY_MS || 60000); playT.unref();
  };

  // ---- everything that changes what is live: the main window (WebSocket), phones with the PIN, and assistants (POST /api/go)
  const go = m => {
    if (m.slide !== undefined && state.song && m.songId === undefined) count();
    const was = state.call && !state.follow && m.slide !== undefined && m.songId === undefined ? partAt() : -1;
    if ((m.songId && !db.get(m.songId)) || (m.presId && !db.presGet(m.presId)) || (m.mediaId && !db.mediaGet(m.mediaId))) return bcast();   // it has been deleted: what is live stays
    const now = Date.now(), pos = state.vid.pos + (state.vid.play && (state.pres || !state.blank) ? (now - state.vid.since) / 1000 : 0), slide = state.slide; let reset = false;   // pos: where the video is now
    const show = o => {   // something new goes live, from its beginning
      state.song = state.pres = state.media = null; Object.assign(state, o, { slide: 0, step: 0, blank: false, clear: false, call: null, follow: false, cued: null, swaps: [], vid: { ...state.vid, play: true, rs: state.vid.rs + 1 } }); reset = true;
      state.part = String(m.part || ''); state.svc = state.part ? db.setGet('service.open', '') : '';   // looking at another service later does not change what is on screen
    };
    if (m.songId !== undefined) { const was = state.song && state.song.id; const p = planned(+m.songId); show({ song: m.songId ? inOrder(+m.songId, m.order === undefined ? p.order : m.order, m.lang === undefined ? p.lang : m.lang) : null }); 
      const it = state.song && itemOf(state.song.id, state.part), bpm = it && +it.x.bpm; if (it) state.swaps = keptSwaps(it.x, state.song.key);
      if (state.song && state.song.id !== was) { songTempo(state.song, true); if (bpm) { goMetro({ bpm, give: true }); state.metro.t0 = Date.now() + LEAD; } } }
    if (m.presId !== undefined) show({ pres: m.presId ? db.presGet(m.presId) : null });
    if (m.timer && typeof m.timer === 'object') {
      const on = state.pres && state.pres.timer, add = m.timer.add;
      if (!add) show({ pres: countdown(m.timer) }); else if (on) state.pres = countdown({ ...on, title: state.pres.slides[0].text, bg: state.pres.bg, end: Math.max(Date.now(), on.end) + (+add || 0) * 1000 });
    }
    if (m.mediaId !== undefined) show({ media: m.mediaId ? db.mediaGet(m.mediaId) || null : null });
    if (m.talk && typeof m.talk === 'object') goTalk(m.talk);
    if (m.vid && typeof m.vid === 'object') {
      const v = m.vid, o = state.vid, is = k => v[k] === undefined ? o[k] : !!v[k];
      state.vid = { play: is('play'), loop: is('loop'), mute: is('mute'), rs: v.restart ? o.rs + 1 : o.rs }; if (v.restart) { state.vid.play = true; reset = true; }
    }
    if (state.song && m.songId === undefined) { if (m.lang !== undefined) state.song = inOrder(state.song.id, state.song.order, m.lang); if (m.order !== undefined) reorder(m.order); else if (m.insert !== undefined) insert(String(m.insert), m.jump); }
    if (m.slide !== undefined) { state.slide = m.slide; state.step = 0; state.clear = false; }   // a new slide ends Clear
    if (m.step !== undefined) state.step = Math.max(0, Math.round(+m.step) || 0);   // clicks made on an animated slide
    if (m.blank !== undefined) state.blank = m.blank;
    if (m.clear !== undefined) state.clear = !!m.clear;   // Clear: no words or slide on the audience screens, background carries on
    if (state.pres && state.slide !== slide) reset = true;   // a slide that is a video starts from its beginning
    state.vid.pos = reset ? 0 : pos; state.vid.since = now;
    if (m.fade !== undefined) state.fade = Math.max(0, Math.min(10, +m.fade || 0));
    if (m.metro && typeof m.metro === 'object') goMetro(m.metro);
    if (m.lps !== undefined) state.lps = Math.max(0, Math.min(8, Math.round(+m.lps) || 0));
    if (m.slide !== undefined) { const n = state.song ? songSlides().length : state.pres ? state.pres.slides.length : 1; state.slide = Math.max(0, Math.min(n - 1, Math.round(+state.slide) || 0)); }   // only slides that exist
    if (was >= 0 && state.call && partAt() !== was) state.call = null;   // large chords are for the moment they were called in: the next section has its own chart
    if (state.cued && (m.order !== undefined || m.insert !== undefined || m.lang !== undefined || nth() !== state.cued.at)) state.cued = null;   // it has begun, or the order was changed at the computer
    count(); bcast();
  };
  // the projector reports where its video is, so phones and screens can stay with it
  const videoAt = t => { if (typeof t === 'number' && t >= 0 && (state.media || state.pres)) { state.vid.pos = t; state.vid.since = Date.now(); bcast(); } };

  // ---- the library changed under what is live
  // edited song: the same slide stays, also when its empty first slide comes or goes
  const songEdited = ids => {
    if (!state.song || !ids.includes(state.song.id)) return; const led = () => +!!(songSlides()[0] || {}).empty, was = led();
    state.song = inOrder(state.song.id, state.song.order, state.song.lang); if (state.slide) state.slide += led() - was; state.slide = Math.max(0, Math.min(state.slide, songSlides().length - 1)); songTempo(state.song); bcast();
  };
  // from: for each slide, its place before the edit, where that is known. The slide on the screens stays there when others are added, moved or taken out
  const presEdited = (id, from) => {
    if (!state.pres || state.pres.id !== id) return; const key = s => s && JSON.stringify({ ...s, pn: 0 }), was = state.pres.slides[state.slide], old = key(was); state.pres = db.presGet(id);
    const now = state.pres.slides, to = [key(now[state.slide]) === old ? state.slide : -1, now.findIndex(s => key(s) === old), (from || []).indexOf(state.slide)].find(i => i >= 0);
    state.slide = to !== undefined ? to : Math.max(0, Math.min(state.slide, now.length - 1)); if (C.steps(now[state.slide]) !== C.steps(was)) state.step = 0; bcast();
  };
  // deleted: it leaves the screens. kind: song, pres or media
  const removed = (kind, ids) => { if (state[kind] && ids.includes(state[kind].id)) { state[kind] = null; bcast(); } };

  // ---- a message on the chosen screens, from the desktop or a phone
  let msgTimer; const phrases = () => db.setGet('phrases', ['Repeat chorus', 'Last time', 'Go to bridge', 'Wrap up']);   // ready-made ones, edited on the desktop and offered on the phone remote too
  const setMsg = b => {
    const text = String(b.text || '').slice(0, 200), secs = Math.max(0, Math.min(600, +b.secs || 0));
    clearTimeout(msgTimer); state.msg = text ? { text, color: ['red', 'blue'].includes(b.color) ? b.color : 'yellow', to: (Array.isArray(b.to) ? b.to : []).map(String) } : null;
    if (text && secs) msgTimer = setTimeout(() => { state.msg = null; bcast(); }, secs * 1000);   // auto clear
    bcast();
  };

  return { mine, keptSwaps, state, go, cue, call, swap, chart, snap, before, setVoice, setMic, follow, setKeys, view, bcast, videoAt, setMetro, setMsg, phrases, songEdited, presEdited, removed, liveNow, setlist, phoneList, liveFiles, liveFonts, withPic, presFiles, screens, phoneCfg, genCfg, busy: () => !!(state.song || state.pres || state.media) };
};
