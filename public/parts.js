// The parts of LAMP (server/parts.js) in one window (v4.1.1): Presentation is the window itself, and Lights lies over it, so that changing between them is at once and nothing stops. Lights can also have a window of its own, for two screens.
// Also this window on a computer that has joined another (server/desks.js).
window.Parts = (() => {
  const heard = new Map(), now = new Map(); let all = [], at = 'slides', from = ''; const frames = new Map();   // one for each part that lies over this page
  const under = () => [$('header'), $('main')], page = id => (all.find(p => p.id === id) || { page: id + '.html' }).page;
  const root = document.documentElement, inside = (id = at) => { const f = frames.get(id); return f && f.contentWindow && f.contentWindow.LightPage; }, rest = (v, id = at) => { const l = inside(id); if (l) l.rest(v); };
  // made unseen, and drawn only when it is needed; display:none after a minute away also lets go of its screens
  const away = id => { const f = frames.get(id); if (!f) return; f.classList.add('gone'); rest(true, id); clearTimeout(f.late); f.late = setTimeout(() => { f.hidden = true; }, 60000); };
  const make = id => { const frame = document.createElement('iframe'); frames.set(id, frame); frame.id = id === 'lights' ? 'partframe' : 'partframe-' + id; frame.title = (all.find(p => p.id === id) || { name: 'Lights' }).name; frame.className = 'gone'; frame.src = '/' + page(id); document.body.append(frame); return new Promise(r => { frame.onload = r; setTimeout(r, 1200); }); };
  // header and column stay where they are, and only what is in them comes up. Two whole windows through each other looked untidy
  const arrive = doc => { if (doc && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (const x of doc.querySelectorAll('main>:not(#rail),#rail button')) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }); };
  async function show(id) {
    if (id === at) return remember(id); if (id !== 'slides' && $$('dialog').some(d => d.open)) return toast('Close what is open first.', 1); const was = at; at = id; if (id !== 'slides') from = id; remember(id); root.dataset.part = id; mark(); if (was !== 'slides') away(was);
    if (id === 'slides') { under().forEach(x => { x.inert = false; }); arrive(document); window.focus(); return; }
    under().forEach(x => { x.inert = true; }); if (document.activeElement) document.activeElement.blur(); if (!frames.has(id)) await make(id); if (at !== id) return;
    const frame = frames.get(id); clearTimeout(frame.late); frame.hidden = false; const l = inside(); if (l) l.pill(was, 1); rest(false); frame.classList.remove('gone'); arrive(frame.contentDocument); if (l) l.pill(id); frame.contentWindow.focus();
  }
  // a fresh start of this window (Cmd or Ctrl and R, or after a page that hung): it comes back in the same part, without asking what today is for
  const remember = id => { try { sessionStorage.lampAt = localStorage.lampAt = id; } catch {} }, reload = () => { if (!$('#startpage')) remember(at); location.reload(); };
  const flip = () => show(at === 'slides' ? (all.find(p => p.id === from) || all.find(p => p.id !== 'slides') || { id: 'slides' }).id : 'slides');
  // a window of its own, for a second screen
  const own = id => { show('slides'); return window.lamp && lamp.openPart ? lamp.openPart(id, page(id)) : window.open('/' + page(id), 'lamp-' + id); };
  const bar = document.createElement('span'); bar.className = 'seg'; bar.id = 'parts'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Parts of LAMP'); $('header h1').after(bar);
  const mark = () => pill(bar, at);
  // the highlight of the switch slides from one part to the other, in both pages alike, so that it looks like one switch
  function pill(bar, id, now) { let on = null; bar.querySelectorAll('button').forEach(b => { const is = b.dataset.p === id; if (is) on = b; b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); }); clearTimeout(bar.late); bar.classList.remove('moving'); if (!on || !on.offsetWidth) return; const to = () => { bar.style.setProperty('--x', on.offsetLeft + 'px'); bar.style.setProperty('--w', on.offsetWidth + 'px'); }; if (!now && bar.style.getPropertyValue('--w')) { bar.classList.add('moving'); void getComputedStyle(bar, '::before').transform; bar.late = setTimeout(() => bar.classList.remove('moving'), 260); } to(); }
  new ResizeObserver(() => pill(bar, at, 1)).observe(bar);
  bar.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.p); };
  async function load() { const r = await fetch('/api/parts').then(r => r.json()).catch(() => ({})); all = r.parts || []; bar.hidden = all.length < 2; bar.innerHTML = all.map(p => `<button data-p="${E(p.id)}">${E(p.name)}</button>`).join(''); mark(); }   // one part: nothing to choose, so nothing to see
  let back = ''; try { back = location.hash === '#back' ? localStorage.lampAt || 'slides' : sessionStorage.lampAt || ''; } catch {} if (location.hash === '#back') history.replaceState(null, '', location.pathname);
  const ready = load().then(() => { const p = location.hash.slice(1) || back; if (all.some(x => x.id === p)) { history.replaceState(null, '', location.pathname); show(p); }
    // somebody who uses Lights gets it loaded beforehand, when LAMP has nothing else to do: then the first change is at once too
    else if (all.some(x => x.id === 'lights')) setTimeout(() => { let used = ''; try { used = localStorage.lightsMode; } catch {} if (used && !frames.has('lights') && !(window.cur && cur.id)) make('lights').then(() => { if (at !== 'lights') rest(true, 'lights'); }); }, 4000); });
  // Cmd or Ctrl, Shift and L: in the Mac app the menu bar has it
  const key = e => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l' && !(window.lamp && /Mac/.test(navigator.platform))) { e.preventDefault(); flip(); } }; addEventListener('keydown', key);
  // ---- a computer that has joined another; the way back to its own LAMP, when it came from there (join.html)
  let mine = ''; try { mine = sessionStorage.home || ''; } catch {} const home = box => { if (!AWAY || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(mine)) return; const b = document.createElement('button'); b.textContent = 'Back to my own LAMP'; b.style.marginLeft = '10px'; b.onclick = () => { location.href = mine; }; box.append(b); };
  if (AWAY) {
    const s = document.createElement('span'); s.id = 'away'; s.innerHTML = '<span>Working with the main computer</span> <button>Leave</button>'; $('#bat').before(s);
    s.querySelector('button').onclick = async () => { if (!await askYesNo('Leave the main computer?\n\nTo come back, type its PIN again. What is on the screens stays.')) return; await fetch('/api/join', { method: 'POST', body: '{"leave":true}' }); location.replace('/join.html'); };
  }
  if (!AWAY && window.lamp) { const p = document.createElement('p'); p.style.margin = '12px 0 0'; p.innerHTML = '<button>Work with another computer…</button>'; p.firstChild.onclick = () => { std.close(); StartPage.join(); }; $('#nw_who').parentElement.append(p); }
  // ---- Settings are the same window in both parts. With Lights in front, its cards come first and what is only for songs is left out (window.css)
  let set = null; const TABS = ['ge', 'si', 'hk', 'nw', 'ai', 'hp'], openTab = () => TABS.find(t => !$('#st_' + t).hidden), state = () => (now.get('lights') || {}).state, drawSet = () => { if (set && std.open && at === 'lights') set.draw(openTab()); };
  function lightCards() { if (set) return; for (const t of TABS) { const d = document.createElement('div'); d.className = 'lset'; d.id = 'ls_' + t; $('#st_' + t).prepend(d); }
    set = LightSet.make({ state, ask: o => api_.ask('lights', o), box: t => $('#ls_' + t), here: !AWAY, slides: true, shown: () => std.open && at === 'lights', sure: q => askYesNo(q), run: w => { if (w !== 'quality') std.close(); const l = inside('lights'); if (l) l.run(w); } }); for (const t of TABS) set.bind($('#ls_' + t));
    $('#st_tabs').addEventListener('click', drawSet); std.addEventListener('close', () => { set.rest(); if (at === 'lights' && frames.has('lights')) frames.get('lights').contentWindow.focus(); }); }
  const dress = () => { if (at === 'lights') { lightCards(); drawSet(); } };
  function settings(tab) { openSettings(); const b = $(`#st_tabs [data-t=${tab}]`); if (b) b.click(); drawSet(); }
  // a Lights window of its own asks for a part of Settings that belongs to all of LAMP
  if (window.BroadcastChannel && !AWAY) new BroadcastChannel('lamp').onmessage = e => { if (e.data && TABS.includes(e.data.settings) && !$$('dialog').some(d => d.open)) { settings(e.data.settings); if (at !== 'lights') { Join.side(true); std.addEventListener('close', () => Join.side(false), { once: true }); } } };
  const api_ = { get all() { return all; }, get at() { return at; }, get back() { return back; }, reload, remember, ready, load, show, flip, own, key, home, pill, settings, dress, on: (id, f) => { heard.set(id, f); if (now.has(id)) f(now.get(id)); }, hear: m => { if (m.say) return; now.set(m.part, m); const f = heard.get(m.part); if (f) f(m); if (m.part === 'lights') drawSet(); }, ask: (part, what) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ type: 'part', part, do: what })),
    // for the page that lies on top: what it may do with the slides
    next: () => next(), prev: () => prev() };
  for (const m of window.early || []) api_.hear(m);   // told before this page had read the file
  return api_;
})();
