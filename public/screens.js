// Added screens: presets, safe defaults and metronome timing. Shared by the server, screen.html and the operator.
(function () {
  const BASE = { name: 'Screen', type: 'blank', font: '', size: 100, color: '#ffffff', chordColor: '#e0a63a', bg: '#000000', align: 'center', pos: 'middle',
    bold: true, caps: false, shadow: true, band: false, chords: false, numbers: false, section: false, media: true, videos: true, forceFont: false, forceSize: false, black: true, fade: true, flash: false, slides: 'box' };
  // every item on a screen is a box in % of the screen: [on, x, y, width, height]
  const boxes = o => Object.fromEntries(['words', 'next', 'title', 'key', 'clock', 'metro'].map((k, i) => { const [on, x, y, w, h] = o[i]; return [k, { on: !!on, x, y, w, h }]; }));
  const full = [1, 4, 4, 92, 92], NX = [0, 4, 72, 92, 22], TI = [0, 3, 3, 54, 7], KY = [0, 58, 3, 17, 7], CL = [0, 77, 3, 20, 7], ME = [0, 30, 90, 40, 7], on = b => [1, ...b.slice(1)];
  const PRESETS = {
    stage: { name: 'Confidence', type: 'stage', bold: false, shadow: false, align: 'left', pos: 'top', size: 90, chords: true, section: true, media: false, black: false, fade: false,
      boxes: boxes([[1, 3, 12, 94, 55], [1, 3, 69, 94, 19], on(TI), on(KY), on(CL), on(ME)]) },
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
  const PHONE = ['title', 'key', 'clock', 'next', 'section', 'chords', 'transpose', 'numbers', 'view', 'zoom', 'metro', 'metroCtl'];
  const phone = s => ({ ...Object.fromEntries(PHONE.map(k => [k, s && s[k] !== undefined ? !!s[k] : true])), metroFlash: !!(s && s.metroFlash) });   // metroFlash (edge flashes on the beat) is off until chosen
  // the click-sound button: a speaker, with a red cross over it while the sound is off
  const speaker = on => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>${on ? '' : '<path d="M5 5l14 14M19 5 5 19" stroke="#e5484d" stroke-width="3"/>'}</svg>`;
  // books one click for the beat after `b`, allowing for the speaker's delay
  function click(ac, m, b, frame) {
    const at = ac.currentTime + (b.wait + frame) / 1000 - (ac.outputLatency || ac.baseLatency || 0);
    if (at <= ac.currentTime) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = (b.i + 1) % m.beats === 0 ? 1500 : 1000; g.gain.setValueAtTime(.5, at); g.gain.exponentialRampToValueAtTime(.001, at + .05);
    o.connect(g).connect(ac.destination); o.start(at); o.stop(at + .06);
  }
  // whatever arrives, the result has every setting with a safe value
  function clean(s) {
    s = s || {}; if (!s.boxes) s = upgrade(s);
    const o = { id: String(s.id || '').replace(/[^\w-]/g, '').slice(0, 24) };
    for (const [k, d] of Object.entries(BASE)) {
      const v = s[k];
      o[k] = typeof d === 'boolean' ? (v === undefined ? d : !!v) : PICK[k] ? (PICK[k].includes(v) ? v : d) : /^#/.test(d) ? (/^#[0-9a-f]{6}$/i.test(v) ? v : d) : typeof d === 'number' ? num(v, 30, 200, d) : String(v === undefined ? d : v).slice(0, 60);
    }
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
    if (s.pres) { const { id, name, type, pres, ...rest } = clean({ ...s.pres, type: o.type, pres: null }); o.pres = rest; }
    return o;
  }
  const bpmOf = (v, d) => { const n = parseFloat(v); return n > 0 ? Math.round(Math.min(300, Math.max(30, n))) : d; };
  const beatsOf = (sig, d) => { const n = parseInt(sig, 10); return n >= 1 && n <= 16 ? n : d; };
  // where the metronome is at server time `now`: beat number in the bar, its accent and the time left to the next beat
  function beat(m, now) {
    const len = 60000 / m.bpm, t = Math.max(0, now - m.t0), n = Math.floor(t / len), i = n % m.beats;
    return { n, i, accent: i === 0 ? 2 : m.beats > 3 && m.beats % 3 === 0 && i % 3 === 0 ? 1 : 0, wait: len - (t % len), len };
  }
  const api = { BASE, PRESETS, clean, beat, bpmOf, beatsOf, phone, click, speaker };
  if (typeof module === 'object' && module.exports) module.exports = api; else window.Screens = api;
})();
