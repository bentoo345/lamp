// Operator: the Messages category (band messages and the phone remote), and the version under Settings
(() => {
  const rail = document.querySelector('#rail'), btn = document.createElement('button'), box = document.createElement('div');
  btn.dataset.v = 'msg'; btn.innerHTML = '<i>✉\uFE0E</i>Messages'; rail.insertBefore(btn, rail.querySelector('#ask_btn') || rail.querySelector('[data-v="settings"]'));   // stays with the top tabs
  box.id = 'v_msg'; box.hidden = true; document.querySelector('#v_songs').after(box);
  box.innerHTML = `<textarea id="mg_t" rows="3" maxlength="200" style="width:100%;box-sizing:border-box" placeholder="Type a message (Enter sends)"></textarea>
    <p><button id="mg_send" class="on">Send</button> <button id="mg_clr">Clear</button> <button id="mg_keep" title="Add this message to the quick phrases">Keep as phrase</button></p><p class="m" id="mg_now"></p>
    <h4>Quick phrases <button id="mg_e">Edit</button></h4><div id="mg_qs"></div>
    <div id="mg_ed" hidden><textarea id="mg_el" rows="7" style="width:100%;box-sizing:border-box" aria-label="Quick phrases, one on each line"></textarea><p class="m" style="font-size:12px;margin:4px 0 8px">One phrase on each line. They also appear on the phone remote.</p><p><button id="mg_es" class="on">Save</button> <button id="mg_ec">Cancel</button></p></div>
    <p><label>Colour <select id="mg_col"><option value="yellow">Yellow</option><option value="red">Red</option><option value="blue">Blue</option></select></label></p>
    <p><label>Clear after <select id="mg_secs">${[[5, '5 seconds'], [10, '10 seconds'], [30, '30 seconds'], [60, '1 minute'], [0, 'Never']].map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label></p>
    <h4>Send to</h4><div id="mg_to"></div>`;
  const q = s => box.querySelector(s);
  const post = async (url, o) => (await fetch(url, { method: 'POST', body: JSON.stringify(o) })).json();
  let picked = {}; try { picked = JSON.parse(localStorage.gmsgto || '{}'); } catch {}
  q('#mg_secs').value = localStorage.gmsgs || '10';
  q('#mg_col').value = localStorage.gmsgc || 'yellow';
  q('#mg_col').onchange = e => { localStorage.gmsgc = e.target.value; };
  swatches(q('#mg_col'));
  q('#mg_secs').onchange = e => { localStorage.gmsgs = e.target.value; };
  let quick = [];
  const drawQuick = l => {
    quick = l; q('#mg_qs').textContent = l.length ? '' : 'No phrases yet. Press Edit to add some.'; q('#mg_qs').className = l.length ? '' : 'm';
    for (const t of l) { const b = document.createElement('button'); b.className = 'mg_q'; b.textContent = t; b.onclick = () => send(t); q('#mg_qs').append(b); }
  };
  const editing = on => { q('#mg_ed').hidden = !on; q('#mg_qs').hidden = q('#mg_e').hidden = on; };
  const keep = async list => { const r = await post('/api/msg/quick', { list }); editing(false); drawQuick(r.quick || quick); };
  q('#mg_e').onclick = () => { q('#mg_el').value = quick.join('\n'); editing(true); q('#mg_el').focus(); };
  q('#mg_ec').onclick = () => editing(false);
  q('#mg_es').onclick = () => keep(q('#mg_el').value.split('\n'));
  q('#mg_keep').onclick = async () => {
    const t = q('#mg_t').value.trim(); if (!t) { q('#mg_now').textContent = 'Type a message first.'; return; }
    await keep([...quick, t]); q('#mg_now').textContent = 'Added to the quick phrases.';
  };
  const targets = async () => {
    const { screens, quick: now } = await (await fetch('/api/msg')).json(); if (q('#mg_ed').hidden) drawQuick(now || []);
    const list = [['main', 'Main screen', false], ['phones', 'Musicians’ phones', true], ...screens.map(s => [s.id, s.name, s.type === 'stage'])];
    q('#mg_to').textContent = '';
    for (const [id, name, def] of list) {
      const l = document.createElement('label'), c = document.createElement('input');
      l.style.display = 'block'; c.type = 'checkbox'; c.value = id; c.checked = id in picked ? picked[id] : def;
      c.onchange = () => { picked[id] = c.checked; localStorage.gmsgto = JSON.stringify(picked); };
      l.append(c, ' ' + name); q('#mg_to').append(l);
    }
  };
  let timer;
  const send = async text => {
    if (window.Sunday && Sunday.only('Messages are not sent while you practise.')) return;
    await targets();   // screens may have been added or removed
    const to = [...q('#mg_to').querySelectorAll('input:checked')].map(c => c.value), secs = +q('#mg_secs').value;
    if (text && !to.length) { q('#mg_now').textContent = 'Tick at least one screen under Send to.'; return; }
    const r = await post('/api/msg', { text, to, secs, color: q('#mg_col').value });
    clearTimeout(timer); q('#mg_now').textContent = r.msg ? 'On screen: ' + r.msg.text : '';
    if (r.msg && secs) timer = setTimeout(() => { q('#mg_now').textContent = ''; }, secs * 1000);
  };
  q('#mg_send').onclick = () => send(q('#mg_t').value.trim());
  q('#mg_clr').onclick = () => { q('#mg_t').value = ''; send(''); };
  q('#mg_t').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); q('#mg_send').click(); } };
  // ---- Settings > Connections: three buttons, one code. Each has its own page, and the two that control something have their own switch and PIN
  const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, WHO = [
    ['mu', 'Musicians', '', '', I('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>')],
    ['md', 'Music Director', 'stage.html#md', 'Allow a music director', I('<path d="M4 20 16 8"/><circle cx="4.500" cy="19.500" r="1.800" fill="currentColor"/><path d="M14 3.500c2 .2 3.500 1.200 4.300 2.700M18.500 11c1-.8 1.700-2 1.800-3.400"/>')],
    ['ld', 'Worship Leader', 'stage.html#lead', 'Allow a worship leader', I('<circle cx="12" cy="7.500" r="3.500"/><path d="M5 20.500c.5-4.500 3-6.500 7-6.500s6.500 2 7 6.500"/>')],
    ['rm', 'Remote', 'remote.html', 'Allow remotes', I('<rect x="7" y="2.500" width="10" height="19" rx="3"/><circle cx="12" cy="8" r="2"/><path d="M12 14h.01M12 17.500h.01"/>')],
    ['li', 'Remote', 'light', 'Allow a lighting remote', I('<rect x="7" y="2.500" width="10" height="19" rx="3"/><circle cx="12" cy="8" r="2"/><path d="M12 14h.01M12 17.500h.01"/>')],   // with Lights in front: a page and PIN of its own (server/lights-remote.js)
    ['pc', 'Computer', 'join', 'Allow another computer', I('<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M2 19.500h20"/>')]];
  // the computers that have joined (server/desks.js), and what they may control once there is more than one part
  const desks = d => '<p class="m" style="margin:12px 0 0">' + (lit() ? 'It can work the lights when Lights is ticked. It cannot open this computer’s Settings.' : 'It can run slides, plan and add songs. It cannot delete, or open this computer’s Settings.') + '</p>'
    + (d.all.length > 1 ? `<p style="margin:12px 0 0">New computers may control: ${d.all.map(p => `<label><input type="checkbox" data-part="${esc(p.id)}"${d.parts.includes(p.id) ? ' checked' : ''}> ${esc(p.name)}</label>`).join(' ')}</p>` : '')
    + (d.seats.length ? `<div style="margin-top:12px">${d.seats.map(s => `<div class="dk" data-seat="${esc(s.id)}"><b data-raw>${esc(s.name)}</b><span class="m">${s.here ? 'Connected' : 'Not connected now'}</span>${d.all.length > 1 ? d.all.map(p => `<label><input type="checkbox" data-part="${esc(p.id)}"${s.parts.includes(p.id) ? ' checked' : ''}> ${esc(p.name)}</label>`).join(' ') : ''}<button data-out="${esc(s.id)}">Remove</button></div>`).join('')}</div>` : '');
  const EARS = { mic: 'LAMP may not use the microphone. Allow it in System Settings › Privacy & Security › Microphone, then tick this again.', device: 'No microphone was found.', old: 'This Mac cannot recognise speech by itself. It needs macOS 26 and an Apple chip.', language: 'This Mac has no English speech recognition.', getting: 'Fetching Apple’s speech file…' };
  // the music side and the lighting side stay apart: each part of LAMP offers only its own phones
  let from = false, lr = { on: false, pin: '', here: 0 }; const lit = () => from || !!window.Parts && Parts.at === 'lights', kinds = () => WHO.filter(w => w[0] === 'pc' || (w[0] === 'li') === lit());
  const OPEN = { mu: 'Open the chords', md: 'Open the music director’s page', ld: 'Open the worship leader’s page', rm: 'Open the remote', li: 'Open the lighting remote' }; let ownOpen = false;   // the set-up code of the MD's iPhone stays folded away: two codes in view, and nobody knew which to scan
  let tr = { on: false }, dk = { on: false, pin: '', parts: [], all: [], seats: [] }, who = 'mu', base = '', set = { on: false, md: false }, seen = '', earT = 0, asked = false;
  const joinQ = s => document.querySelector(s), isOn = id => id === 'mu' || !!(id === 'pc' ? dk.on : id === 'li' ? lr.on : id === 'md' ? set.md : id === 'ld' ? set.lead : set.on), esc = s => Chords.esc(s);
  // the microphone takes a moment to start, and macOS may ask first
  async function ears(n) {
    clearTimeout(earT); const e = set.ears || {}; if (!set.voice || !(set.md || set.lead) || e.ready || n <= 0) return;
    if (e.why === 'language:get' && !asked) { asked = true; if (await askYesNo('Get Apple’s speech file for English?\n\nmacOS downloads it from Apple, once. After that, listening works without the internet.')) return Join.load({ voice: true, get: true }); return; }
    if (e.why && e.why !== 'getting') return; earT = setTimeout(async () => { set = await (await fetch('/api/remote/setup')).json(); Join.draw(); ears(n - 1); }, 1000);
  }
  // the phones that are signed in on this page, each with its own pass (server/passes.js)
  const ROLE = { md: 'md', ld: 'lead', rm: 'remote', li: 'light' }, when = t => { const d = new Date(t), l = I18N.lang || undefined; return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(l, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(l, { weekday: 'short', day: 'numeric', month: 'short' }); };
  const phonesIn = id => { const l = (set.passes || []).filter(p => p.role === ROLE[id]); return `<div style="margin-top:16px"><b style="display:block;margin-bottom:8px">Signed in</b>${l.length ? l.map(p => `<div class="dk"><b data-raw>${esc(I18N.t(p.name))}</b><span class="m">${p.here ? I18N.t('Connected') : I18N.t('Last here {}').replace('{}', when(p.at))}, ${I18N.t('since {}').replace('{}', when(p.since))}</span><button data-pass="${esc(p.id)}">Sign out</button></div>`).join('') + '<p class="m" style="font-size:12px;margin:6px 0 0">New PIN signs everybody out.</p>' : '<p class="m" style="margin:4px 0 0">No phone yet.</p>'}</div>`; };
  const coded = u => { if (!u || !set.only || !set.code) return u; const x = new URL(u); x.searchParams.set('k', set.code); return x.href; };
  window.Join = {
    coded,
    async draw(u) {
      if (u !== undefined) base = u.replace(/\/?$/, u ? '/' : ''); const list = kinds(); if (!list.some(w => w[0] === who)) who = list[0][0]; const [id, name, path, tick] = WHO.find(w => w[0] === who), on = isOn(id), pin = id === 'pc' ? dk.pin : id === 'li' ? lr.pin : id === 'md' ? set.mdPin : id === 'ld' ? set.leadPin : set.pin, url = base && (['li', 'pc'].includes(id) ? base + path : coded(base + path)), e = set.ears || {}, k = [JSON.stringify(dk), JSON.stringify(lr), lit(), who, url, on, pin, set.on, set.md, set.lead, set.voice, set.keys, set.band, set.only, set.code, JSON.stringify(set.passes || []), JSON.stringify(tr), e.ready, e.why].join();
      if (k === seen) return; seen = k;
      joinQ('#nw_who').innerHTML = list.map(w => `<button data-w="${w[0]}" class="${w[0] === who ? 'on' : ''}" aria-pressed="${w[0] === who}">${w[4]}<b>${w[1]}</b></button>`).join('');
      joinQ('#nw_one').innerHTML = (tick ? `<label class="tgl" style="margin:0 0 12px"><input type="checkbox" id="${id}_on"${on ? ' checked' : ''}><span><b>${tick}</b></span></label>` : '')
        + (!on ? '' : !url ? '<p class="m">No network found. Connect the Mac to Wi-Fi or Ethernet, or switch on Internet Sharing, then press Test again.</p>' : `<div class="jn">${id === 'pc' ? '' : '<div id="nw_qr" role="img" aria-label="QR code"></div>'}<div>${id === 'pc' ? '' : `<b class="jt">${OPEN[id]}</b>`}<ol class="ows"><li>Join the same Wi-Fi as this computer.</li><li>${id === 'pc' ? 'On that computer, open LAMP and choose “Work with another computer”.' : 'Scan this code with the phone’s camera.'}</li>${tick ? '<li>Type this PIN.</li>' : ''}</ol>${tick ? `<div class="pn" data-raw>${pin.slice(0, 3)} ${pin.slice(3)}</div><button id="${id}_new">New PIN</button>` : ''}${id === 'pc' ? '<p class="m" style="margin:14px 0 0">Without LAMP there, open this address in its browser:</p>' : ''}<p class="m ad" data-raw${id === 'pc' ? ' style="margin-top:2px"' : ''}>${url}</p></div></div>`)
        + (id === 'pc' && on && url ? desks(dk) : '')
        + (id === 'li' ? `<p class="m" style="margin:14px 0 0">Presets, levels and pointing lights. It cannot open the slides or the band’s pages.</p>${on ? `<p class="m" style="margin:8px 0 0">${lr.here ? 'Connected now: ' + lr.here : 'No lighting remote connected yet.'}</p>` : ''}` : '')
        + (ROLE[id] && on ? phonesIn(id) : '')
        + (id === 'mu' ? `<label class="tgl" style="margin:14px 0 0"><input type="checkbox" id="only_on"${set.only ? ' checked' : ''}><span><b>Only people with the code</b><em>Others on this Wi-Fi cannot read the chords. Phones scan the code above, or type its numbers.</em></span></label>${set.only ? `<div style="display:flex;gap:12px;align-items:center;margin:8px 0 0"><div class="pn" data-raw>${set.code.slice(0, 4)} ${set.code.slice(4)}</div><button id="only_new">New code</button></div>` : ''}` : '')
        + (id === 'mu' ? `<label class="tgl" style="margin:14px 0 0"><input type="checkbox" id="md_band"${set.band ? ' checked' : ''}><span><b>Team messages</b><em>Quick messages between the band and this computer. Never on the projector.</em></span></label>` : '')
        + (id === 'md' && on ? `<label class="tgl" style="margin:14px 0 0"><input type="checkbox" id="md_keys"${set.keys ? ' checked' : ''}><span><b>The music director can change the key</b><em>For the whole band, from the next part. A musician who needs time presses “Not ready”.</em></span></label>` : '')
        + (id === 'ld' && on ? '<p class="m" style="margin:14px 0 0">Sections, song order, the next song and calls to the band.</p>' : '')
        + (['md', 'ld'].includes(id) && on && e.can ? `<label class="tgl" style="margin:14px 0 0"><input type="checkbox" id="md_voice"${set.voice ? ' checked' : ''}><span><b>Voice commands</b><em>Hold the button on the phone and speak. LAMP listens only while it is held.</em></span></label>${set.voice && (e.why || e.ready) ? `<p class="m" id="md_ears" style="margin:6px 0 0">${e.ready ? 'The microphone is ready.' : EARS[e.why.split(':')[0]] || EARS.device}</p>` : ''}` : ['md', 'ld'].includes(id) && on && e.add ? '<p class="m" style="margin:14px 0 0">Voice commands need Listening. Add it in Settings, AI.</p>' : '')
        + (id === 'md' && on && url && set.voice && tr.can && !AWAY ? `<label class="tgl" style="margin:14px 0 0"><input type="checkbox" id="md_own"${tr.on ? ' checked' : ''}><span><b>Use the iPhone’s own microphone</b><em>Instead of this computer’s. Also for iPad.</em></span></label>${tr.error ? `<p class="m" role="alert">${esc(tr.error)}</p>` : ''}${tr.on ? `<details id="own_d"${ownOpen ? ' open' : ''}><summary>Set up the iPhone (once)</summary><div class="jn"><div id="own_qr" role="img" aria-label="QR code"></div><ol class="ows"><li>Scan this code with the music director’s iPhone.</li><li>Follow the three steps on the iPhone.</li><li>After that, open LAMP from its icon. No more scanning.</li></ol></div></details>` : ''}` : '');
      if (joinQ('#own_qr')) joinQ('#own_qr').innerHTML = await fetch('/api/qr?text=' + encodeURIComponent(coded(base + tr.path))).then(r => r.text());
      if (on && url && id !== 'pc') joinQ('#nw_qr').innerHTML = await fetch('/api/qr?text=' + encodeURIComponent(url)).then(r => r.text());
    },
    async own(on) { ownOpen = on; tr = await post('/api/trust', { on }); return Join.draw(); },
    async light(o) { lr = await post('/api/lights/remote', o); return Join.draw(); }, get lit() { return lit(); }, side(v) { from = v; return Join.draw(); },
    async desk(o) { dk = await post('/api/desks', o); return Join.draw(); },
    async load(o) { if (AWAY) return; dk = await (await fetch('/api/desks')).json(); lr = await (await fetch('/api/lights/remote')).json(); tr = await (await fetch('/api/trust')).json(); set = o ? await post('/api/remote/setup', o) : await (await fetch('/api/remote/setup')).json(); ears(o ? 60 : 3); return Join.draw(); },
    show(id) { who = id; return Join.draw(); },
  };
  joinQ('#nw_who').onclick = e => { const b = e.target.closest('button[data-w]'); if (b) Join.show(b.dataset.w); };
  joinQ('#nw_one').onchange = e => { const pc = e.target.dataset.part && e.target.closest('[data-seat],#nw_one'); if (pc) return Join.desk({ ...(pc.dataset.seat ? { seat: pc.dataset.seat } : {}), parts: [...pc.querySelectorAll('[data-part]')].filter(x => x.checked && (pc.dataset.seat || !x.closest('[data-seat]'))).map(x => x.dataset.part) });
    if (e.target.id === 'only_on') { const on = e.target.checked; if (on) askYesNo('Ask for the code from now on?\n\nPhones that are connected now must scan the code again. Do this before the service, not during it.').then(y => y ? Join.load({ only: true }) : (e.target.checked = false)); else Join.load({ only: false }); } if (e.target.id === 'li_on') Join.light({ on: e.target.checked }); if (e.target.id === 'pc_on') Join.desk({ on: e.target.checked }); if (e.target.id === 'rm_on') Join.load({ on: e.target.checked }); if (e.target.id === 'ld_on') Join.load({ lead: e.target.checked }); if (e.target.id === 'md_on') Join.load({ md: e.target.checked }); if (e.target.id === 'md_band') Join.load({ band: e.target.checked }); if (e.target.id === 'md_keys') Join.load({ keys: e.target.checked }); if (e.target.id === 'md_own') Join.own(e.target.checked); if (e.target.id === 'md_voice') { asked = false; Join.load({ voice: e.target.checked }); } };
  joinQ('#nw_one').addEventListener('toggle', e => { if (e.target.id === 'own_d') ownOpen = e.target.open; }, true);
  joinQ('#nw_one').onclick = e => { if (e.target.dataset.out) Join.desk({ remove: e.target.dataset.out }); if (e.target.dataset.pass) Join.load({ out: e.target.dataset.pass }); if (e.target.id === 'only_new') askYesNo('Make a new code?\n\nEvery phone must scan it again.').then(y => y && Join.load({ newCode: true })); if (e.target.id === 'li_new') Join.light({ newPin: true }).then(() => Join.load()); if (e.target.id === 'pc_new') askYesNo('Make a new PIN?\n\nEvery computer that has joined must type the new one.').then(y => y && Join.desk({ newPin: true })); if (e.target.id === 'rm_new') Join.load({ newPin: true }); if (e.target.id === 'ld_new') Join.load({ newLeadPin: true }); if (e.target.id === 'md_new') Join.load({ newMdPin: true }); };
  btn.addEventListener('click', targets);
  for (const x of ['#rail [data-v="settings"]', '#st_tabs [data-t="nw"]', '#st_tabs [data-t="si"]']) document.querySelector(x).addEventListener('click', () => Join.load());
  // what the music director has called, over Live: only while there is something to say
  if (!AWAY) fetch('/api/remote/setup').then(r => r.json()).then(s => { if (!Object.hasOwn(set, 'pin')) set = s; }).catch(() => {});   // the QR codes in Live need to know whether there is a code
  const ml = document.querySelector('#mdl'), mt = document.querySelector('#mdl_t'), mx = document.querySelector('#mdl_x');
  // team messages in this window (v3.6.2): the chat is the first half of Messages. What is said also shows across the top of the window, in place of the tips, whatever tab is open; a click on it opens the chat
  const seg = document.createElement('div'), scr = document.createElement('div'), chat = document.createElement('div'), tmh = document.createElement('div'), head = document.querySelector('header'); let half = localStorage.gmsgh || 'team', asks = false;
  scr.id = 'mg_scr'; scr.append(...box.childNodes); chat.id = 'mg_team'; seg.id = 'mg_half'; seg.innerHTML = '<button data-h="team">Team chat</button><button data-h="scr">On screens</button>'; box.append(seg, chat, scr); chat.innerHTML = '<p class="m">Musicians, the music director and remotes. Nothing here shows on a screen.</p>'; tmh.id = 'tmh'; head.querySelector('.m').before(tmh);
  const halves = h => { if (h) localStorage.gmsgh = half = h; const team = asks && half === 'team'; seg.hidden = !asks; chat.hidden = !team; scr.hidden = team; seg.querySelectorAll('button').forEach(b => { const on = b.dataset.h === (team ? 'team' : 'scr'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); Team.look(); };
  seg.onclick = e => { const b = e.target.closest('button'); if (b) halves(b.dataset.h); }; rail.addEventListener('click', () => setTimeout(Team.look));
  const cnt = document.createElement('em'); cnt.id = 'mg_n'; cnt.dataset.raw = ''; cnt.hidden = true; btn.append(cnt);
  Team.start({ send: m => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; }, role: () => 'pc', songs: async l => (await post('/api/songs/named', { l })).l || [], openSong: s => preview(s.id, false), host: () => tmh, into: chat, sheet: c => { if (!c || document.documentElement.dataset.view === 'simple') return; if (box.hidden) btn.click(); halves('team'); }, changed: on => head.classList.toggle('talk', on), badge: n => { cnt.hidden = !n; const t = n > 9 ? '9+' : String(n); if (cnt.textContent !== t) cnt.textContent = t; } });
  window.MDLine = m => { if (asks !== !!m.asks) { asks = !!m.asks; document.documentElement.toggleAttribute('data-team', asks); halves(); } const own = !!(m.rise || m.loop || m.shift), sw = m.kept ? [] : m.swaps || []; ml.hidden = !m.call && !m.cued && !sw.length && !own; mx.hidden = !m.call && !sw.length && !own; mt.innerHTML = (m.rise ? `${I18N.t('Next part in {}').replace('{}', `<b>${esc(m.rise.key)}</b>`)} ` : m.shift ? `${I18N.t('Now in {}').replace('{}', `<b>${esc(m.song ? m.song.key : '')}</b>`)} ` : '') + (m.loop ? `↻ ${I18N.t('Repeating {}').replace('{}', `<b>${esc(m.loop.name)}</b>`)} ` : '') + (m.cued ? `${I18N.t('Next')}: <b>${Chords.esc(m.cued.name)}</b> ` : '') + (m.call ? `${I18N.t('MD')}: ` + Screens.callHtml({ ...m.call, was: '' }, 0, false) : '') + (sw.length ? ` ${I18N.t('Changed chords')}: ` + sw.map(x => `<b>${Chords.fmt(x.from)} → ${Chords.fmt(x.to)}</b>`).join(' ') : ''); };
  if (window.lastState) MDLine(window.lastState);   // it came before this file
  mx.onclick = () => post('/api/md', { chart: 1 });
  // Appearance (Settings > General)
  const ap = document.createElement('div'); ap.className = 'stc'; ap.style.marginBottom = '10px';
  ap.innerHTML = `<h4>Appearance</h4><label>Theme <select id="ap_t"><option value="system">Follow the system</option><option value="dark">Dark</option><option value="light">Light</option></select></label><p class="m" style="margin:8px 0 0">Screens stay black. On a musician’s phone, use the Light or Dark button to switch that phone.</p>`;
  document.querySelector('#st_ge').append(ap); // colour schemes as pictures: the light side and the dark side of each
  const mini = ([bg, p, b, t, m, a]) => `<span style="flex:1;display:flex;gap:3px;height:52px;padding:4px;background:${bg}"><i style="width:7px;background:${p};border:1px solid ${b}"></i><span style="flex:1;display:flex;flex-direction:column;gap:3px;padding:4px;background:${p};border:1px solid ${b};border-radius:3px"><i style="height:4px;width:75%;background:${t}"></i><i style="height:4px;width:55%;background:${m}"></i><i style="height:9px;width:45%;border-radius:3px;background:${a};margin-top:auto"></i></span></span>`;
  const looks = document.createElement('div'); looks.id = 'ap_looks'; looks.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin:0 0 10px';
  const drawLooks = () => { looks.innerHTML = window.LOOKS.map(l => `<button data-look-id="${l.id}" aria-pressed="${(localStorage.glook || '') === l.id}" style="height:auto;padding:6px;text-align:left;white-space:normal;background:none;color:var(--t);border:2px solid ${(localStorage.glook || '') === l.id ? 'var(--a)' : 'var(--b)'}"><span style="display:flex;border-radius:5px;overflow:hidden">${mini(l.light)}${mini(l.dark)}</span><b style="display:block;margin-top:5px">${l.name}</b><span class="m" style="font-size:11px">${l.note}</span></button>`).join(''); };
  looks.onclick = e => { const b = e.target.closest('button'); if (b) { window.setLook(b.dataset.lookId); drawLooks(); } };
  ap.querySelector('h4').after(looks); drawLooks();
  document.querySelector('#st_ge') && (ap.querySelector('#ap_t').value = localStorage.gtheme || 'system'); ap.querySelector('#ap_t').onchange = e => window.setTheme(e.target.value);
  // Help: quick fixes and answers (Settings > Help)
  const hp = document.querySelector('#st_hp'), qa = [
    ['Phones cannot connect', 'The Mac and the phone must be on the same Wi-Fi. When macOS asks, allow incoming connections for LAMP. Open Settings › Connections for the address and QR code.'],
    ['There is no Wi-Fi where we meet', 'Settings › Connections: under “No router?”, let the Mac make its own Wi-Fi.'],
    ['The phone remote says wrong PIN or switched off', 'Settings › Connections: choose Remote, tick it and read the PIN. Press New PIN if you need a fresh one.'],
    ['The music director’s phone does nothing', 'Settings › Connections: choose Music Director, tick it and scan the QR code. The MD’s PIN is not the same as the phone remote’s.'],
    ['Nothing appears on the projector', 'Open Screens, check the display is chosen and switched on, then try Reload LAMP below.'],
    ['A message will not go away', 'Press Clear under Messages, or use Clear messages below.'],
    ['Google Drive says needs your decision', 'Both this Mac and Drive changed. Settings › Account: choose which library to keep. A backup is made first.'],
    ['Google says the sign-in has expired', 'Settings › Account: sign in with Google again. LAMP keeps your library as it is.'],
    ['I deleted something by mistake', 'LAMP keeps a daily copy of the library. Use Open backups folder below and see “Your data” in the LAMP guide.'],
    ['Pictures or videos are missing on another laptop', 'Press Sync now under Settings › Account on both laptops. Media downloads after the library arrives.'],
    ['The screen looks wrong or frozen', 'Press Reload LAMP below (Cmd+R). Your library is not changed.']];
  hp.innerHTML = `<div class="stc" style="margin-bottom:10px"><h4>Quick fixes</h4><p><button class="hf" data-f="reload">Reload LAMP</button> <button class="hf" data-f="sync">Sync Google Drive now</button> <button class="hf" data-f="clear">Clear messages</button> <button class="hf" data-f="bk">Open backups folder</button></p><p class="m" id="hf_msg"></p></div>
    <div class="stc"><h4>Questions</h4>${qa.map(([q, a]) => `<details style="margin:6px 0"><summary>${q}</summary><p class="m" style="margin:6px 0 0">${a}</p></details>`).join('')}<p class="m">LAMP version <span id="hf_v"></span></p></div>`;
  hp.querySelectorAll('.hf').forEach(b => b.onclick = async () => {
    const f = b.dataset.f, say = t => { hp.querySelector('#hf_msg').textContent = t; };
    if (f === 'reload') Parts.reload();
    if (f === 'sync') { await drv('/sync', { pull: true }); say('Sync started. See Settings › Account.'); }
    if (f === 'clear') { await post('/api/msg', { text: '' }); say('Messages cleared.'); }
    if (f === 'bk') { await drv('/backups', {}); say('Opening the backups folder…'); }
  });
  fetch('/api/info').then(r => r.json()).then(i => { hp.querySelector('#hf_v').textContent = i.version; });
  // Google Drive sync card (Settings > Account)
  const gd = document.createElement('div'); gd.className = 'stc'; gd.style.marginBottom = '10px'; document.querySelector('#st_si').append(gd);
  const drv = async (p, o) => (await fetch('/api/drive' + p, o ? { method: 'POST', body: JSON.stringify(o) } : undefined)).json();
  let shown = '';
  // whose Google account this is: photo (or first letter), name and address
  const e = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'); gd.addEventListener('error', x => x.target.tagName === 'IMG' && x.target.remove(), true);   // a photo that does not load leaves the letter
  const face = u => { if (!u || !(u.name || u.email)) return ''; const l = e((u.name || u.email).trim()[0].toUpperCase());
    return `<div id="gd_who" data-raw style="display:flex;gap:12px;align-items:center;margin:2px 0 12px"><span style="position:relative;flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;background:var(--a);color:var(--p);display:grid;place-items:center;font-size:20px;font-weight:700">${l}${u.photo ? `<img alt="" referrerpolicy="no-referrer" src="${e(u.photo)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}</span><span style="min-width:0;overflow-wrap:anywhere"><b style="display:block;font-size:15px">${e(u.name || u.email)}</b>${u.name ? `<span class="m">${e(u.email)}</span>` : ''}</span></div>`; };
  const drawDrive = s => {
    const key = JSON.stringify([s.connected, s.user, s.state, s.msg, s.last, s.mode, s.notice]); if (key === shown && gd.contains(document.activeElement)) return; shown = key;
    const when = s.last ? ' · last checked ' + new Date(s.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const modeSel = `<p class="m" style="margin:6px 0"><label>Keep files in <select id="gd_mode"><option value="visible">A folder called “LAMP Sync” in My Drive</option><option value="hidden">Hidden, not shown in Drive</option></select></label></p>`;
    const btn = (id, t) => `<button id="${id}" style="margin-right:6px">${t}</button>`;
    gd.innerHTML = '<h4>Google Drive sync</h4>' + (!s.connected
      ? `<p class="m">Keeps songs, slides, Bibles, media and the service order the same on every laptop that signs in with the same Google account.${s.builtin ? '' : ' <b>Google sign-in is not set up in this copy of LAMP.</b>'}</p>
         ${s.builtin ? '<details style="margin:0 0 10px"><summary class="m">Options</summary>' + modeSel + '</details>' : modeSel}${btn('gd_go', s.builtin ? 'Sign in with Google' : 'Connect')}<span class="m" id="gd_msg">${e(s.msg || '')}</span>`
      : face(s.user) + `<p style="margin:4px 0"><b>${{ ok: 'Up to date', syncing: 'Syncing…', newer: 'Newer library on Drive', conflict: 'Needs your decision', error: 'Problem' }[s.state] || 'Connected'}</b></p><p class="m" style="margin:0 0 10px">${e((s.msg || '') + when)}</p>`
        + (s.notice ? `<p class="m" style="margin:0 0 8px;color:#e0a63a">${e(s.notice.text)}</p>` : '') + modeSel.replace('<p ', '<p id="gd_where" ') + (s.folderUrl ? `<p class="m" style="margin:0 0 10px"><a href="${e(s.folderUrl)}" target="_blank" rel="noopener">Open the LAMP Sync folder in Google Drive</a></p>` : '')
        + (s.state === 'conflict' ? btn('gd_push', 'Keep this Mac’s library') + btn('gd_pull', 'Use Google Drive’s library')
          : (s.state === 'newer' ? btn('gd_take', 'Use the newer library') : '') + btn('gd_now', 'Sync now')) + btn('gd_off', 'Disconnect'));
    const sel = gd.querySelector('#gd_mode'); if (sel) { sel.value = s.mode || 'hidden'; if (s.connected) sel.onchange = async () => { const r = await drv('/mode', { mode: sel.value }); if (r.error) { alert(r.error); sel.value = s.mode; } poll(); }; }
    const on = (id, fn) => { const e = gd.querySelector('#' + id); if (e) e.onclick = fn; };
    on('gd_go', async () => { const r = await drv('/connect', { clientId: (gd.querySelector('#gd_id') || {}).value, clientSecret: (gd.querySelector('#gd_sec') || {}).value, mode: gd.querySelector('#gd_mode').value }); gd.querySelector('#gd_msg').textContent = ' Finish signing in, in your browser.'; if (!r.opened && r.url) window.open(r.url); });
    on('gd_now', () => drv('/sync', { pull: true }).then(poll));
    on('gd_take', () => drv('/sync', { pull: true }).then(poll));
    on('gd_push', async () => await askYesNo('Replace the library on Google Drive with this Mac’s?') && drv('/sync', { force: 'push' }).then(poll));
    on('gd_pull', async () => await askYesNo('Replace this Mac’s library with the one on Google Drive? A backup is kept.') && drv('/sync', { force: 'pull' }).then(poll));
    on('gd_off', () => drv('/disconnect', {}).then(poll));
  };
  const poll = async () => {
    const s = await drv('').catch(() => null); if (!s) return;
    // a newer library is taken by itself while nobody is using this window and nothing is live
    if (s.state === 'newer' && !cur && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) drv('/sync', { pull: true });
    drawDrive(s);
  };
  poll(); setInterval(poll, 8000);
  document.querySelector('#st_tabs [data-t="si"]').addEventListener('click', poll);
  const ver = document.createElement('p'); ver.className = 'm'; ver.style.cssText = 'margin:0;align-self:center'; document.querySelector('#std .foot').prepend(ver);
  fetch('/api/info').then(r => r.json()).then(i => { ver.textContent = 'LAMP version ' + i.version; });
})();
