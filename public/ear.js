// The microphone of the MD's own phone or tablet, for the voice button (md.js). Browsers allow it on the secure address only.
// It is opened by a tap and closed the moment the page is left (another app, the Home Screen, a locked phone); a tap opens it again. While it is open, the sound is thrown away, except the last moment before the button goes down and what is said while it is held.
window.Ear = (() => {
  const can = location.protocol === 'https:' && window === top && !!(navigator.mediaDevices && window.AudioWorkletNode); let state = '', ring = [], live = false, out = () => {}, tell = () => {}, ac = null, lock = null, shut = null;
  // to 16 kHz, 16 bits, one channel, in pieces of a twentieth of a second
  const WORK = `registerProcessor('ear', class extends AudioWorkletProcessor {
    constructor() { super(); this.r = sampleRate / 16000; this.at = 0; this.s = 0; this.n = 0; this.b = new Int16Array(800); this.i = 0; }
    process(l) { const c = l[0] && l[0][0]; if (c) for (const v of c) { this.s += v; this.n++; if (++this.at >= this.r) { this.at -= this.r; this.b[this.i++] = Math.max(-1, Math.min(1, this.s / this.n)) * 32767; this.s = this.n = 0; if (this.i === 800) { this.port.postMessage(this.b.buffer, [this.b.buffer]); this.b = new Int16Array(800); this.i = 0; } } } return true; } })`;
  const set = s => { state = s; if (s !== 'on') { live = false; ring = []; } tell(s); };
  async function start() {
    if (!can || state === 'on' || state === 'ask') return; set('ask');
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();   // inside the tap
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}   // phone.js sets 'ambient' to keep the screen on, and an iPhone records nothing in that
      const m = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (document.hidden) { m.getTracks().forEach(t => t.stop()); return stop(); }   // left while the iPhone was asking
      if (!ac.ear) { const u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })); await ac.audioWorklet.addModule(u); ac.ear = true; }
      const src = ac.createMediaStreamSource(m), w = new AudioWorkletNode(ac, 'ear', { numberOfOutputs: 1 }), hush = ac.createGain(); hush.gain.value = 0; src.connect(w); w.connect(hush); hush.connect(ac.destination);   // joined to the loudspeaker, silently, or Safari does not run it
      w.port.onmessage = e => { if (live) out(e.data); else { ring.push(e.data); if (ring.length > 8) ring.shift(); } };
      shut = () => { w.port.onmessage = null; w.disconnect(); src.disconnect(); for (const t of m.getTracks()) { t.onended = null; t.stop(); } }; m.getTracks()[0].onended = stop; ac.resume(); set('on'); if (document.hidden) return stop(); awake();   // again: while a microphone is open the browser allows it
    } catch (e) { try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {} console.error('Microphone:', e.name); set(e.name === 'NotAllowedError' ? 'no' : 'none'); }
  }
  // off for good, not only muted. A microphone left open behind another app is muted by the iPhone half a second later, with its mute sound (WebKit: CoreAudioCaptureUnit::updateMutedState, AVAudioApplication setInputMuted): closed before that, there is nothing to mute
  function stop() { if (shut) shut(); shut = null; const c = ac; ac = null; if (c) c.close().catch(() => {}); try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {} set('off'); }
  // the screen stays on while the MD's page is open: also only on the secure address
  async function awake() { try { if (state === 'on' && !document.hidden && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {} }
  document.addEventListener('visibilitychange', () => { if (document.hidden && (state === 'on' || state === 'ask' && shut)) stop(); }); addEventListener('pagehide', () => { if (state === 'on') stop(); });
  return { WORK, can, start, get on() { return state === 'on'; }, get state() { return state; }, use(send, changed) { out = send; tell = changed; }, down() { if (state !== 'on') return; if (ac.state !== 'running') ac.resume(); for (const b of ring) out(b); ring = []; live = true; }, up() { live = false; } };
})();
