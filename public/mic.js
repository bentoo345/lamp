// This computer's microphone, for listening on Windows, Linux and older Macs: opened by the main window when the server asks (server/mic.js), and closed as soon as nobody listens. The sound goes to LAMP on this computer only.
window.Mic = (() => {
  let ac = null, on = null, want = false;
  function off() { want = false; if (!on) return; on.w.port.onmessage = null; on.src.disconnect(); on.w.disconnect(); for (const t of on.m.getTracks()) t.stop(); on = null; }
  async function open(ws) {
    want = true; if (on) return; const send = o => { if (ws.readyState === 1) ws.send(o); };
    try {
      const m = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); if (!want) return m.getTracks().forEach(t => t.stop());
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (!ac.ear) { await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([Ear.WORK], { type: 'text/javascript' }))); ac.ear = true; }
      const src = ac.createMediaStreamSource(m), w = new AudioWorkletNode(ac, 'ear', { numberOfOutputs: 1 }), hush = ac.createGain(); hush.gain.value = 0; src.connect(w); w.connect(hush); hush.connect(ac.destination);
      on = { m, src, w }; w.port.onmessage = e => send(e.data); m.getTracks()[0].onended = () => { off(); send(JSON.stringify({ type: 'mic', error: 'device' })); };
    } catch (e) { console.error('Microphone:', e.name || e); want = false; send(JSON.stringify({ type: 'mic', error: e.name === 'NotAllowedError' ? 'mic' : 'device' })); }
  }
  addEventListener('pointerdown', () => { if (on && ac && ac.state !== 'running') ac.resume(); }, true);   // some browsers start sound only after a press
  return { heard(m, ws) { m.on ? open(ws) : off(); }, off };
})();
