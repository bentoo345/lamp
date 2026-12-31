// Added screens: presets, safe defaults and metronome timing. Shared by the server, screen.html and the operator.
(function () {
  const BASE = { name: 'Screen', type: 'blank', font: '', size: 100, color: '#ffffff', chordColor: '#e0a63a', bg: '#000000', align: 'center', pos: 'middle',
    bold: true, caps: false, shadow: true, band: false, chords: false, numbers: false, section: false, media: true, videos: true, forceFont: false, forceSize: false, black: true, fade: true, flash: false, slides: 'box', lang: '', subs: false };   // subs: live subtitles while somebody speaks (server/subs.js)
    // lang: '' = the languages of the main screen, 'orig' = the original, or a language such as 'zh' where the song has it
  // every item on a screen is a box in % of the screen: [on, x, y, width, height]
  const boxes = o => Object.fromEntries(['words', 'next', 'title', 'key', 'clock', 'metro', 'timer'].map((k, i) => { const [on, x, y, w, h] = o[i] || [0, 3, 90, 25, 7]; return [k, { on: !!on, x, y, w, h }]; }));
  const full = [1, 4, 4, 92, 92], NX = [0, 4, 72, 92, 22], TI = [0, 3, 3, 54, 7], KY = [0, 58, 3, 17, 7], CL = [0, 77, 3, 20, 7], ME = [0, 30, 90, 40, 7], on = b => [1, ...b.slice(1)];
  const PRESETS = {
    stage: { name: 'Confidence', type: 'stage', bold: false, shadow: false, align: 'left', pos: 'top', size: 90, chords: true, section: true, media: false, black: false, fade: false,
      boxes: boxes([[1, 3, 12, 94, 55], [1, 3, 69, 94, 19], on(TI), on(KY), on(CL), on(ME), [1, 3, 90, 25, 7]]) },   // the timer shows only while it runs
    audience: { name: 'Audience', type: 'audience', slides: 'fill', boxes: boxes([full, NX, TI, KY, CL, ME]) },
    lower: { name: 'Lower third', type: 'lower', bg: '#00b140', pos: 'bottom', size: 60, band: true, media: false, slides: 'text', boxes: boxes([[1, 5, 68, 90, 28], NX, TI, KY, CL, ME]) },
    upper: { name: 'Upper third', type: 'upper', bg: '#00b140', pos: 'top', size: 60, band: true, media: false, slides: 'text', boxes: boxes([[1, 5, 4, 90, 28], NX, TI, KY, CL, ME]) },
    blank: { name: 'Blank', type: 'blank', media: false, fade: false, boxes: boxes([[0, 4, 4, 92, 70], NX, TI, KY, CL, ME]) }
  };
  const PICK = { align: ['center', 'left', 'right'], pos: ['middle', 'top', 'bottom'], slides: ['box', 'fill', 'text'], type: Object.keys(PRESETS) };
  const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, +v)) : d;
  // screens saved by v0.10.0 had tick boxes instead of boxes
  function upgrade(s) {
    const type = s.chords ? 'stage' : s.pos === 'bottom' ? 'lower' : 'audience', b = JSON.parse(JSON.stringify(PRESETS[type].boxes));
    if ('next' in s || 'clock' in s) { for (const k of ['next', 'title', 'clock']) b[k].on = !!s[k]; b.key.on = b.title.on; b.metro.on = s.metro === 'dots' || s.metro === 'both'; if (s.metroPos === 'top') b.metro.y = 3; }
    return { slides: PRESETS[type].slides || 'box', fade: !s.chords, flash: s.metro === 'flash' || s.metro === 'both', ...s, type, boxes: b };
  }
  // screens saved before v0.10.3 had the key inside the title box: split that box in two
  function withKey(b) {
    if (!b || b.key || !b.title) return b;
    const t = b.title, tw = +t.w || 72, w = Math.max(8, Math.round(tw * .72));
    return { ...b, title: { ...t, w }, key: { on: t.on, x: (+t.x || 0) + w, y: t.y, w: Math.max(8, tw - w), h: t.h } };
  }
  const hex = v => /^#[0-9a-f]{6}$/i.test(v);
  // text labels and rectangular borders added by the user
  const extras = a => (Array.isArray(a) ? a : []).slice(0, 12).map(e => {
    const w = num(e.w, 4, 100, 30), h = num(e.h, 3, 100, 8);
    return { t: e.t === 'rect' ? 'rect' : 'text', text: String(e.text === undefined ? 'Label' : e.text).slice(0, 80), color: hex(e.color) ? e.color : '#ffffff', line: num(e.line, 1, 20, 3), x: num(e.x, 0, 100 - w, 0), y: num(e.y, 0, 100 - h, 0), w, h };
  });
  // what the musicians' phones show
  const PHONE = ['title', 'key', 'clock', 'next', 'section', 'chords', 'transpose', 'numbers', 'view', 'zoom', 'metro', 'setlist'];
  // chords called out by the music director, as one line. n: moved by so many semitones; nash: as numbers. The chord before stays small beside a single one
  const callHtml = (c, n, nash) => { const f = x => Chords.fmt(nash ? Chords.nash(x, c.key) : Chords.lent(x, n, Chords.useFlat(c.key, n))); return (c.was ? `<small>${f(c.was)}</small>` : '') + c.list.map(x => `<b>${f(x)}</b>`).join(''); };
  const phone = s => ({ ...Object.fromEntries(PHONE.map(k => [k, s && s[k] !== undefined ? !!s[k] : true])), metroFlash: !!(s && s.metroFlash) });   // metroFlash (edge flashes on the beat) is off until chosen
  // the click-sound button: a speaker, with a red cross over it while the sound is off
  const speaker = on => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>${on ? '' : '<path d="M5 5l14 14M19 5 5 19" stroke="#e5484d" stroke-width="3"/>'}</svg>`;
  // The clicks. Beats are booked up to AHEAD seconds early on the sound hardware's own clock, so a busy or sleeping page cannot swallow one.
  // get() -> { ac, m, now, snd } while the sound is on, else nothing. Returns a function to call when something has changed.
  const AHEAD = 2.5; let booked = [];
  const hush = () => { for (const x of booked) if (x.at > x.ac.currentTime) x.out.disconnect(); booked = []; };   // forgets the clicks that are booked but not yet heard
  function clicks(get) {
    let busy = false, key = '', zero = 0, last = -1, heard = -1;   // zero: when beat 0 falls on the sound clock; last: the last beat booked
    const pump = () => {
      const o = get(), m = o && o.m; busy = !!(m && m.on);
      if (!m || !m.on) { if (key) hush(); key = ''; return; }
      const { ac } = o; if (ac.state !== 'running') { if (ac.state !== 'closed') ac.resume().catch(() => {}); if (key) hush(); key = ''; return; }
      const len = 60 / m.bpm, t = ac.currentTime, z = t - (o.now - m.t0) / 1000 - (ac.outputLatency || ac.baseLatency || 0), k = [m.t0, m.bpm, m.beats, JSON.stringify(o.snd || '')].join();
      if (k !== key || Math.abs(z - zero) > .04) {   // another song, tempo or sound; or the clock or the speaker's delay has moved: book again
        const same = k === key; heard = Math.max(-1, ...booked.filter(x => x.at <= t).map(x => x.at), heard > t ? -1 : heard); hush(); key = k; zero = z;
        last = Math.ceil((t - zero) / len - .15) - 1; if (last < -1) last = -1; if (same && zero + (last + 1) * len - heard < len / 2) last++;   // a beat only just missed still sounds, but never twice
      } else zero += (z - zero) * .05;   // small wobbles of the page's clock are smoothed out
      const c = clickCfg(o.snd);
      for (let n = last + 1; zero + n * len < t + AHEAD; n++) {
        last = n; const at = zero + n * len, i = n % m.beats, mid = i && m.beats > 3 && m.beats % 3 === 0 && i % 3 === 0;   // 6/8, 9/8 and 12/8 also lean on beats 4, 7 and 10
        if (at < t - .1) continue;
        const a = Math.max(at, t + .002); booked.push({ at: a, ac, out: tone(ac, a, i ? c.s2 : c.s1, i ? c.p2 * (mid ? 1.25 : 1) : c.p1, i ? c.v2 : c.v1) });
      }
      booked = booked.filter(x => x.at > t - 2);
    };
    (function run() { pump(); setTimeout(run, busy ? 100 : 500); })(); return pump;   // silent: it only looks twice a second
  }
  // the sound of a click: what it is, its pitch in Hz and its loudness, for the first beat (1) and for the others (2)
  const SOUNDS = ['beep', 'wood', 'tick', 'bell', 'cowbell', 'drum'], CLICK = { s1: 'beep', p1: 1500, v1: 100, s2: 'beep', p2: 1000, v2: 100 };
  const clickCfg = c => { c = c && typeof c === 'object' ? c : {}; const o = {}; for (const [k, d] of Object.entries(CLICK)) o[k] = k[0] === 's' ? (SOUNDS.includes(c[k]) ? c[k] : d) : k[0] === 'p' ? Math.round(num(c[k], 100, 3000, d)) : Math.round(num(c[k], 0, 100, d)); return o; };
  function tone(ac, at, kind, hz, vol) {
    const out = ac.createGain(); out.gain.value = vol / 100; out.connect(ac.destination);
    const part = (type, f, peak, len, to) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
      g.gain.setValueAtTime(peak, at); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + .01); };
    if (kind === 'wood') { part('sine', hz * 1.2, .7, .045, hz * .8); part('triangle', hz * 2.4, .2, .018); }
    else if (kind === 'bell') { part('sine', hz, .4, .35); part('sine', hz * 2.76, .16, .18); part('sine', hz * 5.4, .06, .08); }
    else if (kind === 'cowbell') { part('square', hz * .54, .16, .16); part('square', hz * .8, .16, .16); }
    else if (kind === 'drum') { part('sine', hz * .22, .95, .16, Math.max(30, hz * .05)); part('triangle', hz * .9, .2, .02); }
    else if (kind === 'tick') { const n = ac.createBufferSource(), buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * .02), ac.sampleRate), d = buf.getChannelData(0), f = ac.createBiquadFilter(), g = ac.createGain(); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = buf; f.type = 'bandpass'; f.frequency.value = hz * 1.6; f.Q.value = 1.5; g.gain.setValueAtTime(1, at); g.gain.exponentialRampToValueAtTime(.001, at + .02); n.connect(f).connect(g).connect(out); n.start(at); }
    else part('sine', hz, .5, .05);
    return out;
  }
  // whatever arrives, the result has every setting with a safe value
  function clean(s) {
    s = s || {}; if (!s.boxes) s = upgrade(s);
    const o = { id: String(s.id || '').replace(/[^\w-]/g, '').slice(0, 24) };
    for (const [k, d] of Object.entries(BASE)) {
      const v = s[k];
      o[k] = typeof d === 'boolean' ? (v === undefined ? d : !!v) : PICK[k] ? (PICK[k].includes(v) ? v : d) : /^#/.test(d) ? (/^#[0-9a-f]{6}$/i.test(v) ? v : d) : typeof d === 'number' ? num(v, 30, 200, d) : String(v === undefined ? d : v).slice(0, 60);
    if (!/^[\w-]{0,12}$/.test(o.lang)) o.lang = '';
    }
    if (s.subs === undefined) o.subs = o.type === 'lower' || o.type === 'upper';   // shown only once Subtitles is ticked beside Listen
    if (s.videos === undefined) o.videos = o.type === 'stage' || o.type === 'audience';   // lower thirds, upper thirds and blank screens stay clear of videos
    o.name = o.name.trim() || BASE.name;
    o.boxes = {};
    for (const [k, d] of Object.entries(PRESETS[o.type].boxes)) {
      const b = (withKey(s.boxes) || {})[k] || d, w = num(b.w, 8, 100, d.w), h = num(b.h, 4, 100, d.h);
      o.boxes[k] = { on: !!b.on, x: num(b.x, 0, 100 - w, Math.min(d.x, 100 - w)), y: num(b.y, 0, 100 - h, Math.min(d.y, 100 - h)), w, h };
    }
    o.extras = extras(s.extras);
    // a second layout for slides and media: every setting except the screen's name and kind
    o.pres = null;
    if (s.pres) { const { id, name, type, pres, ...rest } = clean({ ...s.pres, type: o.type, pres: null }); o.pres = { ...rest, subs: o.subs }; }
    return o;
  }
  const bpmOf = (v, d) => { const n = parseFloat(v); return n > 0 ? Math.round(Math.min(300, Math.max(30, n))) : d; };
  const beatsOf = (sig, d) => { const n = parseInt(sig, 10); return n >= 1 && n <= 16 ? n : d; };
  // where the metronome is at server time `now`: beat number in the bar, its accent and the time left to the next beat
  function beat(m, now) {
    const len = 60000 / m.bpm; if (now < m.t0) return { n: -1, i: -1, accent: 0, wait: m.t0 - now, len };   // just started: beat one is on its way
    const t = now - m.t0, n = Math.floor(t / len), i = n % m.beats;
    return { n, i, accent: i === 0 ? 2 : m.beats > 3 && m.beats % 3 === 0 && i % 3 === 0 ? 1 : 0, wait: len - (t % len), len };
  }
  // calls f at every beat and otherwise sleeps, so that a phone's processor can rest: f draws and returns how long it is to the next beat (null: stop). The last moments are counted in frames, for the exact one
  const onBeat = f => { let r = 0, t = 0, off = false; const go = () => { if (off) return; const ms = f(); if (ms == null) return; if (ms > 40) t = setTimeout(() => { r = requestAnimationFrame(go); }, Math.min(ms, 1000) - 24); else r = requestAnimationFrame(go); }; go(); return () => { off = true; cancelAnimationFrame(r); clearTimeout(t); }; };
  const api = { onBeat, BASE, PRESETS, clean, beat, bpmOf, beatsOf, phone, callHtml, clicks, tone, clickCfg, SOUNDS, speaker };
  if (typeof module === 'object' && module.exports) module.exports = api; else window.Screens = api;
})();
