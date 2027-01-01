// Layouts: the same window laid out in the manner of other worship apps, and a Simple one for anybody (Settings > General > Layout). Only the places change: the parts are moved, never made again,
// so what is live, the shortcuts and the menus stay as they are. Written for LAMP; no code, names or artwork of those apps is used here. See THIRD-PARTY.md.
// In every layout but LAMP's own, the service has a place of its own and the tabs become one panel, the Library. FreeShow and Churchfront draw each slide as a small picture (card() in core.js).
window.View = (() => {
  const root = document.documentElement, main = $('main'), lib = $('#lib'), rail = $('#rail'), scr = $('[data-col=scr]'), live = $('[data-col=live]'), pvc = $('[data-col=pv]');
  // name, what it is like, whose layout it follows, and a small picture: [x, y, w, h, kind] in a 60 × 36 window
  const VIEWS = {
    lamp: ['LAMP', 'Everything in columns: library, Preview, Live and screens.', '', [[1, 1, 4, 34, 'n'], [6, 1, 12, 34, 'l'], [19, 1, 13, 34, 's'], [33, 1, 13, 34, 's'], [47, 1, 12, 10, 'o'], [47, 12, 12, 23, 'n']]],
    simple: ['Simple', 'Large words and few buttons, for someone who has never used LAMP. Click a song, then press Next.', '', [[1, 1, 58, 5, 'n'], [1, 7, 20, 28, 'v'], [22, 7, 24, 16, 'o'], [47, 7, 12, 16, 's'], [22, 24, 37, 11, 'n']]],
    freeshow: ['FreeShow', 'One large grid of slides: click a slide and it is live. The library is a drawer along the bottom.', 'FreeShow', [[1, 1, 12, 20, 'v'], [14, 1, 30, 17, 's'], [45, 1, 14, 10, 'o'], [45, 12, 14, 23, 'n'], [1, 19, 43, 16, 'l']]],
    openlp: ['OpenLP', 'Library, Preview, Live, and on the right the service, backgrounds and screens. Fewest buttons.', 'OpenLP', [[1, 1, 12, 34, 'l'], [14, 1, 15, 22, 's'], [14, 24, 15, 11, 'o'], [30, 1, 15, 22, 's'], [30, 24, 15, 11, 'o'], [46, 1, 13, 15, 'v'], [46, 17, 13, 18, 'n']]],
    churchfront: ['Churchfront', 'The buttons along the top, the service or the library on the left, a large grid of slides, and every screen on the right.', 'Churchfront Screens', [[1, 1, 58, 5, 'n'], [1, 7, 15, 28, 'v'], [17, 7, 27, 28, 's'], [45, 7, 14, 9, 'o'], [45, 17, 14, 9, 'o'], [45, 27, 14, 8, 'n']]]
  };
  // the parts that move, each with a mark at its place in LAMP's own layout
  const parts = Object.fromEntries(Object.entries({ rail, serv: $('#v_serv'), bar: $('.bar'), out: $('.tile[data-id=main]'), bgs: $('#v_bg') }).map(([k, el]) => { const c = document.createComment(k); el.before(c); return [k, [el, c]]; }));
  const el = (tag, id, html) => { const x = document.createElement(tag); x.id = id; x.innerHTML = html; return x; };
  const serv = el('section', 'vw_serv', '<h3>Service</h3>'), top = el('section', 'vw_top', ''), pic = el('div', 'vw_pic', '<div class="mon"></div>'), head = el('h3', 'vw_lib', 'Library'),
    bg = el('section', 'vw_bg', '<h3>Backgrounds</h3>'), tabs = el('div', 'vw_tabs', '<button data-l="serv">Service</button><button data-l="lib">Library</button>'),
    say = el('section', 'vw_say', '<p id="vw_tip" role="status" data-raw></p><button id="vw_pj"></button><button id="vw_hp">Show me how</button><button id="vw_all">Exit Simple</button>'),
    ctl = el('div', 'vw_ctl', '<div><h3>On the screen now</h3><div id="vw_now"></div></div><div><h3>Next</h3><div id="vw_nx"></div><p id="vw_nt" data-raw></p></div><button id="vw_pr">◀ Back</button><button id="vw_ne" class="on">Next ▶</button><button id="vw_hd"></button><button id="vw_bk"></button><button id="vw_ed">Change the words</button>'),
    size = el('i', 'vw_sz', '');
  pic.className = 'tile'; tabs.className = 'seg'; serv.hidden = bg.hidden = top.hidden = pic.hidden = head.hidden = tabs.hidden = say.hidden = ctl.hidden = true; main.append(serv, bg, top, tabs, say, size); live.append(ctl); pvc.append(pic); lib.prepend(head);
  pvc.querySelector('h3').insertAdjacentHTML('beforeend', '<button id="vw_back" class="vwo">‹ Live</button><button id="vw_go" class="vwo on">Send live</button>');
  let now = 'lamp', liveKey = '';
  // OpenLP: the panels on the right open and close with a click on their name
  const PANEL = { bg: bg.querySelector('h3'), scr: scr.querySelector('h3') }, shut = new Set((localStorage.gshut ?? 'scr').split(',').filter(Boolean));
  const fold = () => { for (const [k, h] of Object.entries(PANEL)) { const off = now === 'openlp' && shut.has(k); root.toggleAttribute('data-no' + k, off); h.querySelector('.vwt').textContent = off ? '▸' : '▾'; h.querySelector('.vwt').setAttribute('aria-expanded', !off); } };
  for (const [k, h] of Object.entries(PANEL)) { h.insertAdjacentHTML('beforeend', '<button class="vwo vwt" title="Open or close"></button>'); h.addEventListener('click', () => { if (now !== 'openlp') return; shut.has(k) ? shut.delete(k) : shut.add(k); localStorage.gshut = [...shut].join(); fold(); }); }
  const split = () => now !== 'lamp', one = () => now === 'freeshow' || now === 'churchfront', side = () => now === 'openlp', simple = () => now === 'simple', turns = () => now === 'churchfront' || simple(), isLive = () => same(cur, pv) && (pv.part || '') === (lvPart || '');   // one: Preview and Live take turns in the same place
  const mid = k => { if (k === 'pv') root.dataset.mid = 'pv'; else delete root.dataset.mid; };
  // Churchfront and Simple: the service and the library take turns on the left
  const left = k => { if (!turns()) return; root.dataset.left = k; (k === 'lib' ? lib : serv).prepend(tabs); tabs.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.l === k); b.setAttribute('aria-pressed', b.dataset.l === k); }); };
  // a tab of the library was chosen; true = nothing to open there, as it has a place of its own
  const library = v => { left('lib'); if (v !== 'bg' || !side()) return false; if (shut.has('bg')) PANEL.bg.click(); return true; };
  function set(v, brief) {   // brief: for the tour only, not remembered
    now = VIEWS[v] ? v : 'lamp'; if (!brief) { if (now === 'lamp') delete localStorage.gview; else localStorage.gview = now; if (!simple()) localStorage.gfull = now; }
    for (const [x, c] of Object.values(parts)) c.after(x);
    if (now === 'lamp') delete root.dataset.view; else root.dataset.view = now; delete root.dataset.left; mid('live');
    serv.hidden = head.hidden = !split(); top.hidden = now !== 'churchfront'; tabs.hidden = !turns(); say.hidden = ctl.hidden = !simple(); bg.hidden = !side(); pic.hidden = !side() && !simple(); main.append(tabs); (simple() ? $('#vw_nx') : pvc).append(pic);
    sizes();
    const sv = parts.serv[0], out = parts.out[0], bar = parts.bar[0], bgs = parts.bgs[0], on = () => ($('#rail .on') || { dataset: {} }).dataset.v;
    if (split()) {
      head.after(rail); serv.append(sv); sv.hidden = false; if (on() === 'serv' || side() && on() === 'bg') $('#rail [data-v=songs]').click();
      if (side()) { live.append(out); bg.append(bgs); bgs.hidden = false; } else if (simple()) { $('#vw_now').append(out); left('serv'); if (!'songs,bible,pres,media'.includes(on())) $('#rail [data-v=songs]').click(); } else { scr.querySelector('h3').after(out); if (now === 'freeshow') out.after(bar); else { top.append(bar); left('serv'); } }
      Services.dock();
    }
    if (!split()) sv.hidden = on() !== 'serv';
    if (!side()) bgs.hidden = on() !== 'bg';
    fold();
    renderLive(); renderPv(); $$('#mon_out video').forEach(x => x.play().catch(() => {})); draw();   // a video that is moved stops by itself
  }
  // what comes before or after the live slide: { x, i } in the same item, { s } for another item of the service, or nothing
  const step = d => {
    if (!cur) return null; if (SL(cur)[idx + d]) return { x: cur, i: idx + d }; if (!matches(svc[svcAt], cur)) return null;
    let n = svcAt + d; while (svc[n] && (talks(svc[n]) || gone(svc[n]))) n += d; return svc[n] ? { s: svc[n] } : null;
  };
  const words = t => { if (!t) return ''; if (t.s) return t.s.title; const s = SL(t.x)[t.i], k = kind(t.x); if (s.empty) return I18N.t('Empty slide'); const l = k === 'song' ? Chords.plain((s.lines || [])[0] || '') : (s.text || '').split('\n')[0]; return (k === 'song' && Chords.starts(SL(t.x), t.i) ? Chords.short(s.name) + ' · ' : '') + (l.trim() || I18N.t('Slide {}').replace('{}', t.i + 1)); };
  for (const id of ['#prev', '#next']) $(id).insertAdjacentHTML('beforeend', '<small data-raw></small>');
  // on the Prev and Next buttons: the first words of the slide each one goes to. The next slide has a mark as well
  function around() {
    if (!one() && !simple()) return; const a = step(-1), b = step(1); $('#prev small').textContent = words(a); $('#next small').textContent = words(b);
    $$('#lvgrid .card').forEach(c => { const f = c.closest('.fi'), nx = !!b && (b.x ? +c.dataset.i === b.i && (!f || f.classList.contains('cur')) : !!f && svc[+f.dataset.s] === b.s && c.dataset.i === '0'); c.classList.toggle('nx', nx); if (nx) c.dataset.nx = I18N.t('Next'); else delete c.dataset.nx; if (c.classList.contains('on')) c.dataset.lv = I18N.t('Live'); });
    if (simple()) guide(b);
  }
  // Simple: one line that says what to do now
  const T = (t, x) => I18N.t(t).replace('{}', () => x);
  function guide(b) {
    const s = cur && SL(cur)[idx], open = $('#out').classList.contains('on'), hid = clr && !blank;
    $('#vw_tip').textContent = !window.lamp || open ? !cur ? T(svc.length ? 'Click the first song on the left. It shows on the screen at once.' : 'Press “Library” on the left, then click a song. It shows on the screen at once.')
      : blank ? T('The screen is black. Press “Bring it back” when you are ready.') : hid ? T('The words are hidden. Press “Show the words” when you are ready.')
      : s && s.empty ? T('“{}” is ready. Press Next to show the first words.', ttl(cur)) : b && b.s ? T('This is the last slide. Press Next to go on to “{}”.', b.s.title) : !b ? T('This is the last slide. Click the next song when you are ready.')
      : T(kind(cur) === 'song' ? 'Press Next as they start to sing the last line.' : 'Press Next for the next slide.') : T('First, press “Open the projector”.');
    $('#vw_pj').textContent = T(open ? 'Close the projector' : 'Open the projector'); $('#vw_pj').classList.toggle('on', !open);
    $('#vw_hd').textContent = T(hid ? 'Show the words' : 'Hide the words'); $('#vw_hd').classList.toggle('on', hid); $('#vw_bk').textContent = T(blank ? 'Bring it back' : 'Black screen'); $('#vw_bk').classList.toggle('on', blank);
    $('#vw_ne').disabled = !cur && !svc.length; $('#vw_pr').disabled = !step(-1); $('#vw_nt').textContent = b && b.s ? b.s.title : ''; $('#vw_ed').disabled = kind(cur) !== 'song';
  }
  $('#vw_ed').onclick = () => SimpleEdit.open(cur.id, (SL(cur)[idx] || {}).name); $('#vw_pj').onclick = () => $('#out').click(); $('#vw_hp').onclick = () => Tour.simple(); $('#vw_all').onclick = () => set(localStorage.gfull || 'lamp');
  $('#vw_pr').onclick = () => prev(); $('#vw_ne').onclick = () => cur ? next() : goItem(near(0, 1), 0); $('#vw_hd').onclick = () => setMode(clr && !blank ? 'show' : 'clear'); $('#vw_bk').onclick = () => setMode(blank ? 'show' : 'black');
  new MutationObserver(() => { if (simple()) guide(step(1)); }).observe($('#out'), { attributeFilter: ['class'] });
  // FreeShow and Churchfront: the library is as large as it is dragged (a double click goes back)
  const SIZE = { freeshow: ['--vlib', () => [170, innerHeight - 260]], churchfront: ['--vleft', () => [230, innerWidth - 620]] }; let kept = {}; try { kept = JSON.parse(localStorage.gvsz || '{}'); } catch {}
  function sizes() { size.hidden = !SIZE[now]; for (const [v, [name, lim]] of Object.entries(SIZE)) { const [a, b] = lim(); if (kept[v]) main.style.setProperty(name, Math.max(a, Math.min(b, kept[v])) + 'px'); else main.style.removeProperty(name); } size.setAttribute('aria-orientation', now === 'freeshow' ? 'horizontal' : 'vertical'); }
  const resize = px => { if (px) kept[now] = Math.round(px); else delete kept[now]; localStorage.gvsz = JSON.stringify(kept); sizes(); fitCards('#lvgrid'); fitCards('#pvgrid'); }, area = () => (now === 'freeshow' || root.dataset.left === 'lib' ? lib : serv).getBoundingClientRect();
  size.tabIndex = 0; size.setAttribute('role', 'separator'); size.setAttribute('aria-label', 'Size of the library'); size.title = 'Drag to change the size. Double-click to go back.'; size.ondblclick = () => resize(0); addEventListener('resize', sizes);
  size.onpointerdown = e => { e.preventDefault(); size.setPointerCapture(e.pointerId); size.onpointermove = m => { const r = area(); resize(now === 'freeshow' ? r.bottom - m.clientY : m.clientX - r.left); }; size.onpointerup = size.onpointercancel = () => { size.onpointermove = null; }; };
  size.onkeydown = e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const r = area(); resize((now === 'freeshow' ? r.height : r.width) + d * 24); };
  // a slide as a picture. OpenLP: the one in Preview. Simple: the one that comes next
  function shot() {
    if (pic.hidden) return; let n = simple() ? step(1) || {} : { x: pv, i: pvs }; if (n.s) n = { x: itemX(n.s), i: 0 };   // the next item of the service
    const x = n.x, k = kind(x), s = SL(x)[n.i], box = pic.querySelector('.mon');
    const h = !s ? '' : k === 'pres' ? slideMon(s, x).replace(/^<div class="mon">|<\/div>$/g, '') : k === 'media' ? monBg(x, 'ct') : stillBg(effBgOf(s, x, n.i)) + `<div class="in tx"><div>${Chords.html(s, 0, false, false, '', true)}</div></div>`;
    setHtml(box, h); const st = s && styleFor(x), b = st && box.querySelector('.in:not(.full)'); if (b) { Chords.textStyle(b, st); Chords.fitLines(b, 5.06 * Chords.styleSize(st), .8, 'cqw'); } paintStills();
  }
  // the service was looked at while something else is live: the whole service is shown until something else goes live
  let looked = null; const curKey = () => cur ? kind(cur) + cur.id + ':' + (lvPart || '') : '';
  const drawn = () => { if (!split()) return; const k = cur ? kind(cur) + cur.id + ':' + lvPart + ':' + idx : ''; if (k !== liveKey) { liveKey = k; if (cur) mid('live'); } around(); shot(); };
  const look = () => { if (simple()) { if (pv && (pv.part || !pv.bible)) { pvs = 0; sendPv(); } return; }   // a Bible passage goes live with its own button, once the verses are chosen
    if (!one()) return; const n = pv && pv.part && flowOn ? svc.findIndex(s => s.k === pv.part) : -1; if (n < 0) return mid(pv && !isLive() ? 'pv' : 'live');
    looked = curKey(); renderLive(); mid('live'); const f = $(`#lvgrid .fi[data-s="${n}"]`); if (f) inView(f, { block: 'start' }); };   // an item of the service: the whole service, from that item on   // something was clicked in the library or the service
  $('#vw_back').onclick = () => mid('live'); $('#vw_go').onclick = () => sendPv();
  tabs.onclick = e => { const b = e.target.closest('button'); if (b) left(b.dataset.l); };
  // Settings > General
  const card = el('div', 'vw_set', '<h4>Layout</h4><div id="vw_l"></div><p class="m" style="margin:10px 0 0">The same songs, slides and services, arranged in another way. What is live stays live when you change it. The FreeShow, OpenLP and Churchfront layouts follow the layouts of FreeShow, OpenLP and Churchfront Screens, with thanks. LAMP is not made by them or connected with them.</p>');
  card.className = 'stc'; card.dataset.for = 'slides'; card.style.marginBottom = '10px'; $('#st_ge').firstElementChild.after(card);
  const draw = () => { $('#vw_l').innerHTML = Object.entries(VIEWS).map(([k, [name, about, , r]]) => `<button data-w="${k}" aria-pressed="${k === now}"${k === now ? ' class="now"' : ''}><svg viewBox="0 0 60 36" aria-hidden="true">${r.map(([x, y, w, h, c]) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5"/>`).join('')}</svg><b data-raw>${name}</b><span class="m">${about}</span></button>`).join(''); };
  card.onclick = e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.w); if (simple()) { std.close(); if (!localStorage.gsimple) { localStorage.gsimple = 1; Tour.simple(); } } else $(`#vw_l [data-w=${now}]`).focus(); };
  draw(); if (VIEWS[localStorage.gview] && localStorage.gview !== 'lamp') set(localStorage.gview);
  return { set, look, drawn, shot, library, get side() { return side(); }, get split() { return split(); }, get one() { return one(); }, get inService() { return looked === curKey(); }, get click() { return now === 'freeshow'; }, get now() { return now; } };
})();
