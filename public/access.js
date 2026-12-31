// Accessibility (Settings > General): size, contrast, colour, movement; and working the main window with the keyboard or a screen reader.
// Kept on this computer (localStorage.gaccess), except "No flashing", which every screen and phone follows (general.calm on the server).
window.Access = (() => {
  const root = document.documentElement, SIZES = [1, 1.1, 1.25, 1.5], KEEP = ['size', 'contrast', 'move', 'marks'];
  let own = {}; try { own = JSON.parse(localStorage.gaccess || '{}') || {}; } catch {}
  const more = matchMedia('(prefers-contrast: more)'), less = matchMedia('(prefers-reduced-motion: reduce)');
  const is = (v, sys) => v ? v === 'on' : sys.matches, size = () => SIZES.includes(own.size) ? own.size : 1;
  let zoomed = 1;
  function use() {
    window.setContrast(is(own.contrast, more)); root.toggleAttribute('data-still', is(own.move, less)); root.toggleAttribute('data-marks', !!own.marks);
    root.style.setProperty('--wlive', JSON.stringify(I18N.t('Live')));
    if (window.lamp && lamp.setZoom && size() !== zoomed) { zoomed = size(); lamp.setZoom(zoomed); }   // the window's own zoom, as in a browser: menus, dragging and the slide editor keep to it
    show();
  }
  const set = o => { for (const k of KEEP) if (k in o) own[k] = o[k]; localStorage.gaccess = JSON.stringify(own); use(); };
  const grow = d => set({ size: d ? SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size()) + d))] : 1 });

  // ---- the card in Settings
  const pick = (id, t, on, off) => `<label>${t} <select id="${id}"><option value="">As this computer does</option><option value="on">${on}</option><option value="off">${off}</option></select></label>`;
  const tick = (id, t, m) => `<label class="tgl"><input type="checkbox" id="${id}"><span><b>${t}</b><em>${m}</em></span></label>`;
  const box = document.createElement('div'); box.className = 'stc'; box.id = 'ax'; box.style.marginBottom = '10px';
  box.innerHTML = `<h4>Accessibility</h4><div id="ax_zr"><span id="ax_zt">Text and buttons</span> <span class="seg" id="ax_z" role="group" aria-labelledby="ax_zt">${SIZES.map(z => `<button data-z="${z}">${Math.round(z * 100)}%</button>`).join('')}</span></div><p class="m" id="ax_big" style="margin:6px 0 0;font-size:12px" hidden>On a small screen, the Simple layout has the most room for large text.</p>
    <div style="display:flex;gap:8px 22px;flex-wrap:wrap;margin-top:10px">${pick('ax_c', 'Contrast', 'High', 'Normal')}${pick('ax_m', 'Movement in this window', 'None', 'Normal')}</div>
    ${tick('ax_k', 'Do not rely on colour', 'What is live is also marked with a word, and what is chosen with a line. Good and bad news are blue and orange.')}
    ${tick('ax_f', 'No flashing', 'The metronome never flashes the edge of a screen or phone. The dots and the click stay.')}
    <details style="margin-top:8px"><summary class="m">Using LAMP without a mouse</summary><ul class="ows"><li><b>Tab</b> <span>goes to the next list or button. The up and down arrows move in a list.</span></li><li><b>Enter</b> <span>on a song or slide shows it in Preview. Enter again puts it live. On a button, it presses the button.</span></li><li><b>Shift + F10</b> <span>opens the menu of a song, item or slide.</span></li><li><b>Space</b> <span>is always the next slide.</span></li><li id="ax_mac" hidden>On a Mac, first turn on Keyboard navigation in System Settings, Keyboard, so that Tab reaches buttons.</li></ul></details>`;
  $('#ge_lang').closest('.stc').after(box); $('#ax_mac').hidden = !/Mac/.test(navigator.platform); $('#ax_zr').hidden = !(window.lamp && lamp.setZoom);   // in a browser, its own zoom does this
  function show() {
    $$('#ax_z button').forEach(b => { b.classList.toggle('on', +b.dataset.z === size()); b.setAttribute('aria-pressed', +b.dataset.z === size()); });
    $('#ax_big').hidden = size() < 1.5; $('#ax_c').value = own.contrast || ''; $('#ax_m').value = own.move || ''; $('#ax_k').checked = !!own.marks;
  }
  $('#ax_z').onclick = e => { const b = e.target.closest('button'); if (b) set({ size: +b.dataset.z }); };
  $('#ax_c').onchange = e => set({ contrast: e.target.value }); $('#ax_m').onchange = e => set({ move: e.target.value }); $('#ax_k').onchange = e => set({ marks: e.target.checked });
  $('#ax_f').onchange = e => api('/api/general', { method: 'POST', body: JSON.stringify({ calm: e.target.checked }) });
  more.addEventListener('change', use); less.addEventListener('change', use); addEventListener('lamplang', use);
  if (!/Mac/.test(navigator.platform) && window.lamp && lamp.setZoom) addEventListener('keydown', e => {   // on a Mac these are in the View menu
    const d = e.ctrlKey && !e.altKey && { '+': 1, '=': 1, '-': -1, 0: 0 }[e.key]; if (typeof d === 'number') { e.preventDefault(); grow(d); } }, true);

  // ---- the lists: Tab stops once in each, the arrows move in it
  const BOX = { list: '.row', plist: '.row', svc: '.row', sv_list: '.svr', pvgrid: '.card', lvgrid: '.card' };
  let at = null, byKey = false, last = null;   // where the keyboard is; whether it was the keyboard that went there; the item Enter was pressed on
  const items = b => [...b.querySelectorAll(BOX[b.id])], of = e => { const b = e && e.closest && e.closest('#' + Object.keys(BOX).join(',#')), i = b && e.closest(BOX[b.id]); return i ? { b, i, n: items(b).indexOf(i) } : null; };
  const name = x => x.b.id + ':' + (x.i.dataset.id || x.i.dataset.u || ((x.i.closest('.fi') || {}).dataset || {}).s + '/' + x.i.dataset.i);
  function stops(b) {
    const l = items(b); if (!l.length) return; const here = at && at.b === b ? l[Math.min(at.n, l.length - 1)] : null, one = here || l.find(x => x.matches('.on,.sel')) || l[0];
    for (const x of l) { x.tabIndex = x === one ? 0 : -1; if (x.classList.contains('card')) x.setAttribute('role', 'option'); else x.setAttribute('role', 'listitem'); }
    if (here && byKey && (document.activeElement === document.body || !document.activeElement) && !$$('dialog').some(d => d.open)) here.focus({ preventScroll: true });   // the list was drawn again under the keyboard
  }
  for (const id in BOX) {
    const b = $('#' + id); b.setAttribute('role', BOX[id] === '.card' ? 'listbox' : 'list'); b.setAttribute('aria-label', { list: 'Songs', plist: 'Presentations', svc: 'Service', sv_list: 'Services', pvgrid: 'Preview', lvgrid: 'Live' }[id]);
    let due = 0; new MutationObserver(() => { if (!due) due = requestAnimationFrame(() => { due = 0; stops(b); }); }).observe(b, { childList: true, subtree: true }); stops(b);
  }
  addEventListener('pointerdown', () => { byKey = false; at = last = null; }, true);
  document.addEventListener('focusin', e => { const x = of(e.target); if (x && x.i === e.target) { at = { b: x.b, n: x.n }; stops(x.b); if (last !== name(x)) last = null; } else if (e.target !== document.body) at = null; });
  const step = (l, d) => { const n = l.indexOf(document.activeElement), t = l[Math.max(0, Math.min(l.length - 1, n + d))]; if (t) { t.focus(); inView(t, { block: 'nearest' }); } };
  const menus = () => $$('#cm,.amenu').find(m => m.offsetParent || m.getClientRects().length);
  let back = null;
  addEventListener('keydown', e => {
    if (e.key === 'Tab') { byKey = true; return; }
    if (e.metaKey || e.ctrlKey || e.altKey || $$('dialog').some(d => d.open)) return;
    const a = document.activeElement, up = { ArrowDown: 1, ArrowUp: -1 }[e.key], m = menus(), done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (m && byKey && (m.contains(a) || a.getAttribute('aria-haspopup'))) {   // an open menu
      if (up) { done(); return step([...m.querySelectorAll('button:not(:disabled)')], up); }
      if (e.key === 'Escape') { m.hidden = true; done(); if (back && back.isConnected) back.focus(); else if (at) { const l = items(at.b); if (l[at.n]) l[at.n].focus(); } return; }
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const x = of(a), mine = x && x.i === a;
    if (mine && up) { done(); byKey = true; return step(items(x.b), up); }
    if (mine && (e.key === 'ContextMenu' || e.key === 'F10' && e.shiftKey)) {
      done(); back = a; const r = a.getBoundingClientRect(); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 24, clientY: r.top + Math.min(24, r.height / 2) }));
      return requestAnimationFrame(() => { const o = menus(), f = o && o.querySelector('button:not(:disabled)'); if (f) { byKey = true; f.focus(); } });
    }
    if (e.key !== 'Enter' || !byKey) return;
    if (mine && !a.matches('.svr')) {
      done(); if (e.repeat) return;
      const again = last === name(x) && x.b.id !== 'lvgrid' && !x.b.classList.contains('pick') && !(window.View && View.click); last = name(x);
      if (again) sendPv(); else a.click();
    } else if (a.matches('button,summary,a')) e.stopImmediatePropagation();   // the button is pressed, and Preview is not sent live
  }, true);

  // ---- for a screen reader
  const say = document.createElement('div'); say.className = 'sr'; say.setAttribute('role', 'status'); say.dataset.raw = ''; document.body.append(say);
  $('#toast').setAttribute('role', 'status');
  let said = '';
  function live() {
    const c = $('#lvgrid .card.on'), chip = c && c.querySelector('.chip'), t = !cur ? '' : [I18N.t('Live'), $('#lvt').textContent, chip ? chip.textContent : '', c ? (c.querySelector('.ly,.in') || {}).innerText || '' : ''].map(s => s.trim()).filter(Boolean).join('. ').slice(0, 300);
    if (t !== said) { said = t; say.textContent = t; }
    $$('#lvgrid .card,#pvgrid .card').forEach(k => k.setAttribute('aria-selected', k.matches('.on,.sel')));
  }
  const TABS = '#rail button,#st_tabs button,#vw_tabs button', HELD = '.seg button,.big button', mark = b => { if (b.matches(TABS)) b.classList.contains('on') ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); else if (b.matches(HELD)) b.setAttribute('aria-pressed', b.classList.contains('on')); };
  $$(TABS + ',' + HELD).forEach(mark); new MutationObserver(l => { for (const m of l) if (m.target.tagName === 'BUTTON') mark(m.target); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  use();
  return { set, grow, live, get still() { return root.hasAttribute('data-still'); }, gen: g => { $('#ax_f').checked = !!g.calm; } };
})();
