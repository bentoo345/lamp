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
  const rm = document.createElement('div');   // lives under Settings > Connections
  rm.className = 'stc'; rm.style.marginBottom = '10px';
  rm.innerHTML = `<h4>Phone remote</h4><label class="tgl" style="margin:0"><input type="checkbox" id="rm_on"><span><b>Let phones control the slides</b><em>A phone on the same network connects with a PIN.</em></span></label><div id="rm_info"></div>`;
  rm.style.margin = '10px 0 0'; document.querySelector('#nw_net').before(rm);
  const q = s => box.querySelector(s) || rm.querySelector(s);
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
  const remote = async o => {
    const r = o ? await post('/api/remote/setup', o) : await (await fetch('/api/remote/setup')).json();
    q('#rm_on').checked = r.on;
    if (!r.on) { q('#rm_info').textContent = ''; return; }
    const i = await (await fetch('/api/info')).json(), url = i.ips[0] ? `http://${i.ips[0]}:${i.port}/remote.html` : '';
    q('#rm_info').innerHTML = url ? `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--b);margin-top:12px;padding-top:12px"><img alt="QR code for the phone remote" style="width:128px;height:128px;background:#fff;border-radius:6px" src="/api/qr?text=${encodeURIComponent(url)}"><div style="flex:1;min-width:200px"><div class="m" style="font-size:12px">PIN</div><div style="font-size:28px;font-weight:700;letter-spacing:4px">${r.pin}</div><div class="m" style="font-size:12px;margin:6px 0 10px;overflow-wrap:anywhere;user-select:text">${url}</div><button id="rm_new">New PIN</button></div></div>` : '<p class="m">Connect this Mac to a network first.</p>';
    if (url) q('#rm_new').onclick = () => remote({ newPin: true });
  };
  q('#rm_on').onchange = e => remote({ on: e.target.checked });
  addEventListener('lamp-net', () => { if (q('#rm_on').checked) remote(); });   // the network changed: a new link and QR code
  btn.addEventListener('click', targets);
  for (const x of ['#rail [data-v="settings"]', '#st_tabs [data-t="nw"]', '#st_tabs [data-t="si"]']) document.querySelector(x).addEventListener('click', () => remote());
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
    ['The phone remote says wrong PIN or switched off', 'Settings › Connections: tick the phone remote and read the PIN. Press New PIN if you need a fresh one.'],
    ['Nothing appears on the projector', 'Open Screens, check the display is chosen and switched on, then try Reload LAMP below.'],
    ['A message will not go away', 'Press Clear under Messages, or use Clear messages below.'],
    ['Google Drive says needs your decision', 'Both this Mac and Drive changed. Settings › Account: choose which library to keep. A backup is made first.'],
    ['Google says the sign-in has expired', 'Settings › Account: sign in with Google again. LAMP keeps your library as it is.'],
    ['I deleted something by mistake', 'LAMP keeps a daily copy of the library. Use Open backups folder below and see “Restore” in the README.'],
    ['Pictures or videos are missing on another laptop', 'Press Sync now under Settings › Account on both laptops. Media downloads after the library arrives.'],
    ['The screen looks wrong or frozen', 'Press Reload LAMP below (Cmd+R). Your library is not changed.']];
  hp.innerHTML = `<div class="stc" style="margin-bottom:10px"><h4>Quick fixes</h4><p><button class="hf" data-f="reload">Reload LAMP</button> <button class="hf" data-f="sync">Sync Google Drive now</button> <button class="hf" data-f="clear">Clear messages</button> <button class="hf" data-f="bk">Open backups folder</button></p><p class="m" id="hf_msg"></p></div>
    <div class="stc"><h4>Questions</h4>${qa.map(([q, a]) => `<details style="margin:6px 0"><summary>${q}</summary><p class="m" style="margin:6px 0 0">${a}</p></details>`).join('')}<p class="m">LAMP version <span id="hf_v"></span></p></div>`;
  hp.querySelectorAll('.hf').forEach(b => b.onclick = async () => {
    const f = b.dataset.f, say = t => { hp.querySelector('#hf_msg').textContent = t; };
    if (f === 'reload') location.reload();
    if (f === 'sync') { await drv('/sync', { pull: true }); say('Sync started. See Settings › Account.'); }
    if (f === 'clear') { await post('/api/msg', { text: '' }); say('Messages cleared.'); }
    if (f === 'bk') { await drv('/backups', {}); say('Opening the backups folder…'); }
  });
  fetch('/api/info').then(r => r.json()).then(i => { hp.querySelector('#hf_v').textContent = i.version; });
  // Google Drive sync card (Settings > Account)
  const gd = document.createElement('div'); gd.className = 'stc'; gd.style.marginBottom = '10px'; document.querySelector('#st_si').append(gd);
  const drv = async (p, o) => (await fetch('/api/drive' + p, o ? { method: 'POST', body: JSON.stringify(o) } : undefined)).json();
  let lastSvc = null, shown = '';
  // whose Google account this is: photo (or first letter), name and address
  const face = u => { if (!u || !(u.name || u.email)) return ''; const e = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'), l = e((u.name || u.email).trim()[0].toUpperCase());
    return `<div id="gd_who" data-raw style="display:flex;gap:12px;align-items:center;margin:2px 0 12px"><span style="position:relative;flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;background:var(--a);color:var(--p);display:grid;place-items:center;font-size:20px;font-weight:700">${l}${u.photo ? `<img alt="" referrerpolicy="no-referrer" src="${e(u.photo)}" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}</span><span style="min-width:0;overflow-wrap:anywhere"><b style="display:block;font-size:15px">${e(u.name || u.email)}</b>${u.name ? `<span class="m">${e(u.email)}</span>` : ''}</span></div>`; };
  const drawDrive = s => {
    const key = JSON.stringify([s.connected, s.user, s.state, s.msg, s.last, s.mode, s.notice]); if (key === shown && gd.contains(document.activeElement)) return; shown = key;
    const when = s.last ? ' · last checked ' + new Date(s.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const modeSel = `<p class="m" style="margin:6px 0"><label>Keep files in <select id="gd_mode"><option value="visible">A folder called “LAMP Sync” in My Drive</option><option value="hidden">Hidden, not shown in Drive</option></select></label></p>`;
    const btn = (id, t) => `<button id="${id}" style="margin-right:6px">${t}</button>`;
    gd.innerHTML = '<h4>Google Drive sync</h4>' + (!s.connected
      ? `<p class="m">Keeps songs, slides, Bibles, media and the service order the same on every laptop that signs in with the same Google account.${s.builtin ? '' : ' <b>Google sign-in is not set up in this copy of LAMP.</b>'}</p>
         ${s.builtin ? '<details style="margin:0 0 10px"><summary class="m">Options</summary>' + modeSel + '</details>' : modeSel}${btn('gd_go', s.builtin ? 'Sign in with Google' : 'Connect')}<span class="m" id="gd_msg">${s.msg || ''}</span>`
      : face(s.user) + `<p style="margin:4px 0"><b>${{ ok: 'Up to date', syncing: 'Syncing…', newer: 'Newer library on Drive', conflict: 'Needs your decision', error: 'Problem' }[s.state] || 'Connected'}</b></p><p class="m" style="margin:0 0 10px">${(s.msg || '') + when}</p>`
        + (s.notice ? `<p class="m" style="margin:0 0 8px;color:#e0a63a">${s.notice.text}</p>` : '') + modeSel.replace('<p ', '<p id="gd_where" ') + (s.folderUrl ? `<p class="m" style="margin:0 0 10px"><a href="${s.folderUrl}" target="_blank" rel="noopener">Open the LAMP Sync folder in Google Drive</a></p>` : '')
        + (s.state === 'conflict' ? btn('gd_push', 'Keep this Mac’s library') + btn('gd_pull', 'Use Google Drive’s library')
          : (s.state === 'newer' ? btn('gd_take', 'Use the newer library') : '') + btn('gd_now', 'Sync now')) + btn('gd_off', 'Disconnect'));
    const sel = gd.querySelector('#gd_mode'); if (sel) { sel.value = s.mode || 'hidden'; if (s.connected) sel.onchange = async () => { const r = await drv('/mode', { mode: sel.value }); if (r.error) { alert(r.error); sel.value = s.mode; } poll(); }; }
    const on = (id, fn) => { const e = gd.querySelector('#' + id); if (e) e.onclick = fn; };
    on('gd_go', async () => { const r = await drv('/connect', { clientId: (gd.querySelector('#gd_id') || {}).value, clientSecret: (gd.querySelector('#gd_sec') || {}).value, mode: gd.querySelector('#gd_mode').value }); gd.querySelector('#gd_msg').textContent = ' Finish signing in, in your browser.'; if (!r.opened && r.url) window.open(r.url); });
    on('gd_now', () => drv('/sync', { pull: true }).then(poll));
    on('gd_take', async () => await askYesNo('Replace this Mac’s library with the newer one from Google Drive?') && drv('/sync', { force: 'pull' }).then(poll));
    on('gd_push', async () => await askYesNo('Replace the library on Google Drive with this Mac’s?') && drv('/sync', { force: 'push' }).then(poll));
    on('gd_pull', async () => await askYesNo('Replace this Mac’s library with the one on Google Drive? A backup is kept.') && drv('/sync', { force: 'pull' }).then(poll));
    on('gd_off', () => drv('/disconnect', {}).then(poll));
  };
  const poll = async () => {
    const s = await drv('').catch(() => null); if (!s) return;
    const svc = localStorage.gset || '[]';   // the service order lives in this page, so pass it on for syncing
    if (svc !== lastSvc) { lastSvc = svc; drv('/service', { service: JSON.parse(svc) }); }
    if (s.pulledAt > +(localStorage.gpulled || 0)) { localStorage.gpulled = s.pulledAt; localStorage.gset = JSON.stringify(s.service || []); localStorage.gsat = -1; location.reload(); return; }
    drawDrive(s);
  };
  poll(); setInterval(poll, 8000);
  document.querySelector('#st_tabs [data-t="si"]').addEventListener('click', poll);
  const ver = document.createElement('p'); ver.className = 'm'; ver.style.cssText = 'margin:0;align-self:center'; document.querySelector('#std .foot').prepend(ver);
  fetch('/api/info').then(r => r.json()).then(i => { ver.textContent = 'LAMP version ' + i.version; });
})();
