// Settings > General: language and clock, metronome sound, updates (Appearance is added by phones.js); and the Mac's own Wi-Fi under Connections
(() => {
  const ge = $('#st_ge'), card = html => { const d = document.createElement('div'); d.className = 'stc'; d.style.marginBottom = '10px'; d.innerHTML = html; return d; };
  let gen = { lang: '', clock: '', click: Screens.clickCfg() }, ac = null;
  const save = o => { gen = { ...gen, ...o }; return api('/api/general', { method: 'POST', body: JSON.stringify(o) }); };

  const la = card(`<h4>Language and clock</h4><div style="display:flex;gap:8px 22px;flex-wrap:wrap"><label>Show LAMP in <select id="ge_lang" data-raw></select></label><label>Show the time as <select id="ge_clk"><option value="">As this computer does</option><option value="12">1:30 PM</option><option value="24">13:30</option></select></label></div><p class="m" style="margin:8px 0 0">Menus, buttons and messages, here and on the phones. Songs, slides and Bible text are never changed. The slide editor stays in English.</p>`);
  ge.append(la); $('#ge_lang').innerHTML = Object.entries(I18N.NAMES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  $('#ge_lang').onchange = e => { save({ lang: e.target.value }); I18N.set(e.target.value); };

  const NAME = { beep: 'Beep', wood: 'Wood block', tick: 'Tick', bell: 'Bell', cowbell: 'Cowbell', drum: 'Drum' };
  const READY = { Classic: ['beep', 1500, 100, 'beep', 1000, 100], 'Wood block': ['wood', 1300, 100, 'wood', 900, 80], 'Drum and tick': ['drum', 700, 100, 'tick', 2200, 60], 'Bell first': ['bell', 1200, 90, 'tick', 1800, 70], Soft: ['beep', 880, 45, 'beep', 660, 30], 'All beats the same': ['beep', 1000, 90, 'beep', 1000, 90] };
  const row = (n, t) => `<b>${t}</b><select id="mk_s${n}" aria-label="Sound">${Object.entries(NAME).map(([v, x]) => `<option value="${v}">${x}</option>`).join('')}</select><label>Pitch <input type="range" id="mk_p${n}" min="200" max="3000" step="10"></label><label>Loudness <input type="range" id="mk_v${n}" min="0" max="100"></label>`;
  const mk = card(`<h4>Metronome sound</h4><p id="mk_ready">${Object.keys(READY).map(k => `<button data-k="${k}">${k}</button>`).join(' ')}</p><details><summary class="m">Make your own sound</summary><div class="mkg" style="margin-top:10px">${row(1, 'First beat')}${row(2, 'Other beats')}</div></details>
    <p style="margin:10px 0 0"><button id="mk_play">Listen</button></p><label class="tgl"><input type="checkbox" id="mk_here"><span><b>Play the click on this computer</b><em>Phones and added screens each have their own sound button.</em></span></label>`);
  la.after(mk); mk.dataset.for = 'slides';
  const F = ['s1', 'p1', 'v1', 's2', 'p2', 'v2'], show = () => { for (const k of F) $('#mk_' + k).value = gen.click[k]; const now = F.map(k => gen.click[k]).join(); $$('#mk_ready button').forEach(b => b.classList.toggle('on', READY[b.dataset.k].join() === now)); };
  const read = () => Screens.clickCfg(Object.fromEntries(F.map(k => [k, $('#mk_' + k).value]))), put = c => { gen.click = c; show(); return save({ click: c }); };
  const audio = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); return ac; };
  let wait = 0; mk.querySelector('.mkg').oninput = e => { gen.click = read(); show(); const n = e.target.id.slice(-1), c = gen.click; clearTimeout(wait); wait = setTimeout(() => { Screens.tone(audio(), audio().currentTime + .03, c['s' + n], c['p' + n], c['v' + n]); put(c); }, 120); };
  $('#mk_ready').onclick = e => { const b = e.target.closest('button'); if (b) { put(Screens.clickCfg(Object.fromEntries(F.map((k, i) => [k, READY[b.dataset.k][i]])))); play(); } };
  let nodes = [];
  function play() { const a = audio(), c = gen.click; nodes.forEach(n => n.disconnect()); nodes = []; for (let i = 0; i < 8; i++) nodes.push(Screens.tone(a, a.currentTime + .08 + i * .5, i % 4 ? c.s2 : c.s1, i % 4 ? c.p2 : c.p1, i % 4 ? c.v2 : c.v1)); }
  $('#mk_play').onclick = play; std.addEventListener('close', () => { nodes.forEach(n => n.disconnect()); nodes = []; });
  $('#mk_here').checked = !!localStorage.gclick; $('#mk_here').onchange = e => ScreensUI.hear(e.target.checked);

  const up = card(`<h4>Updates</h4><div style="display:flex;gap:12px;align-items:center"><span class="m" id="up_ver" style="flex:1"></span><button id="up_go">Check for updates</button></div><p class="m" style="margin:6px 0 0;font-size:12px">LAMP also checks each time it starts. Your songs and settings are kept.</p>`);
  mk.after(up); if (window.lamp && lamp.checkUpdate) $('#up_go').onclick = () => lamp.checkUpdate(); else { $('#up_go').disabled = true; $('#up_go').title = 'Only in the installed app'; }
  api('/api/info').then(i => { $('#up_ver').textContent = 'You have LAMP ' + i.version + '.'; }).catch(() => {});
  $('#ge_clk').onchange = e => { save({ clock: e.target.value }); };

  // ---- the Mac's own Wi-Fi (Settings > Connections)
  const ow = card(''); ow.hidden = true; ow.style.marginTop = '10px'; $('#nw_ph').parentElement.after(ow);
  // the Wi-Fi of each place LAMP is used in: a phone's camera reads the name and the password from a code and joins. They stay in this window on this computer: not in the library, a backup or Google Drive
  const wf = card(`<h4>Wi-Fi code</h4><p class="m">Phones join the Wi-Fi without typing the password.</p><p id="wf_l"><label>Where are you today? <select id="wf_s" data-raw></select></label> <button id="wf_c">Change</button></p>
    <div class="jn" id="wf_v"><div id="wf_q" role="img" aria-label="QR code"></div><div><b class="jt">Join the Wi-Fi</b><ol class="ows"><li>Scan this code with the phone’s camera, then press Join.</li><li>Then scan LAMP’s code at the top of this page.</li></ol></div></div>
    <div id="wf_f"><label>Wi-Fi name <input id="wf_n" maxlength="32" autocomplete="off" spellcheck="false"></label><label>Password <input id="wf_p" type="password" maxlength="63" autocomplete="off"></label><div><button id="wf_ok" class="on">Save</button> <button id="wf_x">Remove</button></div><p class="m">The password stays on this computer. Anyone who scans the code can join.</p></div>`); wf.style.marginTop = '10px'; ow.after(wf);
  const Wifi = (() => {
    const q = s => wf.querySelector(s), N = q('#wf_n'), P = q('#wf_p'), esc_ = s => s.replace(/[\\;,:"]/g, '\\$&'); let k = { at: '', l: [] }, n = 0, form = false; try { const o = JSON.parse(localStorage.gwifi); if (Array.isArray(o.l)) k = o; } catch {}
    const now = () => k.l.find(x => x.n === k.at), keep = () => { localStorage.gwifi = JSON.stringify(k); };
    const svg = async () => { const x = now(); if (!x) return ''; const r = await api('/api/qr', { method: 'POST', body: JSON.stringify({ text: `WIFI:T:${x.p ? 'WPA' : 'nopass'};S:${esc_(x.n)};${x.p ? `P:${esc_(x.p)};` : ''};` }) }).catch(() => null); return r && r.svg || ''; };
    const draw = async () => { const x = now(), i = ++n, sel = q('#wf_s'); sel.replaceChildren(...k.l.map(y => new Option(y.n, y.n)), new Option(I18N.t('Another Wi-Fi…'), '')); sel.value = x ? x.n : ''; N.value = x ? x.n : ''; P.value = x ? x.p : ''; q('#wf_x').hidden = !x; q('#wf_l').hidden = !k.l.length; q('#wf_c').hidden = !x; q('#wf_v').hidden = !x || form; q('#wf_f').hidden = !!x && !form; const s = await svg(); if (i === n) q('#wf_q').innerHTML = s; };
    const pick = at => { form = false; k.at = at; keep(); return draw(); }; q('#wf_c').onclick = () => { form = !form; draw(); if (form) N.focus(); }; q('#wf_s').onchange = e => { pick(e.target.value); if (!e.target.value) N.focus(); }; q('#wf_x').onclick = () => { k.l = k.l.filter(x => x !== now()); pick((k.l[0] || { n: '' }).n); };
    q('#wf_ok').onclick = () => { const name = N.value.trim(), old = now(); if (!name) return N.focus(); k.l = [...k.l.filter(x => x !== old && x.n !== name), { n: name, p: P.value }].sort((a, b) => a.n.localeCompare(b.n)); pick(name); };
    wf.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); q('#wf_ok').click(); } }; draw(); return { svg, pick, get at() { return k.at; }, get names() { return k.l.map(x => x.n); } };
  })();
  let drawn = '', busy = false;
  const HAND = '<details style="margin-top:8px"><summary class="m">If it does not start: switch it on by hand</summary><ol class="ows"><li>Open Sharing settings, then press ⓘ beside Internet Sharing.</li><li>Share your connection from: <b data-raw>LAMP network</b></li><li>To devices using: Wi-Fi.</li><li>Turn on Internet Sharing and confirm.</li></ol></details>';
  function own(o) {
    ow.hidden = !o; if (!o || busy) return; const key = JSON.stringify(o); if (key === drawn) return; drawn = key;
    const b = (id, t, on) => `<button id="${id}"${on ? ' class="on"' : ''}>${t}</button> `;
    const was = $('#ow_d'); ow.innerHTML = `<details id="ow_d"${o.on || was && was.open ? ' open' : ''}><summary>No router? Use this Mac’s own Wi-Fi</summary>` + (o.on
      ? `<p><b style="color:var(--ok)">On.</b> <span>On each phone, join the Mac’s Wi-Fi, then scan the code above.</span></p><p>${b('ow_off', 'Turn off')}${b('ow_open', 'Wi-Fi name and password')}</p>`
      : o.ready
        ? `<p class="m">Phones join the Mac directly, without internet. The Mac leaves its present Wi-Fi.</p><p>${b('ow_on', 'Turn on the Mac’s Wi-Fi', 1)}${b('ow_open', 'Wi-Fi name and password')}</p>`
        : `<p class="m">Phones join the Mac directly, without internet. Choose a name and a password once.</p><ol class="ows"><li>Open Sharing settings, then press ⓘ beside Internet Sharing.</li><li>Under “To devices using”, turn on Wi-Fi and press Wi-Fi Options.</li><li>Type a name and a password, press OK, then come back here.</li></ol><p>${b('ow_open', 'Open Sharing settings', 1)}</p>`)
      + `<p class="m" id="ow_msg" role="status"></p><p class="m" style="font-size:12px;margin:0">macOS asks for your Mac password each time. YouTube, Canva and the assistant stop while this is on. Try it before the service.</p>`
      + (o.added && !o.on ? HAND + `<p style="margin:8px 0 0">${b('ow_del', 'Remove what LAMP added')}</p>` : '') + '</details>';
    const say = t => { $('#ow_msg').textContent = t; };
    const act = async what => { busy = true; ow.querySelectorAll('button').forEach(b => b.disabled = true); say('Waiting for macOS. This can take half a minute.');
      const r = await api('/api/net/own', { method: 'POST', body: JSON.stringify({ do: what }) }).catch(e => ({ error: e.message })); busy = false; drawn = '';
      own({ ...o, ...('added' in r ? { added: r.added } : {}), ...('on' in r ? { on: r.on } : {}), ...(r.needPass ? { ready: false } : {}) });
      say(r.error ? 'That did not work: ' + r.error : r.cancelled ? 'Cancelled. Nothing was changed.' : r.slow ? (what === 'on' ? 'macOS saved the setting, but the Wi-Fi has not started. Wait a moment, or use the steps below.' : 'macOS saved the setting, but the Wi-Fi is still on. Wait a moment, or turn it off in the Mac’s Sharing settings.') : what === 'remove' ? 'Removed.' : ''); nwLoad(true); };
    const on = (id, f) => { const b = $(id); if (b) b.onclick = f; }; on('#ow_on', () => act('on')); on('#ow_off', () => act('off')); on('#ow_del', () => act('remove')); on('#ow_open', () => $('#nw_open').click());
  }
  window.General = { wifi: Wifi, state(m) { if (!m.gen) return; if (window.Access) Access.gen(m.gen); const old = gen.clock; gen = m.gen; window.genClock = gen.clock; $('#ge_lang').value = gen.lang; $('#ge_clk').value = gen.clock; if (!mk.contains(document.activeElement) || !std.open) show(); I18N.set(gen.lang); if (old !== gen.clock) tick(); }, own };
  show();
})();
