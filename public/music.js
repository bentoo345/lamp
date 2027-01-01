// The Music tab. Files play here, in the main window, through this computer's sound. A Spotify link plays in the person's own Spotify app (spotify.js on the server, Mac only),
// in full and under their own account; LAMP only shows its position and passes on the buttons. Without that app, and for other links, the link opens in its own app.
window.Music = (() => {
  const q = s => document.querySelector(s), list = () => allm.filter(m => m.scope === 'music'), post = (u, b) => api(u, { method: 'POST', body: JSON.stringify(b) });
  const SPOTIFY = /^(?:https:\/\/open\.spotify\.com\/|spotify:)(?:track|album|playlist|episode|show|artist)[/:]/, isSp = m => !!m && m.type === 'link' && SPOTIFY.test(m.file);
  const from = m => { if (m.type !== 'link') return 'Music file'; if (isSp(m)) return 'Spotify'; try { return new URL(m.file).hostname.replace(/^www\./, ''); } catch { return 'Link'; } };
  const say = t => { q('#mu_st').textContent = t; }, item = m => ({ t: 'track', id: m.id, title: m.name, sub: from(m) });
  let on = null, drag = false;   // on: what the player is showing
  const away = async id => { const r = await post('/api/music/open', { id }); if (r.error) toast(r.error, 1); };

  // ---- two players with the same buttons
  const au = new Audio(); au.loop = !!localStorage.gmloop; au.preload = 'auto';
  const file = {
    fading: 0,
    get playing() { return !au.paused; }, get time() { return au.currentTime; }, get length() { return isFinite(au.duration) ? au.duration : 0; }, title: '',
    still() { clearInterval(this.fading); this.fading = 0; au.volume = 1; },
    async open(m) { if (au.dataset.id !== String(m.id)) { au.dataset.id = m.id; au.src = '/media/' + m.file; } else if (au.ended) au.currentTime = 0; await this.play(); },
    play() { this.still(); return au.play().catch(e => { if (e.name !== 'AbortError') toast('This file cannot be played: ' + e.message, 1); }); },
    pause() { this.still(); au.pause(); }, seek(t) { au.currentTime = t; },
    fade() { if (this.fading || au.paused) return; const t0 = Date.now(), v0 = au.volume; this.fading = setInterval(() => { const x = (Date.now() - t0) / 4000; if (x < 1) au.volume = v0 * (1 - x) ** 1.5; else { this.pause(); bar(); } }, 50); },
    close() { this.still(); au.pause(); delete au.dataset.id; au.removeAttribute('src'); },
  };
  for (const e of ['timeupdate', 'pause', 'play', 'loadedmetadata', 'ended']) au.addEventListener(e, () => bar());
  au.addEventListener('error', () => { if (au.getAttribute('src')) { toast('This file cannot be played', 1); close(); } });
  let sp = {}, at = 0, asked = 0, busy = false;   // what Spotify last said, and when
  const hear = r => { if (r && 'app' in r) { sp = r.error ? { ...sp, app: true } : r; at = Date.now(); } if (r && r.error) toast(r.error, 1); bar(); return r; };
  const tellSp = async (what, more) => { busy = true; bar(); try { return hear(await post('/api/music/spotify', { do: what, id: on, ...more })); } catch { return null; } finally { busy = false; bar(); } };
  const spotify = {
    get fading() { return busy; }, get playing() { return sp.state === 'playing'; }, get length() { return sp.dur || 0; }, get time() { return Math.min(sp.dur || 0, (sp.pos || 0) + (this.playing ? (Date.now() - at) / 1000 : 0)); },
    get title() { return busy && !sp.state ? I18N.t('Opening Spotify…') : sp.name ? [sp.name, sp.artist].filter(Boolean).join(' · ') : ''; },
    async open(m) { sp = { app: true }; const r = await tellSp('play'); if (r && r.app === false) { on = null; draw(); away(m.id); } else if (!r || r.error) close(); },
    play: () => tellSp('resume'), pause: () => tellSp('pause'), seek: t => { sp.pos = t; at = Date.now(); return tellSp('seek', { to: t }); }, fade: () => tellSp('fade'),
    close() { if (this.playing) post('/api/music/spotify', { do: 'pause' }); sp = {}; },
  };
  const player = () => isSp(mById(on)) ? spotify : file;
  // Spotify is asked how it is getting on every two seconds, and only while the player shows it
  setInterval(async () => { if (!on || player() !== spotify) return; bar(); if (busy || Date.now() - asked < 2000) return; asked = Date.now(); const id = on, r = await api('/api/music/spotify').catch(() => null); if (r && !r.error && !busy && on === id) hear(r); }, 500);

  function bar() {
    q('#mub').hidden = !on; if (!on) return;
    const m = mById(on), p = player(), d = p.length; q('#mu_t').textContent = p.title || (m ? m.name : ''); q('#mu_play').textContent = p.playing ? '⏸\uFE0E' : '▶\uFE0E'; q('#mu_play').disabled = p === spotify && busy;
    q('#mu_loop').hidden = p === spotify; q('#mu_loop').classList.toggle('on', au.loop); q('#mu_fade').disabled = !p.playing || !!p.fading;
    if (!drag) q('#mu_at').value = d ? p.time / d * 1000 : 0; q('#mu_left').textContent = d ? Chords.left(Math.max(0, d - p.time) * 1000) : '';
  }
  function close() { if (on) player().close(); on = null; draw(); }
  async function play(id) {
    const m = mById(id); if (!m) return toast('That music is no longer in the library', 1);
    if (m.type === 'link' && !isSp(m)) return away(id);
    if (on && on !== id) player().close(); on = id; draw(); await player().open(m); bar();
  }
  q('#mu_play').onclick = () => { const p = player(); p.playing ? p.pause() : p.play(); }; q('#mu_x').onclick = close; q('#mu_fade').onclick = () => { player().fade(); bar(); };
  q('#mu_loop').onclick = () => { au.loop = !au.loop; localStorage.gmloop = au.loop ? 1 : ''; bar(); };
  q('#mu_at').oninput = () => { drag = true; }; q('#mu_at').onchange = e => { drag = false; const p = player(); if (p.length) p.seek(e.target.value / 1000 * p.length); };

  // ---- the list
  const playable = m => m.type !== 'link' || isSp(m);
  function draw() {
    setHtml(q('#mulist'), list().map(m => `<div class="row${on === m.id ? ' on' : ''}" data-id="${m.id}"><div><b>${E(m.name)}</b><small>${E(from(m))}</small></div><span>${playable(m) ? '<button data-a="play" title="Play">▶</button>' : ''}${m.type === 'link' ? '<button data-a="app" title="Open in its own app">↗</button>' : ''}<button data-a="add" title="Add to service">+</button><button data-a="more" title="More">⋯</button></span></div>`).join('') || '<p class="m">No music yet.</p>');
    if (on && !mById(on)) close(); bar();
  }
  async function remove(id) {
    const m = mById(id), back = Services.undo(); if (!m || !await askYesNo('Delete “' + m.name + '”? It stays in Recently deleted for 30 days.')) return;
    if (on === id) close(); await post('/api/media/delete', { ids: [id] }); svcKeep(s => !(s.t === 'track' && s.id === id)); await loadMedia(); renderLive(); back(1);
  }
  async function rename(id) {
    const m = mById(id), n = await ask('Rename', m.name); if (!n || !n.trim()) return;
    await api('/api/media/' + id, { method: 'PUT', body: JSON.stringify({ name: n.trim() }) }); svc.forEach(s => { if (s.t === 'track' && s.id === id) s.title = n.trim(); }); await loadMedia(); renderLive();
  }
  function menu(id, e) {
    const cm = $('#cm'), m = mById(id); e.preventDefault(); e.stopPropagation();
    cm.innerHTML = `${playable(m) ? '<button data-a="play">Play</button>' : ''}${m.type === 'link' ? '<button data-a="app">Open in its own app</button>' : ''}<button data-a="add">Add to service</button><button data-a="ren">Rename</button><button data-a="del" class="danger">${TRASH} Delete</button>`; cm.hidden = false;
    cm.style.left = Math.min(e.clientX, innerWidth - 210) + 'px'; cm.style.top = Math.min(e.clientY, innerHeight - 180) + 'px'; cm.onclick = ev => { const b = ev.target.closest('button'); cm.hidden = true; if (b) act(b.dataset.a, id, ev); };
  }
  const ACTS = { play, app: away, add: id => Services.add([item(mById(id))]), del: remove, ren: rename, more: menu }, act = (a, id, e) => ACTS[a](id, e);
  q('#mulist').onclick = e => { const r = e.target.closest('.row'); if (!r) return; const id = +r.dataset.id, b = e.target.closest('button'); if (b) act(b.dataset.a, id, e); else if (dbl('t' + id)) play(id); };
  q('#mulist').oncontextmenu = e => { const r = e.target.closest('.row'); if (r) menu(+r.dataset.id, e); };

  // ---- adding
  const AUD = /\.(mp3|m4a|aac|wav|flac|aiff?)$/i;
  async function add(files) {
    files = [...files]; const good = files.filter(f => AUD.test(f.name)); let n = 0;
    for (const f of good) { say('Adding ' + (++n) + ' of ' + good.length + '…'); const r = await fetch('/api/media?scope=music&name=' + encodeURIComponent(f.name), { method: 'POST', body: f }).then(r => r.json()).catch(e => ({ error: e.message })); if (r.error) { say(r.error); return loadMedia(); } }
    say(good.length < files.length ? 'Only MP3, M4A, AAC, WAV, FLAC and AIFF files can be added.' : ''); await loadMedia();
  }
  q('#mu_new').onclick = () => q('#mu_f').click(); q('#mu_f').onchange = async e => { await add(e.target.files); e.target.value = ''; };
  const v = q('#v_music'); v.ondragover = e => e.preventDefault(); v.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length) add(e.dataTransfer.files); };
  q('#mu_link').onclick = () => { q('#mu_u').value = q('#mu_n').value = ''; q('#mu_m').textContent = ''; q('#mud').showModal(); };
  q('#mu_ok').onclick = once(async () => {
    const name = q('#mu_n').value.trim(); if (!name) { q('#mu_m').textContent = 'Type a name, so that you can find it again.'; return q('#mu_n').focus(); }
    const r = await post('/api/music/link', { url: q('#mu_u').value, name }); if (r.error) { q('#mu_m').textContent = r.error; return; } await loadMedia(); q('#mud').close(); toast('Added “' + name + '”');
  });
  for (const id of ['#mu_u', '#mu_n']) q(id).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#mu_ok').click(); } };
  return { draw, play, item, stop() { if (on && player().playing) player().pause(); bar(); }, get playing() { return on && player().playing ? on : null; } };
})();
