// A yes/no box drawn by the page itself
function askYesNo(text) {
  return new Promise(done => {
    const d = document.createElement('dialog'); d.style.cssText = 'max-width:420px;padding:18px;border-radius:12px;border:1px solid var(--b);background:var(--p);color:var(--t);white-space:pre-wrap';
    d.innerHTML = '<p></p><div style="display:flex;gap:8px;justify-content:flex-end"><button>Cancel</button><button>OK</button></div>';
    d.querySelector('p').textContent = text;
    const [no, yes] = d.querySelectorAll('button'), end = v => { d.remove(); done(v); };
    no.onclick = () => end(false); yes.onclick = () => end(true); d.oncancel = () => end(false);
    document.body.appendChild(d); d.showModal();
  });
}
// The assistant (AI in the left rail) and its Settings, AI controls. LAMP reads each request itself (commands.js), does it (assistant-do.js)
// and checks for problems (helpdesk.js). What it cannot read goes to a model, if one is set up: Gemini through /api/gemini/chat, whose tool calls run
// on the server (/api/gemini/tool) or here (lamp_command and backgrounds), or Apple's model, whose reading is only offered as buttons.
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
.am{max-width:93%;padding:8px 11px;border-radius:10px;line-height:1.45;font-size:13.5px;background:var(--bg);border:1px solid var(--b)}.am.u{align-self:flex-end;background:#3b3524;border-color:#5a4d2a}html[data-theme=light] .am.u{background:#fbefd2;border-color:#e3cd93}.am.e{color:var(--bad)}
.am code{background:#0006;padding:0 4px;border-radius:4px}.ac{font-size:11.5px;color:var(--m);padding-left:4px}.ac.bad{color:var(--bad)}
.asug{display:flex;flex-direction:column;gap:6px}.asug button{text-align:left;font-size:12.5px}
#asst .af{border-top:1px solid var(--b);padding:10px 12px}#asst .afi{display:flex;gap:8px;align-items:flex-end}#as_in{flex:1;resize:none;height:44px;max-height:120px;border-radius:8px;border:1px solid var(--b);background:var(--bg);color:var(--t);padding:8px 10px;font:inherit}
#asst .al{padding:2px 0 2px 18px;position:relative}#asst .al.yes::before,#asst .al.no::before{content:'✓';position:absolute;left:0;color:var(--ok)}#asst .al.no::before{content:'!';left:5px;font-weight:700;color:var(--bad)}#asst .ab{display:flex;flex-wrap:wrap;gap:6px;margin:5px 0 7px 18px}#asst .ab button{font-size:12.5px;text-align:left}#asst .am .lk{margin:4px 0 0 14px}
#asst .an{font-size:11px;color:var(--m);margin-top:6px}
</style>`);
  document.body.insertAdjacentHTML('beforeend', `<aside id="asst" hidden>
<div class="ah"><b style="color:var(--a)"><svg viewBox="0 0 960 212" height="14" width="63" role="img" aria-label="LAMP" style="display:inline-block;vertical-align:middle"><path fill="currentColor" fill-rule="evenodd" d="M800.3,39.7 801.0,38.7 886.0,38.7 893.0,39.7 899.0,41.7 905.3,45.7 909.0,49.3 914.0,59.3 915.3,66.3 915.7,75.7 915.0,82.3 913.0,89.7 910.0,95.0 905.0,100.3 899.0,104.0 892.7,106.0 883.0,107.0 801.0,106.7 800.3,105.3ZM762.3,5.0 762.7,207.7 800.3,207.7 800.3,141.7 801.3,140.3 890.0,140.3 904.3,138.7 918.0,134.7 930.7,127.7 939.0,120.0 945.7,110.3 950.7,97.7 953.3,82.0 953.7,69.7 951.7,51.3 948.7,41.0 941.7,28.0 933.7,19.3 926.0,14.0 912.0,8.0 896.3,5.0ZM0.7,4.7 0.0,5.7 0.3,161.0 2.0,172.7 4.0,179.0 10.3,190.0 17.7,197.0 25.3,201.7 36.7,205.7 49.7,207.7 164.7,207.7 165.3,174.7 164.3,173.3 56.3,173.3 47.7,171.0 42.7,166.7 39.0,158.3 38.3,150.3 38.3,5.0ZM458.7,12.7 455.0,18.7 453.0,26.7 453.3,207.7 490.0,207.3 489.7,45.7 490.3,45.0 501.0,67.3 558.0,196.0 561.7,201.7 566.7,206.0 573.0,208.7 578.7,209.7 586.0,209.7 594.3,207.7 600.7,203.7 605.7,197.0 672.7,46.3 674.0,45.0 674.7,45.7 674.3,207.3 711.3,207.3 711.3,27.7 708.7,17.3 703.0,10.0 696.3,6.0 690.0,4.0 671.7,3.3 660.3,6.0 654.7,9.3 650.7,13.3 644.0,25.7 582.7,166.3 581.7,166.0 518.7,21.7 514.0,13.7 509.7,9.3 504.0,6.0 498.3,4.0 490.7,3.0 479.0,3.3 470.7,5.0 464.0,8.0ZM282.3,9.0 276.7,14.7 271.0,24.7 192.0,199.7 189.0,207.7 229.7,207.3 298.7,51.0 304.3,39.7 305.7,40.3 345.7,130.3 345.0,131.0 289.3,131.0 275.3,163.0 359.3,163.0 361.0,164.7 380.3,207.7 420.7,207.7 340.7,29.7 332.7,14.3 324.7,7.3 319.7,5.0 311.7,3.0 298.3,3.0 293.3,4.0Z"/></svg> AI</b><button id="as_new" title="Start a new conversation">New chat</button><button id="as_x" title="Close">✕</button></div>
<div id="as_log"></div>
<div class="af"><div class="afi"><textarea id="as_in" placeholder="Say what to do, or ask a question…" rows="1"></textarea><button class="on" id="as_go">Send</button></div><div class="an" id="as_note">Answers can be wrong: check before a service.</div></div></aside>`);
  $('#rail .bot').insertAdjacentHTML('beforebegin', '<button id="ask_btn"><i><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 1c1 6 5 10 11 11-6 1-10 5-11 11-1-6-5-10-11-11C7 11 11 7 12 1z"/></svg></i>AI</button>');

  const log = $('#as_log'), say = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const SUG = ['Nothing is showing on the projector', 'Add three songs about grace to the service', 'Suggest themes for my songs', 'How do musicians’ phones show chords?'];
  function intro() {
    log.innerHTML = ''; say('am', 'Hello. Tell me what to do in plain words, such as “add Psalm 23 to a new service on Sunday”. I can also explain LAMP, or find out what is wrong.');
    const s = say('asug', SUG.map(t => `<button>${A(t)}</button>`).join('')); s.onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };
  }
  async function open() {
    $('#asst').hidden = false; $('#ask_btn').classList.add('on'); $('#as_in').focus();
    try { cfg = await fetch('/api/gemini').then(r => r.json()); } catch { cfg = null; }
    noteUpdate();
    if (!log.children.length) intro();
  }
  async function noteUpdate() {
    let u = null, l = null; try { u = await fetch('/api/gemini/usage').then(r => r.json()); l = await fetch('/api/llm').then(r => r.json()); } catch {}
    const mine = l && l.model && l.status.available, local = mine && l.prefer === 'local', gem = u && cfg && cfg.hasKey;
    $('#as_note').textContent = !gem && !mine ? 'Works on this computer. Nothing is sent anywhere.' : 'Answers can be wrong: check before a service.' + (local || !gem ? '' : ' · ' + u.model + ' · ' + u.total + ' request' + (u.total === 1 ? '' : 's') + ' today');
  }
  const close = () => { $('#asst').hidden = true; $('#ask_btn').classList.remove('on'); };
  window.askToggle = () => $('#asst').hidden ? open() : close();
  $('#ask_btn').onclick = window.askToggle; $('#as_x').onclick = close;
  $('#as_new').onclick = () => { if (busy) return; hist = []; Doer.forget(); intro(); };

  // ---- tools for Gemini that run in this page
  const kindName = t => ({ pres: 'presentation', head: 'heading', timer: 'countdown', track: 'music' })[t] || t;   // private notes are not passed on
  const ok = r => ({ result: r }), bad = m => ({ error: m });
  const serviceNow = () => ok({ items: svc.map((s, i) => ({ position: i + 1, type: kindName(svcT(s)), id: s.id, title: s.title })), current: svcAt >= 0 ? svcAt + 1 : null });
  async function command(a) {
    const list = [].concat(a.commands || []).map(String).slice(0, 20), cmds = Commands.parse(list.join('\n'), await Doer.library()), shut = cmds.filter(c => Doer.seen(c) && !(cfg && cfg.live));
    const r = await Doer.run(cmds.filter(c => !shut.includes(c))); show(r);
    return ok({ results: r.lines.map(l => (l.ok ? 'done: ' : l.ok === null ? 'the operator must choose: ' : 'not done: ') + Doer.say(l)), ...(r.left.length ? { not_understood: r.left.map(c => c.said) } : {}), ...(shut.length ? { refused: shut.map(c => c.said + ': changing the screens is switched off for Gemini in Settings, AI') } : {}) });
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
  const LABEL = { lamp_search_songs: 'Searching songs', lamp_get_song: 'Reading a song', lamp_list: 'Looking in the library', lamp_bible: 'Looking up the Bible', lamp_go_live: 'Sending it live', lamp_slide: 'Moving slides', lamp_display: 'Changing the screens', lamp_video: 'Controlling the video', lamp_save_song: 'Saving a song', lamp_transpose_song: 'Changing the key', lamp_create_presentation: 'Making a presentation', lamp_status: 'Checking what is live', web_add_song: 'Finding the song on the web and saving it', web_import_song: 'Reading the page and saving the song', service_get: 'Reading the service', lamp_command: 'Working in LAMP', make_background: 'Drawing a background' };
  async function runTool(fc) {
    const chip = say('ac', '… ' + A(LABEL[fc.name] || fc.name)); let res;
    try {
      const a = fc.args || {};
      if (fc.name === 'service_get') res = serviceNow(); else if (fc.name === 'lamp_command') res = await command(a);
      else if (fc.name === 'make_background') res = await mkBg(a);
      else if (/^web_(add|import)_song$/.test(fc.name) && !webOk && !(webOk = await askYesNo('Add songs from the web?\n\nLyrics and chords are usually copyrighted. Use this for songs your church licence (for example CCLI) covers, and for public-domain hymns. You can check each song in the library afterwards.\n\nContinue?'))) res = bad('The operator chose not to add songs from the web.');
      else if (/^lamp_(save|transpose)_song$/.test(fc.name) && a.id && !await askYesNo('Let the assistant change “' + ((songs.find(s => s.id === +a.id) || {}).title || 'song ' + a.id) + '”?')) res = bad('The operator said no.');
      else { res = await post('/api/gemini/tool', { name: fc.name, args: a }); if (res.result && /save_song|transpose_song|create_presentation|web_(add|import)_song/.test(fc.name)) { load(); loadPres(); } }
    } catch (e) { res = bad(String(e.message || e)); }
    chip.textContent = (res.error ? '✗ ' : '✓ ') + (LABEL[fc.name] || fc.name) + (res.error ? ': ' + res.error : ''); chip.classList.toggle('bad', !!res.error);
    return res;
  }
  const ctx = () => { try { return 'Live: ' + (cur ? ttl(cur) : 'nothing') + '. The service order has ' + svc.length + ' item(s).'; } catch { return ''; } };

  // ---- what LAMP did: one line for each part, buttons where there is a choice, and one Undo
  const words = l => l.map(x => (x.ok === false ? 'Not done: ' : '') + Doer.say(x)).join('\n');
  function show(r) {
    if (!r.lines.length) return; const d = say('am', ''); d.dataset.raw = '';
    for (const l of r.lines) {
      const p = document.createElement('div'); p.className = 'al' + (l.ok === false ? ' no' : l.ok ? ' yes' : ''); p.textContent = Doer.say(l); d.append(p); if (!l.buttons || !l.buttons.length) continue;
      const bs = document.createElement('div'); bs.className = 'ab'; d.append(bs);
      for (const b of l.buttons) { const x = document.createElement('button'); x.textContent = b.raw ? b.t : I18N.t(b.t); bs.append(x);
        x.onclick = async () => { if (busy) return; busy = true; const kids = [...bs.children]; if (b.stay) x.disabled = true; else kids.forEach(k => k.disabled = true); try { const n = await Doer.press(b); if (n.lines.length) { show(n); hist.push({ role: 'user', parts: [{ text: '(pressed ' + b.t + ')' }] }, { role: 'model', parts: [{ text: words(n.lines) }] }); } if (!b.stay && n.lines.some(y => y.ok === false)) kids.forEach(k => k.disabled = false); } finally { busy = false; } }; }
    }
    if (r.undo) { const u = document.createElement('button'); u.className = 'lk'; u.textContent = I18N.t('Undo'); u.onclick = async () => { u.remove(); show({ lines: [await r.undo()] }); }; d.append(u); }
    log.scrollTop = log.scrollHeight;
  }
  // Apple's model has read a loosely worded request. It can be wrong or add things, so each action is a button: only what is pressed is done
  const AS = { add_to_service: w => ({ do: 'add', items: [thing(w)] }), remove_from_service: w => ({ do: 'remove', items: [thing(w)] }), show_now: w => ({ do: 'live', item: thing(w) }), message_to_band: w => ({ do: 'message', text: w[0].toUpperCase() + w.slice(1) }), black_screen: () => ({ do: 'screen', to: 'black' }), show_words: () => ({ do: 'screen', to: 'show' }),
    set_metronome_bpm: w => { const n = +(/\d+/.exec(Commands.digits(w)) || [0])[0]; return n ? { do: 'metro', bpm: n } : null; }, find_songs_about: w => ({ do: 'find', about: w }), add_songs_about: w => ({ do: 'addTheme', n: 3, about: w }), something_is_broken: () => ({ do: 'check', about: 'all' }) };
  const thing = w => { const r = Commands.refs(w); return r.length ? { ref: r[0] } : { name: w }; };
  async function confirm(actions) {
    const options = actions.map(a => AS[a.do](a.what)).filter(Boolean); if (!options.length) return false; show(await Doer.run([{ do: 'maybe', options }])); return true;
  }
  async function helpFrom(q) {   // the guide itself, when there is no model to put it into words
    const { answers } = await post('/api/help', { q }); if (answers.length) for (const x of answers) say('am', (x.title ? '<b>' + A(x.title) + '</b><br>' : '') + md(x.text)); return !!answers.length;
  }

  // One request. LAMP reads it itself first (commands.js) and does what it is sure of; only the rest goes to a model, if one is set up
  async function ask(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    const s = log.querySelector('.asug'); if (s) s.remove(); say('am u', md(text)); busy = true; $('#as_go').disabled = true; let rest = text, does = false;
    try {
      const got = await Doer.pasted(text); let r = got, cmds = [];
      if (!got) { cmds = Commands.parse(text, await Doer.library()); r = await Doer.run(cmds); }
      show(r); if (r.lines.length) hist.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: words(r.lines) }] });
      rest = r.left.map(c => c.said).join(' '); does = r.left.some(c => !c.ask); if (!rest) return;
      const lm = await fetch('/api/llm').then(x => x.json()).catch(() => ({})); cfg = await fetch('/api/gemini').then(x => x.json()).catch(() => cfg); const apple = !!(lm.model && lm.status.available), gem = !!(cfg && cfg.hasKey);
      const byApple = async () => { if (!does || !apple) return false; const w = thinking(); try { const p = await post('/api/llm/plan', { text: rest }); if (p.error || !await confirm(p.actions)) return false; hist.push({ role: 'user', parts: [{ text: rest }] }, { role: 'model', parts: [{ text: '(I showed the operator buttons for what they may have meant.)' }] }); return true; } finally { w(); } };
      const byGuide = async () => !does && await helpFrom(rest), here = async () => await byApple() || await byGuide();   // what this computer can do by itself
      if (gem && lm.prefer !== 'local') return await gemini(rest, here); if (await here()) return; if (gem) return await gemini(rest, async () => false);
      say('am', does ? 'I did not understand “<span data-raw>' + A(rest) + '</span>”.' : 'I could not find that in LAMP’s guide.'); say('ac', 'Try: add a song by name, “set the metronome to 72”, “tell the band last chorus”, or “nothing is showing”.');
    } catch (e) { say('am e', 'Something went wrong: ' + A(e.message || e)); }
    finally { noteUpdate(); busy = false; $('#as_go').disabled = false; $('#as_in').focus(); log.scrollTop = log.scrollHeight; if (hist.length > 80) hist = hist.slice(-60); }
  }
  function thinking() { const w = say('ac', '… thinking'); let n = 0; const t = setInterval(() => { w.textContent = '… thinking ' + (++n) + ' s'; }, 1000); return () => { clearInterval(t); w.remove(); }; }
  // a conversation with Gemini. otherwise: what to do when it cannot be reached
  async function gemini(text, otherwise) {
    hist.push({ role: 'user', parts: [{ text }] }); let stop = thinking();
    try {
      for (let step = 0; step < 8; step++) {
        const r = await post('/api/gemini/chat', { contents: hist, ctx: ctx() });
        if (r.error) { stop(); if (step === 0) { hist.pop(); if (await otherwise()) return; } else hist.push({ role: 'model', parts: [{ text: '(I could not finish that.)' }] }); say('am e', A(r.error)); return; }
        if (r.note) say('ac', A(r.note));
        hist.push(r.content);   // kept exactly as Google sent it (thought signatures)
        const parts = r.content.parts || [], txt = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
        if (txt) say('am', md(txt));
        const calls = parts.filter(p => p.functionCall).map(p => p.functionCall);
        if (!calls.length) return;
        const out = []; for (const fc of calls) out.push({ functionResponse: { name: fc.name, response: await runTool(fc) } });
        hist.push({ role: 'user', parts: out });
      }
      say('am e', 'That took too many steps. Try again with a smaller request.'); hist.push({ role: 'model', parts: [{ text: '(Stopped: too many steps.)' }] });
    } finally { stop(); }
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
        rows.map(([k, m]) => `<tr style="border-top:1px solid var(--b)"><td style="padding:4px 6px 4px 0">${A(k)}${k === u.model ? ' <span style="color:var(--a)">●</span>' : ''}</td><td>${m.req}${m.limited ? ' <span style="color:var(--bad)">(' + m.limited + ' refused)</span>' : ''}</td><td>${N(m.tin)} / ${N(m.tout)}</td><td>${limTxt(m.limit)}</td><td>${status(m)}</td></tr>`).join('') + '</table>' : '<div style="margin-top:4px">Nothing sent yet today.</div>') +
      (u.last ? `<div style="margin-top:6px;font-size:12px;color:var(--m)">Last refusal: ${A(u.last.model)}, ${u.last.zero ? 'no free allowance for this model' : u.last.kind === 'day' ? 'daily limit' : 'per-minute limit'}, ${clock(u.last.at)}.</div>` : '');
    return u;
  }
  window.gmUsage = gmUsage;
  $('#gm_ur').onclick = gmUsage;
  $('#gm_u0').onclick = async () => { if (!await askYesNo('Reset LAMP’s usage counters? This does not change Google’s own counts.')) return; await post('/api/gemini/usage', { reset: true }); gmUsage(); };

  // ---- Settings, AI: Apple's model
  let appleOn = false;
  async function lcShow() {
    const d = await fetch('/api/llm').then(r => r.json()).catch(() => null); if (!d) return;
    appleOn = d.model === 'apple'; $('#lc_prefer').value = d.prefer;
    $('#lc_apple').disabled = !d.status.available; $('#lc_apple').textContent = appleOn ? 'Turn off' : 'Turn on';
    $('#lc_state').innerHTML = !d.status.available ? { off: 'Apple Intelligence is off. Turn it on in System Settings › Apple Intelligence & Siri.', getting: 'macOS is still fetching the model. Try again later.' }[d.status.why] || 'Not on this computer. It needs a Mac with an Apple chip and macOS 26 or later. LAMP works without it.' : appleOn ? '<b style="color:#2e9e63">✓ On. Nothing to set up.</b>' : 'Off.'; $('#lc_order').hidden = !(appleOn && d.status.available && cfg && cfg.hasKey); $('#lc_apple').parentNode.hidden = !d.status.available;
  }
  window.lcOpen = lcShow;
  $('#lc_apple').onclick = async () => { await post('/api/llm', appleOn ? { model: '' } : { model: 'apple' }); lcShow(); };
  $('#lc_prefer').onchange = e => post('/api/llm', { prefer: e.target.value });

  // ---- Settings, AI: key, model, permission
  async function gmShow() {
    try { cfg = await fetch('/api/gemini').then(r => r.json()); } catch { cfg = null; } lcShow();
    if (!cfg) { $('#gm_state').textContent = 'Could not reach LAMP.'; return; }
    $('#gm_state').innerHTML = cfg.hasKey ? '<b style="color:var(--ok)">Key saved</b> (ends …' + A(cfg.keyTail) + ') <button id="gm_rm">Remove key</button>' : 'No key yet.';
    if (cfg.hasKey) $('#gm_rm').onclick = async () => { if (!await askYesNo('Remove the Gemini key from LAMP?')) return; cfg = await post('/api/gemini', { key: '' }); gmShow(); };
    $('#gm_live').checked = !!cfg.live;
    const sel = $('#gm_model'); if (![...sel.options].some(o => o.value === cfg.model)) sel.innerHTML = `<option>${A(cfg.model)}</option>`; sel.value = cfg.model;
  }
  window.gmOpen = () => { $('#gm_msg').textContent = ''; gmShow(); gmUsage(); lcOpen(); };
  $('#gm_save').onclick = async () => { const k = $('#gm_key').value.trim(); if (!k) return; cfg = await post('/api/gemini', { key: k }); $('#gm_key').value = ''; $('#gm_msg').textContent = 'Saved. Press Test to check it works.'; gmShow(); };
  $('#gm_test').onclick = async () => {
    $('#gm_msg').textContent = 'Testing…'; const r = await fetch('/api/gemini/models').then(r => r.json()).catch(() => ({ error: 'Could not reach LAMP.' }));
    if (r.error) { $('#gm_msg').innerHTML = '<span style="color:var(--bad)">' + A(r.error) + '</span>'; return; }
    let m = r.model; if (!r.models.includes(m) && !/-latest$/.test(m)) { m = r.models[0]; await post('/api/gemini', { model: m }); }
    $('#gm_model').innerHTML = [...new Set([m, ...r.models])].map(x => `<option>${A(x)}</option>`).join(''); $('#gm_model').value = m;
    $('#gm_msg').innerHTML = '<span style="color:var(--ok)">The key works.</span> ' + r.models.length + ' models available; Google answered in ' + (r.ms / 1000).toFixed(1) + ' s.' + (r.suggested && r.suggested !== m ? ' The most generous free model is <b>' + A(r.suggested) + '</b>: <button id="gm_sug">Switch to it</button>' : '');
    if ($('#gm_sug')) $('#gm_sug').onclick = async () => { await post('/api/gemini', { model: r.suggested }); $('#gm_model').innerHTML = [...new Set([r.suggested, ...r.models])].map(x => `<option>${A(x)}</option>`).join(''); $('#gm_model').value = r.suggested; $('#gm_msg').textContent = 'Switched to ' + r.suggested + '.'; };
  };
  $('#gm_model').onchange = e => post('/api/gemini', { model: e.target.value });
  $('#gm_live').onchange = e => post('/api/gemini', { live: e.target.checked });
})();
