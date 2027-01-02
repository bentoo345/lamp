// Screens column: added screens (thumbnails, editor, open / link / delete) and the metronome. Uses operator.html's helpers.
window.ScreensUI = (() => {
  let mode = 'song', isMain = false, mainCfg = null, phoneCfg = null, list = [], metro = null, draft = null, open = new Set(), bt = 0, taps = [], deck = false;
  const q = s => document.querySelector(s), box = q('#tiles'), dlgS = q('#scd'), frame = q('#sc_frame'), ov = q('#sc_ov');
  const save = async next => { const r = await api('/api/screens', { method: 'POST', body: JSON.stringify({ screens: next }) }); if (r.error) toast(r.error); };
  const stored = (k, d) => { try { return JSON.parse(localStorage[k]) || d; } catch { return d; } };
  let order = stored('gscr', []), names = stored('gnames', {});
  // ---- tiles: CSS order (not moving the elements) so thumbnails never reload while being rearranged
  const sizer = new ResizeObserver(es => es.forEach(e => e.target.firstChild.style.transform = `scale(${e.contentRect.width / 1280})`));
  const ids = () => [...box.children].map(t => t.dataset.id);
  const sorted = () => ids().sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  const arrange = () => { const o = sorted(); [...box.children].forEach(t => t.style.order = o.indexOf(t.dataset.id)); };
  function tiles() {
    q('#sc_who').hidden = !list.length;
    [...box.querySelectorAll('.tile[data-added]')].forEach(t => { if (!list.some(s => s.id === t.dataset.id)) t.remove(); });
    for (const s of list) {
      let t = box.querySelector(`[data-id="${s.id}"]`);
      if (!t) { box.insertAdjacentHTML('beforeend', `<div class="tile" data-added data-id="${s.id}"><h4><span></span><span class="acts"><button data-a="edit">Edit</button><button data-a="link" title="Link and QR code for another device">Link</button><button data-a="open">Open</button></span></h4><div class="scn"><iframe src="screen.html?preview=1&id=${s.id}" tabindex="-1"></iframe></div></div>`); t = box.lastElementChild; sizer.observe(t.querySelector('.scn')); }
      t.querySelector('h4>span').textContent = s.name;
      const b = t.querySelector('[data-a=open]'); b.textContent = open.has(s.id) ? 'Close' : 'Open'; b.classList.toggle('on', open.has(s.id));
    }
    for (const id of ['main', 'phones']) if (names[id]) q(`.tile[data-id=${id}] h4>span`).textContent = names[id];
    box.querySelectorAll('h4>span:first-child').forEach(x => x.title = 'Drag to rearrange · double-click to rename');
    arrange();
  }
  box.addEventListener('pointerdown', e => {
    const h = e.target.closest('h4'); if (!h || e.target.closest('button')) return;
    const id = h.parentNode.dataset.id, y0 = e.clientY; let moved = false;
    const move = ev => {
      if (!moved && Math.abs(ev.clientY - y0) < 6) return; moved = true;
      const o = sorted().filter(x => x !== id), mid = x => { const r = box.querySelector(`[data-id="${x}"]`).getBoundingClientRect(); return r.top + r.height / 2; };
      o.splice(o.filter(x => mid(x) < ev.clientY).length, 0, id); order = o; arrange();
    };
    const up = () => { removeEventListener('pointermove', move); if (moved) localStorage.gscr = JSON.stringify(order); };
    addEventListener('pointermove', move); addEventListener('pointerup', up, { once: true });
  });
  box.addEventListener('dblclick', async e => {
    const h = e.target.closest('h4>span:first-child'); if (!h) return; const id = h.closest('.tile').dataset.id;
    const n = await ask('Rename screen', h.textContent); if (!n || !n.trim()) return;
    if (id === 'main' || id === 'phones') { names[id] = n.trim(); localStorage.gnames = JSON.stringify(names); tiles(); }
    else save(list.map(s => s.id === id ? { ...s, name: n.trim() } : s));
  });
  const linkOf = id => url() ? Join.coded(url() + '/screen.html?id=' + id) : '';
  box.onclick = async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return; const id = b.closest('.tile').dataset.id, a = b.dataset.a;
    if (a === 'edit') return edit(id);
    if (a === 'link') { const u = linkOf(id); q('#qrurl').textContent = u || 'No network found. Connect to Wi-Fi, then restart LAMP.'; q('#qrimg').innerHTML = u ? await fetch('/api/qr?text=' + encodeURIComponent(u)).then(r => r.text()) : ''; return q('#qrd').showModal(); }
    if (!window.lamp) return window.open('/screen.html?id=' + id);
    (await lamp.toggleScreen(id)) ? open.add(id) : open.delete(id); tiles();
  };
  if (window.lamp && lamp.onScreenClosed) { lamp.onScreenClosed(id => { open.delete(id); tiles(); }); lamp.openScreens().then(a => { open = new Set(a); tiles(); }); }
  // ---- add
  const menu = q('#sc_menu');
  q('#sc_add').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; if (!menu.hidden) menu.scrollIntoView({ block: 'nearest' }); };
  addEventListener('click', () => menu.hidden = true);
  menu.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const p = Screens.PRESETS[b.dataset.p];
    let name = p.name, n = 2; while (list.some(s => s.name === name)) name = p.name + ' ' + n++;
    edit(null, Screens.clean({ ...p, name, id: 's' + Date.now().toString(36) }));
  };
  // ---- editor: the preview follows every change; items are dragged and resized on it
  const WHOLE = ['name', 'subs'];   // the same in both layouts
  const fields = () => [...dlgS.querySelectorAll('[data-k]')], LABEL = { words: 'Words / slide', next: 'Next slide', title: 'Title', key: 'Key', clock: 'Clock', metro: 'Beat dots', timer: 'Speaker’s timer' };
  // `lay()` is the layout being edited: the screen itself (songs) or its second layout for slides and media
  const lay = () => mode === 'pres' && draft.pres ? draft.pres : draft;
  const read = () => {
    const L = lay(); for (const f of fields()) (WHOLE.includes(f.dataset.k) ? draft : L)[f.dataset.k] = f.type === 'checkbox' ? f.checked : f.value;
    dlgS.querySelectorAll('[data-box]').forEach(f => L.boxes[f.dataset.box].on = f.checked); return draft = Screens.clean(draft);
  };
  const post = () => frame.contentWindow.postMessage({ draft, mode, main: isMain }, location.origin);
  const place = (el, b) => Object.assign(el.style, { left: b.x + '%', top: b.y + '%', width: b.w + '%', height: b.h + '%' });
  // overlay items are keyed by box name, or x0, x1… for labels and borders (drawn last, so they can be grabbed; a border is grabbed by its name tag)
  const item = k => k[0] === 'x' && k.length < 4 ? lay().extras[+k.slice(1)] : lay().boxes[k];
  const handles = () => {
    const L = lay(), all = [...Object.entries(L.boxes).filter(([k, b]) => b.on && !(isMain && (k === 'next' || k === 'metro' || k === 'timer'))).map(([k]) => [k, LABEL[k]]), ...L.extras.map((e, i) => ['x' + i, e.t === 'rect' ? 'Border' : 'Label', e.t === 'rect'])];
    ov.innerHTML = all.map(([k, n, r]) => `<div class="sbx${r ? ' xr' : ''}" data-b="${k}"><span>${n}</span><i></i></div>`).join('');
    for (const el of ov.children) place(el, item(el.dataset.b));
  };
  const rows = () => q('#sc_extras').innerHTML = lay().extras.map((e, i) => `<div data-i="${i}">${e.t === 'rect' ? `<span class="grow">Border, thickness</span><input type="number" data-x="line" min="1" max="20" value="${e.line}">` : `<input type="text" data-x="text" maxlength="80" value="${E(e.text)}">`}<input type="color" data-x="color" value="${e.color}"><button data-rm title="Remove">×</button></div>`).join('');
  const send = () => { read(); q('#sc_sizev').textContent = lay().size + '%'; handles(); post(); };
  ov.onpointerdown = e => {
    const el = e.target.closest('.sbx'); if (!el) return; e.preventDefault();
    const k = el.dataset.b, b0 = { ...item(k) }, size = e.target.tagName === 'I', r = ov.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const snap = (v, len) => { v = Math.round(v); return Math.abs(v + len / 2 - 50) < 1.5 ? 50 - len / 2 : v; };   // catches the centre line
    el.setPointerCapture(e.pointerId);
    el.onpointermove = ev => {
      const dx = (ev.clientX - x0) / r.width * 100, dy = (ev.clientY - y0) / r.height * 100;
      Object.assign(item(k), size ? { w: Math.min(100 - b0.x, Math.round(b0.w + dx)), h: Math.min(100 - b0.y, Math.round(b0.h + dy)) } : { x: snap(b0.x + dx, b0.w), y: snap(b0.y + dy, b0.h) });
      draft = Screens.clean(draft); place(el, item(k)); post();
    };
    el.onpointerup = () => el.onpointermove = el.onpointerup = null;
  };
  const fill = () => {
    const L = lay(); for (const f of fields()) f[f.type === 'checkbox' ? 'checked' : 'value'] = (WHOLE.includes(f.dataset.k) ? draft : L)[f.dataset.k];
    dlgS.querySelectorAll('[data-box]').forEach(f => f.checked = L.boxes[f.dataset.box].on); q('#sc_sizev').textContent = L.size + '%';
    q('#sc_split').checked = !!draft.pres; q('#sc_tabs').hidden = !draft.pres; q('#sc_tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    rows(); handles();
  };
  q('#sc_split').onchange = async e => {
    if (!e.target.checked && !await askYesNo('Remove the separate layout for slides and media?')) { e.target.checked = true; return; }
    read(); draft.pres = e.target.checked ? JSON.parse(JSON.stringify(draft)) : null; if (draft.pres && isMain) draft.pres.boxes.words = { on: true, x: 0, y: 0, w: 100, h: 100 };   // slides and media on the main screen fill it, as before
    mode = e.target.checked ? 'pres' : 'song'; draft = Screens.clean(draft); fill(); post();
  };
  q('#sc_tabs').onclick = e => { const m = e.target.dataset.m; if (!m) return; read(); mode = m; fill(); post(); };
  const addExtra = t => { read(); if (lay().extras.length >= 12) return toast('A layout can hold 12 labels and borders.'); lay().extras.push(t === 'rect' ? { t, x: 20, y: 30, w: 60, h: 40 } : { t, x: 35, y: 45, w: 30, h: 8 }); draft = Screens.clean(draft); fill(); post(); };
  q('#sc_addt').onclick = () => addExtra('text'); q('#sc_addr').onclick = () => addExtra('rect');
  q('#sc_extras').oninput = e => { const x = e.target.dataset.x; if (!x) return; lay().extras[+e.target.parentNode.dataset.i][x] = e.target.value; draft = Screens.clean(draft); post(); };
  q('#sc_extras').onclick = e => { if (!e.target.matches('[data-rm]')) return; lay().extras.splice(+e.target.parentNode.dataset.i, 1); fill(); post(); };
  const scaleBig = new ResizeObserver(es => es.forEach(e => frame.style.transform = `scale(${e.contentRect.width / 1280})`)); scaleBig.observe(q('#sc_view'));
  async function edit(id, fresh, main) {
    isMain = !!main; dlgS.classList.toggle('main', isMain);
    draft = Screens.clean(JSON.parse(JSON.stringify(fresh || list.find(s => s.id === id))));
    const fonts = await api('/api/fonts'), fn = fonts.map(x => x.family || x.name || x);
    for (const n of ['Inter', 'Plus Jakarta Sans', 'Roboto', 'Geist', 'JetBrains Mono']) if (!fn.includes(n)) fn.push(n);
    if (draft.font && !fn.includes(draft.font)) fn.push(draft.font);
    q('[data-k=font]').innerHTML = '<option value="">Standard (Inter)</option>' + fn.map(n => `<option value="${E(n)}">${E(n)}</option>`).join('');
    mode = deck && !draft.pres ? 'pres' : 'song'; fill(); q('#sc_title').textContent = isMain ? 'Main screen' : fresh ? 'New screen' : 'Edit screen'; q('#sc_del').hidden = !!fresh;
    frame.src = 'screen.html?preview=1&edit=1'; dlgS.showModal();
  }
  q('#mse').onclick = () => edit('main', Screens.clean(JSON.parse(JSON.stringify(mainCfg || Screens.PRESETS.audience))), true);
  addEventListener('message', e => { if (e.source === frame.contentWindow && e.data && e.data.screenReady) post(); });
  dlgS.oninput = e => { if (!e.target.closest('#sc_extras') && e.target.id !== 'sc_split') send(); }; dlgS.addEventListener('close', () => frame.src = 'about:blank');
  q('#sc_reset').onclick = () => { const p = Screens.clean(Screens.PRESETS[draft.type]).boxes, L = lay(); for (const k in p) L.boxes[k] = { ...p[k], on: L.boxes[k].on }; handles(); post(); };
  q('#sc_cancel').onclick = () => dlgS.close();
  q('#sc_save').onclick = async () => {
    if (isMain) { const r = await api('/api/main', { method: 'POST', body: JSON.stringify(read()) }); if (r.error) toast(r.error); return dlgS.close(); }
    const s = read(), i = list.findIndex(x => x.id === s.id); await save(i < 0 ? [...list, s] : list.map(x => x.id === s.id ? s : x)); dlgS.close(); };
  q('#sc_del').onclick = async () => {
    if (!await askYesNo('Delete the screen “' + draft.name + '”?')) return;
    const id = draft.id; await save(list.filter(s => s.id !== id)); if (window.lamp && lamp.closeScreen) lamp.closeScreen(id); open.delete(id); dlgS.close();
  };
  // ---- what each screen shows, side by side: the words in one language for the room and in another next door, no background on the livestream, and so on
  const COLS = { words: ['Words', s => s.boxes.words], next: ['Next slide', s => s.boxes.next], media: ['Backgrounds', s => s], videos: ['Videos and pictures', s => s], black: ['Goes black', s => s], subs: ['Subtitles', s => s] };
  function who() {
    const lang = s => `<select data-l aria-label="Language of the songs"${s.chords ? ' disabled title="Chords are written over the original"' : ''}><option value="">As on the main screen</option><option value="orig">The original</option>${TRL.map(([v, t]) => `<option value="${v}" data-raw>${t}</option>`).join('')}</select>`;
    q('#sw_t').innerHTML = `<tr><th></th>${Object.values(COLS).map(c => `<th>${c[0]}</th>`).join('')}<th>Language</th></tr>` + list.map(s => `<tr data-id="${s.id}"><th data-raw>${E(s.name)}</th>${Object.entries(COLS).map(([k, [n, at]]) => { const o = at(s); return `<td><input type="checkbox" data-c="${k}" aria-label="${n}"${(k in s ? o[k] : o.on) ? ' checked' : ''}></td>`; }).join('')}<td>${lang(s)}</td></tr>`).join('');
    list.forEach(s => { q(`#sw_t [data-id="${s.id}"] [data-l]`).value = s.lang || ''; });
  }
  q('#sc_who').onclick = () => { who(); q('#swd').showModal(); };
  q('#sw_t').onchange = e => {
    const id = e.target.closest('tr').dataset.id, k = e.target.dataset.c, on = e.target.checked, v = e.target.value;
    save(list.map(s => { if (s.id !== id) return s; const n = JSON.parse(JSON.stringify(s)); if (!k) n.lang = v; else for (const x of [n, n.pres]) if (x) { if (k in x) x[k] = on; else x.boxes[k].on = on; } return n; }));   // also in its second layout, for slides
  };
  // ---- what the musicians' phones show
  const dlgP = q('#phd'), pf = q('#ph_frame'), phs = () => [...dlgP.querySelectorAll('[data-ph]')];
  const picked = () => Object.fromEntries(phs().map(f => [f.dataset.ph, f.checked]));
  const postPh = () => pf.contentWindow.postMessage({ phone: picked() }, location.origin);
  q('#phe').onclick = () => { const c = Screens.phone(phoneCfg); phs().forEach(f => f.checked = c[f.dataset.ph]); pf.src = 'stage.html?preview=1'; dlgP.showModal(); };
  addEventListener('message', e => { if (e.source === pf.contentWindow && e.data && e.data.phoneReady) postPh(); });
  dlgP.oninput = postPh; dlgP.addEventListener('close', () => pf.src = 'about:blank');
  q('#ph_cancel').onclick = () => dlgP.close();
  q('#ph_save').onclick = async () => { const r = await api('/api/phone', { method: 'POST', body: JSON.stringify(picked()) }); if (r.error) return toast(r.error); dlgP.close(); };
  // ---- metronome (state lives on the server so every screen beats together)
  const bpm = q('#mt_bpm'), dots = q('#mt_dots');
  let snd = null, ac = null;   // the click on this computer's own speakers (Settings > General)
  const hear = on => { localStorage.gclick = on ? 1 : ''; if (on) { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } pump(); };
  const pump = Screens.clicks(() => ac && localStorage.gclick && metro && { ac, m: metro, now: Date.now(), snd });
  addEventListener('pointerdown', () => { if (localStorage.gclick) { if (!ac) hear(true); else if (ac.state === 'suspended') ac.resume(); } }, true);   // sound may only start after a click
  function tick() {
    pump();
    clearTimeout(bt); if (!metro || !metro.on) { [...dots.children].forEach(d => d.className = ''); return; }
    const b = Screens.beat(metro, Date.now() + 4);
    [...dots.children].forEach((d, i) => d.className = i === b.i ? (b.accent ? 'on a' : 'on') : '');
    bt = setTimeout(tick, b.wait + 2);
  }
  const set = o => go({ metro: o });
  q('#mt_on').onclick = () => set({ on: !metro.armed });
  q('#mt_down').onclick = () => set({ bpm: metro.bpm - 1 });
  q('#mt_up').onclick = () => set({ bpm: metro.bpm + 1 });
  bpm.onchange = () => set({ bpm: bpm.value }); bpm.onkeydown = e => { if (e.key === 'Enter') bpm.blur(); };
  q('#mt_sig').onchange = e => set({ sig: e.target.value });
  q('#mt_tap').onclick = () => {
    const now = Date.now(); if (now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now); taps = taps.slice(-6);
    if (taps.length > 1) set({ bpm: Math.round(60000 * (taps.length - 1) / (now - taps[0])), on: true });
  };
  function state(m) {
    deck = !!(m.pres || m.media); phoneCfg = m.phone; mainCfg = m.main; list = (m.screens || []).map(Screens.clean); metro = m.metro; snd = m.gen && m.gen.click; tiles();
    if (!metro) return;
    if (document.activeElement !== bpm) bpm.value = metro.ready ? metro.bpm : '';
    const sg = q('#mt_sig'), cs = metro.ready ? metro.sig : '';
    if (sg.dataset.v !== cs) { sg.dataset.v = cs; sg.innerHTML = [...new Set(['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8', cs])].filter(Boolean).map(x => `<option>${E(x)}</option>`).join(''); sg.value = cs; }
    sg.hidden = !metro.ready; q('#mt_on').textContent = metro.ready ? (metro.armed ? 'Stop' : 'Start') : metro.armed ? 'Turn off' : 'Turn on';   // without a beat there is nothing to stop: it is set for the next song q('#mt_on').classList.toggle('on', !!(metro.armed && metro.ready));
    for (const x of ['#mt_down', '#mt_up', '#mt_tap', '#mt_bpm']) q(x).disabled = !metro.ready;
    q('#mt_note').textContent = metro.ready ? '' : m.song ? 'This song needs a tempo and time signature: add them in Edit → Details.' : metro.armed ? 'Starts with a song that has a tempo and time signature.' : 'Off for every song until you turn it on.';
    if (dots.children.length !== (metro.ready ? metro.beats : 0)) dots.innerHTML = metro.ready ? '<i></i>'.repeat(metro.beats) : '';
    tick();
  }
  // which screens would show the live slide (`now`) or the one after it (`next`); `black` ones go dark on Black
  const shows = () => {
    const mb = (mainCfg && mainCfg.boxes) || {}, nm = id => names[id] || (id === 'main' ? 'Main screen' : 'Phones');
    const all = { main: { id: 'main', name: nm('main'), now: !mb.words || mb.words.on !== false, next: !!(mb.next && mb.next.on), black: true },
      phones: { id: 'phones', name: nm('phones'), now: true, next: !!(phoneCfg && phoneCfg.next), black: false } };
    for (const s of list) { const b = s.boxes || {}; all[s.id] = { id: s.id, name: s.name, now: s.type !== 'blank' && !!(b.words && b.words.on), next: s.type !== 'blank' && !!(b.next && b.next.on), black: s.black !== false }; }
    return sorted().map(id => all[id]).filter(Boolean);
  };
  return { state, shows, hear };
})();
