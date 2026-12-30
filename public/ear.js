// The microphone of the MD's own phone or tablet, for the voice button (md.js). Browsers allow it on the secure address only.
// It is opened by a tap and stays open while the page is; the sound is thrown away, except the last moment before the button goes down and what is said while it is held.
window.Ear = (() => {
  const can = location.protocol === 'https:' && window === top && !!(navigator.mediaDevices && window.AudioWorkletNode); let state = '', ring = [], live = false, out = () => {}, tell = () => {}, ac = null, lock = null;
  // to 16 kHz, 16 bits, one channel, in pieces of a twentieth of a second
  const WORK = `registerProcessor('ear', class extends AudioWorkletProcessor {
    constructor() { super(); this.r = sampleRate / 16000; this.at = 0; this.s = 0; this.n = 0; this.b = new Int16Array(800); this.i = 0; }
    process(l) { const c = l[0] && l[0][0]; if (c) for (const v of c) { this.s += v; this.n++; if (++this.at >= this.r) { this.at -= this.r; this.b[this.i++] = Math.max(-1, Math.min(1, this.s / this.n)) * 32767; this.s = this.n = 0; if (this.i === 800) { this.port.postMessage(this.b.buffer, [this.b.buffer]); this.b = new Int16Array(800); this.i = 0; } } } return true; } })`;
  const set = s => { state = s; if (s !== 'on') { live = false; ring = []; } tell(s); };
  async function start() {
    if (!can || state === 'on' || state === 'ask') return; set('ask');
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();   // inside the tap
      const m = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!ac.ear) { const u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })); await ac.audioWorklet.addModule(u); ac.ear = true; }
      const src = ac.createMediaStreamSource(m), w = new AudioWorkletNode(ac, 'ear', { numberOfOutputs: 1 }), hush = ac.createGain(); hush.gain.value = 0; src.connect(w); w.connect(hush); hush.connect(ac.destination);   // joined to the loudspeaker, silently, or Safari does not run it
      w.port.onmessage = e => { if (live) out(e.data); else { ring.push(e.data); if (ring.length > 8) ring.shift(); } };
      m.getTracks()[0].onended = () => { w.disconnect(); src.disconnect(); set(''); }; ac.resume(); set('on'); awake();   // again: while a microphone is open the browser allows it
    } catch (e) { console.error('Microphone:', e.name); set(e.name === 'NotAllowedError' ? 'no' : 'none'); }
  }
  // the screen stays on while the MD's page is open: also only on the secure address
  async function awake() { try { if (state === 'on' && !document.hidden && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {} }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { awake(); if (ac && state === 'on') ac.resume(); } });
  return { WORK, can, start, get on() { return state === 'on'; }, get state() { return state; }, use(send, changed) { out = send; tell = changed; }, down() { if (state !== 'on') return; if (ac.state !== 'running') ac.resume(); for (const b of ring) out(b); ring = []; live = true; }, up() { live = false; } };
})();
