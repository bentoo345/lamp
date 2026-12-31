// The pad (v3.6.3): a soft chord that goes on under the music, played by LAMP's main window on this computer. Whether it is on, its key and its volume live on the server (server/live.js), because the MD's page changes them too.
// The sound is made here, not a recording: many quiet tones close to each root and fifth, so it moves like a string section. There is no third in it, so it fits major and minor. It lasts twelve seconds and joins up with itself without a seam.
window.Pad = (() => {
  const $1 = s => document.querySelector(s), FADE = 4, SEMI = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  let ac = null, out = null, now = null, on = false, at = '', st = null, said = null, held = 0; const made = new Map();
  // tones: [how many semitones above the root, how loud]. The root is between B1 and B flat 2
  const TONES = [[0, .8], [12, 1], [19, .5], [24, .5], [31, .2], [36, .12]];
  // the sum of all tones, worked out backwards from how loud every frequency should be: the real part is the left loudspeaker, the imaginary part the right
  function wave(key, rate, size = 19) {
    const n = 1 << size, re = new Float64Array(n), im = new Float64Array(n), s = SEMI[key], root = 440 * 2 ** ((s === 11 ? 35 : 36 + s) / 12 - 69 / 12);
    for (const [up, loud] of TONES) for (let h = 1; h < 13; h++) {
      const f = root * 2 ** (up / 12) * h, a = loud / h ** 1.7 * Math.exp(-((f / 1700) ** 2)), wide = Math.max(3, f * .009 * n / rate), mid = f * n / rate; if (a < 1e-4) break;
      for (let i = Math.max(1, Math.ceil(mid - 3 * wide)); i <= mid + 3 * wide && i < n / 2; i++) { const g = a / Math.sqrt(wide) * Math.exp(-(((i - mid) / wide) ** 2)); for (const k of [i, n - i]) { const p = Math.random() * 6.283185; re[k] += g * Math.cos(p); im[k] += g * Math.sin(p); } }
    }
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    const c = new Float64Array(n / 2), d = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); d[i] = Math.sin(2 * Math.PI * i / n); }
    for (let len = 2; len <= n; len <<= 1) { const half = len >> 1, step = n / len; for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < half; j++, k += step) { const x = i + j, y = x + half, a = re[y] * c[k] - im[y] * d[k], b = re[y] * d[k] + im[y] * c[k]; re[y] = re[x] - a; im[y] = im[x] - b; re[x] += a; im[x] += b; } }
    let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(re[i]), Math.abs(im[i])); const L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = re[i] / top * .9; R[i] = im[i] / top * .9; } return [L, R];
  }
  function sound(key) {   // the last three keys are kept
    let b = made.get(key); if (!b) { const l = wave(key, ac.sampleRate); b = ac.createBuffer(2, l[0].length, ac.sampleRate); l.forEach((x, i) => b.getChannelData(i).set(x)); }
    made.delete(key); made.set(key, b); if (made.size > 3) made.delete(made.keys().next().value); return b;
  }
  const tell = ok => { if (said === ok || !ws || ws.readyState !== 1) return; said = ok; ws.send(JSON.stringify({ type: 'padok', ok })); };
  const may = () => { if (ac && on) ac.resume().then(() => tell(true), () => {}); }, loud = v => (v / 100) ** 1.6;
  const leave = v => { const t = ac.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, FADE / 4); v.s.stop(t + FADE * 2); };
  function play(m) {
    if (m.on && !ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = loud(m.vol); out.connect(ac.destination); }
    if (!ac) return; out.gain.setTargetAtTime(loud(m.vol), ac.currentTime, .15); if (m.on === on && (m.at === at || !m.on)) return;
    if (now) { leave(now); now = null; } on = m.on; at = m.at; if (!on) { said = null; return; }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = sound(at); s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, FADE / 4); s.connect(g).connect(out); s.start(0, Math.random() * 10); now = { s, g };
    may(); setTimeout(() => { if (on && ac.state !== 'running') tell(false); }, 1200);   // not allowed until somebody clicks in this window
  }
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, may, true);

  // ---- the tile under Metronome
  const go1 = o => { if (window.Sunday && Sunday.only('The pad is not played while you practise.')) return state(window.lastState); go({ pad: o }); };
  const btn = $1('#pd_on'), sel = $1('#pd_s'), vol = $1('#pd_v'), note = $1('#pd_n'), keys = $1('#pd_m');
  btn.onclick = () => go1({ on: !(st && st.on) }); // the keys unfold in the tile, and fold up again once one is chosen
  const fold = on => { keys.hidden = !on; sel.setAttribute('aria-expanded', on); }; sel.onclick = () => fold(keys.hidden); keys.onclick = e => { const b = e.target.closest('button'); if (b) { fold(false); sel.focus(); go1({ key: b.dataset.k }); } }; keys.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); fold(false); sel.focus(); } }; vol.oninput = () => { held = Date.now(); go1({ vol: +vol.value }); };
  function state(m) {
    if (!m || !m.pad) return; st = m.pad; const own = I18N.t('Song’s key'), k = st.key + st.at + own; if (sel.dataset.v !== k) { sel.dataset.v = k; sel.innerHTML = `<b data-raw>${Chords.fmt(st.at)}</b><span data-raw>${st.key ? '' : own}</span><i aria-hidden="true">▾</i>`; keys.innerHTML = `<button data-k="" class="w${st.key ? '' : ' on'}" aria-pressed="${!st.key}" data-raw>${own}</button>` + Chords.PADS.map(k => `<button data-k="${k}" class="${st.key === k ? 'on' : ''}" aria-pressed="${st.key === k}" data-raw>${Chords.fmt(k)}</button>`).join(''); }
    if (Date.now() - held > 600) vol.value = st.vol; btn.textContent = st.on ? 'Stop' : 'Start'; btn.classList.toggle('on', st.on); $1('#pd_k').textContent = st.on ? '●' : '';
    note.hidden = !(st.on && st.wait); note.textContent = note.hidden ? '' : 'Click once in the LAMP window on the computer, so that it may play sound.';
  }
  return { play, state, wave, get on() { return on; }, get at() { return at; }, get running() { return !!ac && ac.state === 'running'; } };
})();
