// Settings > Hotkeys: MIDI pedals, pads and keyboards. Press a button here, then the pad: from then on the pad does it (server/midi.js)
window.Midi = (() => {
  const box = document.querySelector('#mi_box'), post = async o => draw(await (await fetch('/api/midi', { method: 'POST', body: JSON.stringify(o) })).json()), N = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  let st = null;
  const nice = id => { const m = /^([ncp])(\d+)\/(\d+)$/.exec(id); return !m ? '' : (m[1] === 'n' ? N[m[2] % 12] + (Math.floor(m[2] / 12) - 1) : (m[1] === 'c' ? 'CC ' : 'PC ') + m[2]) + ' · ' + m[3]; };   // the note, controller or program, and the channel
  function draw(s) {
    st = s; box.hidden = !s.can; if (!s.can) return; const at = Object.fromEntries(Object.entries(s.map).map(([k, v]) => [v, k]));
    box.innerHTML = `<h4>MIDI</h4><label class="tgl" style="margin:0"><input type="checkbox" id="mi_on"${s.on ? ' checked' : ''}><span><b>Use MIDI pedals, pads and keyboards</b><em>Connected to this Mac by USB or Bluetooth. Ableton Live and other programs can send to the MIDI output called LAMP.</em></span></label>`
      + (!s.on ? '' : `<p style="margin:10px 0"><span>${s.devices.length ? 'Connected:' : 'Nothing is connected yet.'}</span> <b data-raw>${s.devices.map(Chords.esc).join(', ')}</b></p><p class="m" style="margin:0 0 8px">Click a button, then press the pad, pedal or key. Click it again to stop, and × to forget.</p>
        <div class="hkm mim">${s.actions.map(([id, l, of]) => `<span${of ? ' data-raw' : ''}>${of ? I18N.t(of) + ': ' + Chords.esc(I18N.t(l)) : l}</span><span class="mi2"><button data-l="${id}" class="${s.learn === id ? 'cap' : ''}"${at[id] && s.learn !== id ? ' data-raw' : ''}>${s.learn === id ? 'press it now…' : at[id] ? nice(at[id]) : 'Choose'}</button>${at[id] ? `<button data-f="${id}" aria-label="Forget">×</button>` : ''}</span>`).join('')}</div>
        <p class="m" style="margin:10px 0 0">Follow my keyboard: the chords played on the keyboard appear on every musician’s phone, until the next song or section. The music director can also switch it on from the phone, under Chords.</p>`);
  }
  box.onchange = e => { if (e.target.id === 'mi_on') post({ on: e.target.checked }); };
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f) post({ forget: b.dataset.f }); else if (b.dataset.l) post({ learn: st.learn === b.dataset.l ? '' : b.dataset.l }); };
  document.querySelector('#st_tabs [data-t="hk"]').addEventListener('click', () => fetch('/api/midi').then(r => r.json()).then(draw).catch(() => {}));
  document.querySelector('#std').addEventListener('close', () => { if (st && st.learn) post({ learn: '' }); });   // nothing waits for a pad once the window is closed
  return { draw };
})();
