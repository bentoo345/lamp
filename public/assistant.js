// The in-app assistant (v0.14): a chat panel (rail, Ask) and its Settings, AI controls.
// The conversation runs here: each step goes to /api/gemini/chat; the model's tool calls run either on the server
// (/api/gemini/tool: songs, Bible, screens) or here (the service order and backgrounds, which live in this page).
// Uses the operator page's own globals: svc, svcAt, svcT, renderLive, toast, putAsset, loadMedia, load, loadPres, mById, pres, songs, cur, ttl, openSettings, $, $$.
(() => {
  const A = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => A(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  let hist = [], busy = false, cfg = null, webOk = false;   // webOk: the licence reminder is shown once per session

  document.head.insertAdjacentHTML('beforeend', `<style>
#asst{position:fixed;right:0;top:0;bottom:0;width:min(410px,100vw);z-index:60;background:var(--p);border-left:1px solid var(--b);display:flex;flex-direction:column;box-shadow:-10px 0 30px #0008}#asst[hidden]{display:none}
#asst .ah{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--b)}#asst .ah b{flex:1;font-size:14px}
#as_log{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:9px;user-select:text}
.am{max-width:93%;padding:8px 11px;border-radius:10px;line-height:1.45;font-size:13.5px;background:var(--bg);border:1px solid var(--b)}.am.u{align-self:flex-end;background:#3b3524;border-color:#5a4d2a}.am.e{color:#ff8a6a}
.am code{background:#0006;padding:0 4px;border-radius:4px}.ac{font-size:11.5px;color:var(--m);padding-left:4px}.ac.bad{color:#ff8a6a}
.asug{display:flex;flex-direction:column;gap:6px}.asug button{text-align:left;font-size:12.5px}
#asst .af{border-top:1px solid var(--b);padding:10px 12px}#asst .afi{display:flex;gap:8px;align-items:flex-end}#as_in{flex:1;resize:none;height:44px;max-height:120px;border-radius:8px;border:1px solid var(--b);background:var(--bg);color:var(--t);padding:8px 10px;font:inherit}
#asst .an{font-size:11px;color:var(--m);margin-top:6px}
</style>`);
  document.body.insertAdjacentHTML('beforeend', `<aside id="asst" hidden>
<div class="ah"><b>LAMP AI</b><button id="as_new" title="Start a new conversation">New chat</button><button id="as_x" title="Close">✕</button></div>
<div id="as_log"></div>
<div class="af"><div class="afi"><textarea id="as_in" placeholder="Ask how something works, or ask for a job…" rows="1"></textarea><button class="on" id="as_go">Send</button></div><div class="an" id="as_note">Answers can be wrong: check before a service.</div></div></aside>`);
  $('#rail .bot').insertAdjacentHTML('beforebegin', '<button id="ask_btn"><i><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11C7 11 11 7 12 1z"/></svg></i>AI</button>');

  const log = $('#as_log'), say = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const SUG = ['How do I put a song on the projector?', 'How do musicians’ phones show chords?', 'Add three songs about grace to the service', 'Make a calm dark blue background'];
  function intro() {
    log.innerHTML = ''; say('am', 'Hello. I can explain how LAMP works, and build things for you: add songs to the service order, rearrange it, write a welcome slideshow, or design a background.');
    const s = say('asug', SUG.map(t => `<button>${A(t)}</button>`).join('')); s.onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };
  }
  async function open() {
    $('#asst').hidden = false; $('#ask_btn').classList.add('on'); $('#as_in').focus();
    try { cfg = await fetch('/api/gemini').then(r => r.json()); } catch { cfg = null; }
    noteUpdate();
    if (!log.children.length) intro();
    let lm = null; try { lm = await fetch('/api/llm').then(r => r.json()); } catch {}
    if (cfg && !cfg.hasKey && !(lm && lm.model) && !log.querySelector('.nokey')) { const d = say('am e nokey', 'The assistant needs a free Gemini key or a local model first. <button id="as_set">Open Settings › AI</button>'); d.querySelector('button').onclick = () => { openSettings(); $('#st_tabs button[data-t="ai"]').click(); }; }
  }
  async function noteUpdate() {
    let u = null, l = null; try { u = await fetch('/api/gemini/usage').then(r => r.json()); l = await fetch('/api/llm').then(r => r.json()); } catch {}
    const local = l && l.prefer === 'local' && l.model, gem = u && cfg && cfg.hasKey;
    $('#as_note').textContent = 'Answers can be wrong: check before a service.' + (local ? ' · local ' + l.model : u ? ' · ' + u.model + ' · ' + u.total + ' request' + (u.total === 1 ? '' : 's') + ' today' : '');
  }
  const close = () => { $('#asst').hidden = true; $('#ask_btn').classList.remove('on'); };
  window.askToggle = () => $('#asst').hidden ? open() : close();
  $('#ask_btn').onclick = window.askToggle; $('#as_x').onclick = close;
  $('#as_new').onclick = () => { if (busy) return; hist = []; intro(); };

  // ---- tools that run in this page
  const kindName = t => t === 'pres' ? 'presentation' : t;
  const rows = () => svc.map((s, i) => ({ position: i + 1, type: kindName(svcT(s)), id: s.id, title: s.title }));
  const keepAt = fn => { const was = svcAt >= 0 ? svc[svcAt] : null; fn(); svcAt = was ? svc.indexOf(was) : -1; renderLive(); };   // the current item stays current wherever it moves
  const ok = r => ({ result: r }), bad = m => ({ error: m });
  async function svcTool(name, a) {
    if (name === 'service_get') return ok({ items: rows(), current: svcAt >= 0 ? svcAt + 1 : null });
    if (name === 'service_add') {
      let it;
      if (a.type === 'song') { const s = await fetch('/api/songs/' + (+a.id || 0)).then(r => r.json()); if (!s.id) return bad('No song with id ' + a.id); it = { t: 'song', id: s.id, title: s.title, key: s.key }; }
      else if (a.type === 'presentation') { const p = await fetch('/api/pres/' + (+a.id || 0)).then(r => r.json()); if (!p.id) return bad('No presentation with id ' + a.id); it = { t: 'pres', id: p.id, title: p.title, sub: 'Presentation' }; }
      else if (a.type === 'media') { const m = mById(+a.id); if (!m) return bad('No media item with id ' + a.id); it = { t: 'media', id: m.id, title: m.name, sub: m.type === 'video' ? 'Video' : 'Image' }; }
      else return bad('type must be song, presentation or media');
      const at = a.position >= 1 && a.position <= svc.length ? Math.round(a.position) - 1 : svc.length;
      keepAt(() => svc.splice(at, 0, it)); toast('Added “' + it.title + '” to the service');
      return ok({ added: it.title, position: at + 1, items: svc.length });
    }
    const n = svc.length;
    if (name === 'service_move') {
      const f = Math.round(a.from) - 1, t = Math.round(a.to) - 1;
      if (!(f >= 0 && f < n && t >= 0 && t < n)) return bad('Positions must be between 1 and ' + n + '.');
      keepAt(() => svc.splice(t, 0, svc.splice(f, 1)[0])); return ok({ moved: svc[t].title, to: t + 1 });
    }
    if (name === 'service_remove') {
      const i = Math.round(a.position) - 1; if (!(i >= 0 && i < n)) return bad('Position must be between 1 and ' + n + '.');
      const gone = svc[i]; keepAt(() => svc.splice(i, 1)); return ok({ removed: gone.title });
    }
    if (name === 'service_clear') { if (!n) return ok({ cleared: 0 }); if (!confirm('Let the assistant empty the service order (' + n + ' items)?')) return bad('The operator said no.'); svc = []; svcAt = -1; renderLive(); return ok({ cleared: n }); }
    return bad('Unknown tool ' + name);
  }
  async function mkBg(a) {   // SVG from the model -> 1920x1080 PNG -> the Backgrounds tab
    let svg = String(a.svg || ''); if (!/xmlns\s*=/.test(svg.slice(0, 400))) svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');   // an SVG picture needs its namespace
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml'), r = doc.documentElement;
    if (doc.querySelector('parsererror') || r.nodeName.toLowerCase() !== 'svg') return bad('That was not valid SVG. Send the complete <svg>…</svg>.');
    if (doc.querySelector('script,foreignObject,image,use,a,style') || /(https?:|data:|@import|javascript:)/i.test(svg.replace(/xmlns(:\w+)?\s*=\s*"[^"]*"/g, ''))) return bad('Backgrounds may not contain scripts, links or outside pictures. Use only shapes and gradients.');
    r.setAttribute('width', 1920); r.setAttribute('height', 1080); if (!r.getAttribute('viewBox')) r.setAttribute('viewBox', '0 0 1920 1080');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(r)], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; c.getContext('2d').drawImage(img, 0, 0, 1920, 1080);
      const png = await new Promise(res => c.toBlob(res, 'image/png')), nm = String(a.name || 'AI background').replace(/[^\w \-]/g, '').trim().slice(0, 40) || 'AI background';
      const id = await putAsset(png, nm + '.png', 'bg'); await loadMedia(); toast('Added background “' + nm + '”'); return ok({ added: nm, id });
    } catch (e) { return bad('The picture could not be drawn: ' + (e.message || e)); } finally { URL.revokeObjectURL(url); }
  }
  const LABEL = { lamp_search_songs: 'Searching songs', lamp_get_song: 'Reading a song', lamp_list: 'Looking in the library', lamp_bible: 'Looking up the Bible', lamp_go_live: 'Sending it live', lamp_slide: 'Moving slides', lamp_display: 'Changing the screens', lamp_video: 'Controlling the video', lamp_save_song: 'Saving a song', lamp_transpose_song: 'Changing the key', lamp_create_presentation: 'Making a presentation', lamp_status: 'Checking what is live', web_add_song: 'Finding the song on the web and saving it', web_import_song: 'Reading the page and saving the song', service_get: 'Reading the service', service_add: 'Adding to the service', service_move: 'Rearranging the service', service_remove: 'Removing from the service', service_clear: 'Clearing the service', make_background: 'Drawing a background' };
  async function runTool(fc) {
    const chip = say('ac', '… ' + A(LABEL[fc.name] || fc.name)); let res;
    try {
      const a = fc.args || {};
      if (fc.name.startsWith('service_')) res = await svcTool(fc.name, a);
      else if (fc.name === 'make_background') res = await mkBg(a);
      else if (/^web_(add|import)_song$/.test(fc.name) && !webOk && !(webOk = confirm('Add songs from the web?\n\nLyrics and chords are usually copyrighted. Use this for songs your church licence (for example CCLI) covers, and for public-domain hymns. You can check each song in the library afterwards.\n\nContinue?'))) res = bad('The operator chose not to add songs from the web.');
      else if (/^lamp_(save|transpose)_song$/.test(fc.name) && a.id && !confirm('Let the assistant change “' + ((songs.find(s => s.id === +a.id) || {}).title || 'song ' + a.id) + '”?')) res = bad('The operator said no.');
      else { res = await post('/api/gemini/tool', { name: fc.name, args: a }); if (res.result && /save_song|transpose_song|create_presentation|web_(add|import)_song/.test(fc.name)) { load(); loadPres(); } }
    } catch (e) { res = bad(String(e.message || e)); }
    chip.textContent = (res.error ? '✗ ' : '✓ ') + (LABEL[fc.name] || fc.name) + (res.error ? ': ' + res.error : ''); chip.classList.toggle('bad', !!res.error);
    return res;
  }
  const ctx = () => { try { return 'Live: ' + (cur ? ttl(cur) : 'nothing') + '. The service order has ' + svc.length + ' item(s).'; } catch { return ''; } };

  async function ask(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    const s = log.querySelector('.asug'); if (s) s.remove();
    say('am u', md(text)); hist.push({ role: 'user', parts: [{ text }] }); busy = true; $('#as_go').disabled = true;
    let prov = null;   // the engine that started this job finishes it
    const wait = say('ac', '… thinking'); let sec = 0; const tick = setInterval(() => { wait.textContent = '… thinking ' + (++sec) + ' s' + (sec > 20 ? ' (Google is slow right now)' : ''); }, 1000);
    try {
      for (let step = 0; step < 8; step++) {
        const r = await post('/api/gemini/chat', { contents: hist, ctx: ctx(), provider: prov });
        if (r.error) { say('am e', A(r.error)); if (step === 0) hist.pop(); else hist.push({ role: 'model', parts: [{ text: '(I could not finish that.)' }] }); return; }
        if (r.provider) prov = r.provider;
        if (r.note) say('ac', A(r.note));
        if (r.provider === 'local' && step === 0) say('ac', 'Local model ' + A(r.model || '') + (r.ms ? ', ' + (r.ms / 1000).toFixed(0) + ' s' : ''));
        hist.push(r.content);   // kept exactly as Google sent it (thought signatures)
        const parts = r.content.parts || [], txt = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
        if (txt) say('am', md(txt));
        const calls = parts.filter(p => p.functionCall).map(p => p.functionCall);
        if (!calls.length) return;
        const out = []; for (const fc of calls) out.push({ functionResponse: { name: fc.name, response: await runTool(fc) } });
        hist.push({ role: 'user', parts: out });
      }
      say('am e', 'That took too many steps. Try again with a smaller request.'); hist.push({ role: 'model', parts: [{ text: '(Stopped: too many steps.)' }] });
    } catch (e) { say('am e', 'Something went wrong: ' + A(e.message || e)); hist.pop(); }
    finally { noteUpdate(); clearInterval(tick); wait.remove(); busy = false; $('#as_go').disabled = false; $('#as_in').focus(); log.scrollTop = log.scrollHeight; if (hist.length > 80) hist = hist.slice(-60); }
  }
  const send = () => { const t = $('#as_in').value; $('#as_in').value = ''; ask(t); };
  $('#as_go').onclick = send;
  $('#as_in').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
  window.askSend = ask;


  // ---- usage panel
  const N = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n), clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const left = t => { const s = Math.ceil((t - Date.now()) / 1000); return s < 90 ? s + ' s' : s < 5400 ? Math.ceil(s / 60) + ' min' : 'until ' + clock(t); };
  const limTxt = l => l ? [l.min != null ? l.min + '/min' : '', l.day != null ? l.day + '/day' : ''].filter(Boolean).join(' · ') : '–';
  async function gmUsage() {
    const el = $('#gm_use'); let u; try { u = await fetch('/api/gemini/usage').then(r => r.json()); } catch { el.textContent = 'Could not reach LAMP.'; return null; }
    const rows = Object.entries(u.models).sort((a, b) => b[1].req - a[1].req);
    const status = m => m.paused ? (m.paused.kind === 'none' ? 'No free allowance' : 'Back ' + (m.paused.kind === 'day' ? left(m.paused.until) : 'in ' + left(m.paused.until))) : 'Available';
    el.innerHTML = `<div><b>${u.total}</b> request${u.total === 1 ? '' : 's'} today, <b>${u.lastMinute}</b> in the last minute. Daily limits reset at <b>${clock(u.resetsAt)}</b> your time.</div>` +
      (rows.length ? `<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:12px"><tr style="color:var(--m);text-align:left"><th>Model</th><th>Today</th><th>Tokens in / out</th><th>Known limit</th><th>Now</th></tr>` +
        rows.map(([k, m]) => `<tr style="border-top:1px solid var(--b)"><td style="padding:4px 6px 4px 0">${A(k)}${k === u.model ? ' <span style="color:var(--a)">●</span>' : ''}</td><td>${m.req}${m.limited ? ' <span style="color:#ff8a6a">(' + m.limited + ' refused)</span>' : ''}</td><td>${N(m.tin)} / ${N(m.tout)}</td><td>${limTxt(m.limit)}</td><td>${status(m)}</td></tr>`).join('') + '</table>' : '<div style="margin-top:4px">Nothing sent yet today.</div>') +
      (u.last ? `<div style="margin-top:6px;font-size:12px;color:var(--m)">Last refusal: ${A(u.last.model)}, ${u.last.zero ? 'no free allowance for this model' : u.last.kind === 'day' ? 'daily limit' : 'per-minute limit'}, ${clock(u.last.at)}.</div>` : '');
    return u;
  }
  window.gmUsage = gmUsage;
  $('#gm_ur').onclick = gmUsage;
  $('#gm_u0').onclick = async () => { if (!confirm('Reset LAMP’s usage counters? This does not change Google’s own counts.')) return; await post('/api/gemini/usage', { reset: true }); gmUsage(); };

  // ---- Settings, AI: local model (Ollama)
  let lcTimer = null;
  async function lcShow() {
    let d; try { d = await fetch('/api/llm').then(r => r.json()); } catch { $('#lc_state').textContent = 'Could not reach LAMP.'; return; }
    const s = d.status, hw = s.hw || {}, sel = $('#lc_models'), rec = hw.recommended || 'qwen3:8b';
    $('#lc_prefer').value = d.prefer; if (!$('#lc_name').value) $('#lc_name').value = rec;
    const mac = hw.gb ? 'This Mac: ' + A(hw.chip || 'unknown chip') + ', ' + hw.gb + ' GB memory. Suggested model: <b>' + A(rec) + '</b>' + (hw.gb >= 12 ? ' (about 5 GB)' : ' (about 2.5 GB)') + '.' : '';
    if (!s.running) {
      $('#lc_state').innerHTML = '<b style="color:#ff8a6a">Ollama is not running.</b> If it is installed, press Start Ollama. If not: download it from ollama.com (the Mac app), open it once, then press Check again. ' + mac;
      sel.innerHTML = d.model ? `<option>${A(d.model)}</option>` : '<option value="">(no models found)</option>'; return;
    }
    const names = s.models.map(m => m.name), has = names.includes(d.model);
    $('#lc_state').innerHTML = '<b style="color:#5fd08a">Ollama ' + A(s.version) + ' is running.</b> ' + (names.length ? names.length + ' model' + (names.length === 1 ? '' : 's') + ' installed.' : 'No models yet: press Download.') + ' ' + mac + (d.model && !has ? ' <span style="color:#ff8a6a">The chosen model “' + A(d.model) + '” is not installed.</span>' : '');
    sel.innerHTML = names.length ? s.models.map(m => `<option value="${A(m.name)}">${A(m.name)} (${m.gb} GB)</option>`).join('') : '<option value="">(none installed)</option>'; if (has) sel.value = d.model;
  }
  async function lcPoll() {
    clearTimeout(lcTimer); let p; try { p = await fetch('/api/llm/pull').then(r => r.json()); } catch { return; }
    const el = $('#lc_prog'); if (!p.model) { el.textContent = ''; return; }
    if (p.error) { el.innerHTML = '<span style="color:#ff8a6a">' + A(p.error) + '</span>'; $('#lc_pull').disabled = false; return; }
    if (!p.done) { const pc = p.total ? Math.round(p.completed / p.total * 100) + '% (' + (p.completed / 1e9).toFixed(1) + ' of ' + (p.total / 1e9).toFixed(1) + ' GB)' : A(p.status); el.textContent = 'Downloading ' + p.model + ': ' + pc; $('#lc_pull').disabled = true; lcTimer = setTimeout(lcPoll, 1500); return; }
    $('#lc_pull').disabled = false; el.innerHTML = /success/.test(p.status) ? '<span style="color:#5fd08a">Downloaded ' + A(p.model) + '.</span> Press Use this model if it is not already chosen.' : ''; lcShow();
  }
  window.lcOpen = () => { lcShow(); lcPoll(); };
  $('#lc_check').onclick = lcShow;
  $('#lc_start').onclick = async () => { $('#lc_state').textContent = 'Starting Ollama…'; const r = await post('/api/llm/start', {}); if (r.error) { $('#lc_state').innerHTML = '<span style="color:#ff8a6a">' + A(r.error) + '</span>'; return; } for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 1500)); const d = await fetch('/api/llm').then(r => r.json()).catch(() => null); if (d && d.status.running) break; } lcShow(); };
  $('#lc_use').onclick = async () => { const m = $('#lc_models').value; if (!m) return; await post('/api/llm', { model: m }); $('#lc_prog').textContent = 'Using ' + m + '.'; lcShow(); };
  $('#lc_apple_row').hidden = !/Mac/.test(navigator.platform);
  $('#lc_apple').onclick = async () => { await post('/api/llm', { model: 'apple', prefer: 'local' }); $('#lc_prefer').value = 'local'; $('#lc_state').textContent = 'Using Apple’s model. Pick an Ollama model to switch back.'; };
  $('#lc_prefer').onchange = e => post('/api/llm', { prefer: e.target.value });
  $('#lc_pull').onclick = async () => { const m = $('#lc_name').value.trim(); if (!m) return; $('#lc_prog').textContent = 'Starting the download…'; const p = await post('/api/llm/pull', { model: m }); if (p.error && p.done) { $('#lc_prog').innerHTML = '<span style="color:#ff8a6a">' + A(p.error) + '</span>'; return; } lcPoll(); };

  // ---- Settings, AI: key, model, permission
  async function gmShow() {
    try { cfg = await fetch('/api/gemini').then(r => r.json()); } catch { cfg = null; }
    if (!cfg) { $('#gm_state').textContent = 'Could not reach LAMP.'; return; }
    $('#gm_state').innerHTML = cfg.hasKey ? '<b style="color:#5fd08a">Key saved</b> (ends …' + A(cfg.keyTail) + ') <button id="gm_rm">Remove key</button>' : 'No key yet.';
    if (cfg.hasKey) $('#gm_rm').onclick = async () => { if (!confirm('Remove the Gemini key from LAMP?')) return; cfg = await post('/api/gemini', { key: '' }); gmShow(); };
    $('#gm_live').checked = !!cfg.live;
    const sel = $('#gm_model'); if (![...sel.options].some(o => o.value === cfg.model)) sel.innerHTML = `<option>${A(cfg.model)}</option>`; sel.value = cfg.model;
  }
  window.gmOpen = () => { $('#gm_msg').textContent = ''; gmShow(); gmUsage(); lcOpen(); };
  $('#gm_save').onclick = async () => { const k = $('#gm_key').value.trim(); if (!k) return; cfg = await post('/api/gemini', { key: k }); $('#gm_key').value = ''; $('#gm_msg').textContent = 'Saved. Press Test to check it works.'; gmShow(); };
  $('#gm_test').onclick = async () => {
    $('#gm_msg').textContent = 'Testing…'; const r = await fetch('/api/gemini/models').then(r => r.json()).catch(() => ({ error: 'Could not reach LAMP.' }));
    if (r.error) { $('#gm_msg').innerHTML = '<span style="color:#ff8a6a">' + A(r.error) + '</span>'; return; }
    let m = r.model; if (!r.models.includes(m) && !/-latest$/.test(m)) { m = r.models[0]; await post('/api/gemini', { model: m }); }
    $('#gm_model').innerHTML = [...new Set([m, ...r.models])].map(x => `<option>${A(x)}</option>`).join(''); $('#gm_model').value = m;
    $('#gm_msg').innerHTML = '<span style="color:#5fd08a">The key works.</span> ' + r.models.length + ' models available; Google answered in ' + (r.ms / 1000).toFixed(1) + ' s.' + (r.suggested && r.suggested !== m ? ' The most generous free model is <b>' + A(r.suggested) + '</b>: <button id="gm_sug">Switch to it</button>' : '');
    if ($('#gm_sug')) $('#gm_sug').onclick = async () => { await post('/api/gemini', { model: r.suggested }); $('#gm_model').innerHTML = [...new Set([r.suggested, ...r.models])].map(x => `<option>${A(x)}</option>`).join(''); $('#gm_model').value = r.suggested; $('#gm_msg').textContent = 'Switched to ' + r.suggested + '.'; };
  };
  $('#gm_model').onchange = e => post('/api/gemini', { model: e.target.value });
  $('#gm_live').onchange = e => post('/api/gemini', { live: e.target.checked });
})();
