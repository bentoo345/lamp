// The service that is open, Preview, Live and the Screens preview, and moving through them.

// ---- service
function toast(msg, plain, undo, says) {   // says: another word on the button than Undo
  const t = $('#toast');
  t.textContent = (plain ? '' : '✓ ') + msg;
  t.classList.toggle('act', !!undo);
  if (undo) {
    const b = document.createElement('button');
    b.textContent = says || 'Undo';
    b.onclick = () => { t.classList.remove('on', 'act'); undo() };
    t.append(b)
  }
  t.classList.add('on');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('on', 'act'), says ? 20000 : undo ? 9000 : 2400)
}
function svcAdd(...items) { svc.push(...items); renderLive() }   // to the service that is open; the + buttons ask which service first (Services.add)
function renderSvc() {
  setTimeout(() => window.Sunday && Sunday.notes());
  for (const s of svc) if (!s.k) s.k = Math.random().toString(36).slice(2, 10);
  localStorage.gset = JSON.stringify(svc);
  localStorage.gsat = svcAt;
  if (window.Services) { Services.changed(); setTimeout(Services.tick); }
  const nx = nextOf();
  let no = 0;
  setHtml($('#svc'), svc.map((s, i) => {
    const t = svcT(s), note = s.note ? `<div class="nt" data-raw title="${E(s.note)}">${E(s.note)}</div>` : '', more = '<button class="mo" data-a="more" title="More" aria-haspopup="true">⋯</button>';
    if (t === 'head') return `<div class="row rt hd" data-i="${i}"><div class="ti"><b>${E(s.title)}</b>${note}</div>${s.mins ? `<button class="htk" data-tk="${E(s.k)}" data-n="${+s.mins}" data-raw title="${E(I18N.t('Start the speaker’s timer now. It also starts by itself with the first item under this heading'))}"></button>` : ''}${more}</div>`;
    const lv = isLv(i);
    return `<div class="row rt${lv?' on':''}" data-i="${i}"><span class="no">${++no}</span><div class="ti"><b>${E(s.title||'Countdown')}</b><small>${E(svcSub(s))}</small>${note}</div>${lv?'<i class="tg lv">Live</i>':i===nx?'<i class="tg nx">Next</i>':''}${more}</div>`
  }).join('') || '<p class="m">Nothing here yet. Drag songs, Bible verses, presentations, media or music here, or press + beside them.</p>')
}
// the parts of a service that can have a background of their own; a heading's goes behind everything under it
const hasBg = s => ['song', 'timer', 'head'].includes(svcT(s)) || svcT(s) === 'pres' && s.sub === 'Bible';
const isLv = i => i === svcAt && matches(svc[i], cur),
  nextOf = () => {
    if (!matches(svc[svcAt], cur)) return -1;
    for (let n = svcAt + 1; n < svc.length; n++) if (!talks(svc[n]) && !gone(svc[n])) return n;
    return -1
  };
const liveSvc = i => goItem(i, 0);
const previewSvc = s => svcT(s) === 'song' ? preview(s.id, false, s.order || null, s) : svcT(s) === 'pres' ? previewPres(s.id, s) : svcT(s) === 'media' ? previewMedia(s.id, s) : 0;
$('#svc').onclick = e => {
  const r = e.target.closest('.row');
  if (!r) return;
  const i = +r.dataset.i;
  if (e.target.closest('[data-tk]')) return Services.timeHead(svc[i].k);
  if (e.target.closest('button')) return Services.menu(i, e);
  if (dbl('v' + svc[i].k)) return liveSvc(i);
  previewSvc(svc[i]);
  const f = $(`#lvgrid .fi[data-s="${i}"]`);
  if (f) inView(f, { block: 'start' })
};
// Every drag in the window: with a mouse after 6 pixels, with a finger after holding still for a moment, so that lists can still be scrolled. Pointer events, as a web view does not always pass on the browser's own drag and drop.
// begin() -> what to show beside the pointer (words or a picture), or false for no drag; move(event); end(dropped); scroll() -> a list that scrolls by itself near its top and bottom. Esc gives up
function grab(e, { begin, move, end, scroll }) {
  if (e.button) return;
  const x0 = e.clientX, y0 = e.clientY, finger = e.pointerType === 'touch';
  let on = false, last = e, g = null, hold = 0, tm = 0;
  const start = () => {
    const what = begin();
    if (what === false) return stop();
    on = true;
    g = document.createElement('div');
    g.id = 'dragged';
    if (typeof what === 'string') g.textContent = what; else g.append(what);
    document.body.append(g);
    document.body.classList.add('dragging1');
    tm = setInterval(() => {
      let p = scroll && scroll();
      while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      if (!p) return;
      const q = p.getBoundingClientRect(), y = last.clientY, d = last.clientX < q.left || last.clientX > q.right ? 0 : y < q.top + 36 ? -9 : y > q.bottom - 36 ? 9 : 0;
      if (d) { p.scrollTop += d; move(last) }
    }, 16);
    go1(last)
  };
  const go1 = ev => { g.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 12}px)`; move(ev) };
  const mv = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (!finger && !ev.buttons) return done(false);   // let go where the window could not see it (losing the focus is no sign of that: the slide editor takes it while it loads)
    last = ev;
    if (on) { ev.preventDefault(); return go1(ev) }
    if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
    finger ? stop() : start()   // a finger that moves at once is scrolling
  };
  const still = ev => { if (on) ev.preventDefault() }, esc = ev => { if (on && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); done(false) } };
  const stop = () => {
    clearTimeout(hold);
    clearInterval(tm);
    removeEventListener('pointermove', mv);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', off);
    removeEventListener('touchmove', still);
    removeEventListener('contextmenu', still, true);
    removeEventListener('keydown', esc, true)
  };
  const done = ok => {
    stop();
    if (!on) return;
    on = false;
    g.remove();
    document.body.classList.remove('dragging1');
    const eat = c => { c.stopPropagation(); c.preventDefault() };   // the click that follows is not a click on the row
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 0);
    end(ok)
  };
  const up = () => done(true), off = () => done(false);
  addEventListener('pointermove', mv);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', off);
  addEventListener('keydown', esc, true);
  if (finger) { hold = setTimeout(start, 350); addEventListener('touchmove', still, { passive: false }); addEventListener('contextmenu', still, true) }
}
// drag a row of `box` to another place: a line shows where it will land; move(from, to) does it
function dragList(box, sel, move, name) {   // name: what to call a row that has boxes to type in; those are left alone
  box.addEventListener('pointerdown', e => {
    const r = e.target.closest(sel);
    if (!r || e.target.closest(name ? 'button,input,select,textarea' : 'button')) return;
    const from = +r.dataset.i, rows = () => [...box.querySelectorAll(sel)], wipe = () => rows().forEach(x => x.classList.remove('dropb', 'dropa', 'dragging'));
    let to = -1;
    grab(e, {
      begin: () => name ? name(from) : (r.querySelector('b') || r).textContent,
      scroll: () => box,
      move: ev => {
        const l = rows();
        wipe();
        if (l[from]) l[from].classList.add('dragging');
        to = l.filter((x, i) => { const q = x.getBoundingClientRect(); return i !== from && ev.clientY > q.top + q.height / 2 }).length;
        if (to !== from) l[to].classList.add(to < from ? 'dropb' : 'dropa')
      },
      end: ok => { wipe(); if (ok && to >= 0 && to !== from) move(from, to) }
    })
  })
}
const svcMove = (a, b) => {
  const was = svc[svcAt];
  svc.splice(b, 0, svc.splice(a, 1)[0]);
  svcAt = was ? svc.indexOf(was) : -1;
  renderLive()
};
dragList($('#svc'), '.row', svcMove);
// ---- preview (songs, presentations or media). at: the item of the service it was opened from; without one it is from the library
async function preview(id, useQ, order, at) {
  const got = await api('/api/songs/' + id);
  if (!got.id) return toast('That song is no longer in the library', 1);
  pv = inPlan(at ? asPart(got, at) : got, order !== undefined ? order : at ? at.order || null : planOf(id), at ? at.lang : planOf(id, 'lang'));
  const q = useQ ? $('#q').value.trim() : '';
  pvs = q ? Chords.matchSlide(pv.body, q) : 0;
  renderPv();
  if (window.View) View.look();
  markSongs();
  renderPres();
  renderMedia();
  const c = $('#pvgrid .sel');
  c && inView(c, { block: 'center' })
}
async function previewPres(id, at) {
  const r = await api('/api/pres/' + id);
  if (!r.id) return;
  pv = at ? asPart(r, at) : r;
  pvs = 0;
  renderPv();
  if (window.View) View.look();
  markSongs();
  renderPres();
  renderMedia()
}
function previewMedia(id, at) {
  pv = at ? asPart(mById(id), at) : mById(id);
  pvs = 0;
  renderPv();
  if (window.View) View.look();
  markSongs();
  renderPres();
  renderMedia()
}
function renderPv() {
  const k = kind(pv), sl = SL(pv);
  $('#pvt').textContent = ttl(pv);
  $('#pvc').classList.toggle('on', pvChords);
  $('#pvc').hidden = $('#lps').hidden = !!pv && k !== 'song';
  $('#pvgrid').innerHTML = (k === 'song' ? sl.map((s, i) => card(s, i, i === pvs ? ' sel' : '', pvChords && !(window.View && View.side), first(sl, i), false, pv)).join('') : k === 'pres' ? sl.map((s, i) => pcard(s, i, i === pvs ? ' sel' : '', pv)).join('') : k === 'media' ? mcard(pv, ' sel', true) : '') || '<p class="m">Click a song, presentation or media item to preview it. Double-click to send it live.</p>';
  fitCards('#pvgrid');
  paintStills();
  if (window.View) View.shot()
}
// the same words stay live and selected when songs are split differently; presentations are not affected
$('#lps').onchange = e => {
  const v = +e.target.value, isS = x => kind(x) === 'song', at = (x, i) => SL(x).slice(0, i).reduce((n, s) => n + s.lines.length, 0);
  const find = (x, line, was) => {
      if (!was) return 0;
      let n = 0;
      const i = SL(x).findIndex(s => (n += s.lines.length) > line);
      return Math.max(0, i)
    },
    a = isS(cur) ? at(cur, idx) : 0,
    b = isS(pv) ? at(pv, pvs) : 0;
  localStorage.glps = v;
  Chords.lps = v;
  if (isS(pv)) pvs = find(pv, b, pvs);
  renderPv();
  const i = isS(cur) ? find(cur, a, idx) : idx;
  go({ lps: v, ...(i !== idx ? { slide: i, clear: clr } : {}) })
};
$('#pvc').onclick = () => {
  pvChords = !pvChords;
  localStorage.gpvc = pvChords ? '1' : '0';
  renderPv()
};
$('#pvgrid').onclick = e => {
  const c = e.target.closest('.card');
  if (!c) return;
  const i = +c.dataset.i;
  pvs = i;
  if (dbl('p' + i) || window.View && View.click) return sendPv();
  $$('#pvgrid .card').forEach((x, j) => x.classList.toggle('sel', j === i));
  if (window.View) View.shot()
};
function sendPv() {
  if (!pv) return;
  const k = kind(pv), part = pv.part && svc.some(s => s.k === pv.part) ? pv.part : '';
  if (part) svcAt = svc.findIndex(s => s.k === part);
  go(k === 'media' ? { mediaId: pv.id, part, blank: false } : same(cur, pv) && part === lvPart && (k !== 'song' || cur.body === pv.body) ? { slide: pvs, blank: false } : k === 'pres' ? { presId: pv.id, part, slide: pvs, blank: false } : { songId: pv.id, part, order: pv.order || null, lang: pv.lang || '', slide: pvs, blank: false })
}
// straight from the library: these have the default background, also when the same song is in the open service
async function liveSong(id, useQ) {
  const s = isK(pv, 'song', id) && !pv.part ? pv : inPlan(await api('/api/songs/' + id), planOf(id), planOf(id, 'lang')), q = useQ ? $('#q').value.trim() : '';
  pv = s;
  pvs = q ? Chords.matchSlide(s.body, q) : 0;
  renderPv();
  go({ songId: id, order: s.order || null, lang: s.lang || '', slide: pvs })
}
async function livePres(id) {
  const r = await api('/api/pres/' + id);
  if (!r.id) return;
  pv = r;
  pvs = 0;
  renderPv();
  go({ presId: id, slide: 0 })
}
function liveMedia(id) {
  const m = mById(id);
  if (!m) return;
  pv = m;
  pvs = 0;
  renderPv();
  go({ mediaId: id })
}
// ---- live
const go = o => {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'go', ...o }));
  else toast('LAMP is not connected yet, so that did nothing. Try again in a moment.', 1)
};
const cardsOf = (x, hk) => {
  const k = kind(x), sl = SL(x), h = hk && HK();
  return k === 'song' ? sl.map((s, i) => card(s, i, '', false, first(sl, i), h && h.sec && h.tags ? h : false, x)).join('') : k === 'pres' ? sl.map((s, i) => pcard(s, i, '', x)).join('') : k === 'media' ? mcard(x, '') : ''
};
// small tags on the live slide (and the next one) naming the screens that display it
function screenTags() {
  $$('#lvgrid .stg').forEach(x => x.remove());
  const a = $('#lvgrid .card.on');
  if (!a || !cur || !HK().scrTags || !window.ScreensUI) return;
  const sc = ScreensUI.shows(), sl = SL(cur), n = kind(cur) === 'pres' ? Chords.steps(sl[idx]) : 0, ni = kind(cur) === 'pres' && lvStep < n ? idx : idx + 1;
  const put = (card, list, cls) => {
    if (!card || !list.length) return;
    card.insertAdjacentHTML('beforeend', `<span class="stg">${list.map(x=>`<i class="${cls}">${E(x.name)}</i>`).join('')}</span>`)
  };
  put(a, sc.filter(x => x.now && !(blank && x.black)), '');
  if (ni !== idx) put([...a.parentNode.querySelectorAll('.card')].find(c => +c.dataset.i === ni), sc.filter(x => x.next && !(blank && x.black)), 'nx')
}
let lvAt = '';
const itemX = s => inPlan(asPart(itemData(svcT(s), svcT(s) === 'timer' ? s.k : s.id), s), s.order, s.lang);   // an item of the service, as it will be shown
function renderLive() {
  const inSvc = matches(svc[svcAt], cur), g = $('#lvgrid'), flow = flowOn && svc.length > 0 && (window.View && View.split ? View.one && (inSvc || !cur || View.inService) : !cur || inSvc);
  $('#lvt').textContent = ttl(cur);
  $('#flow').classList.toggle('on', flowOn);
  const nx = nextOf(),
    h = flow ? [...(window.Services && Services.open ? [`<div class="fs"><b data-raw>${E(Services.label(1))}</b></div>`] : []), ...svc.map((s, n) => {
      if (svcT(s) === 'head') return `<div class="fi hd" data-s="${n}"><b data-raw>${E(s.title)}</b>${s.note?`<div class="nt" data-raw>${E(s.note)}</div>`:''}</div>`;
      const x = inSvc && n === svcAt ? cur : itemX(s);
      return `<div class="fi t-${svcT(s)}" data-s="${n}"><div class="fh">${svc.slice(0,n+1).filter(x=>svcT(x)!=='head').length}. <span data-raw>${E(s.title)}</span><small>${E(svcSub(s))}</small>${inSvc&&n===svcAt?'<i class="tg lv">Live</i>':n===nx?'<i class="tg nx">Next</i>':''}${svcT(s)==='track'?`<button data-play="${n}">▶</button>`:''}</div>${s.note?`<div class="nt" data-raw>${E(s.note)}</div>`:''}${x?cardsOf(x,inSvc&&n===svcAt):''}</div>`
    })] : cardsOf(cur, true) || '<p class="m">Nothing live yet.</p>';
  if (flow) setList(g, h); else setHtml(g, h);   // same slides: no rebuild, so thumbnails do not reload
  $$('#lvgrid .fi').forEach(f => f.classList.toggle('cur', inSvc && +f.dataset.s === svcAt));
  $$('#lvgrid .card').forEach(c => {
    const f = c.closest('.fi'), i = +c.dataset.i, on = !!cur && i === idx && (!f || inSvc && +f.dataset.s === svcAt);
    c.classList.toggle('on', on);
    const p = f ? (inSvc && +f.dataset.s === svcAt ? cur : itemData(svcT(svc[+f.dataset.s]), svc[+f.dataset.s].id)) : cur;
    if (kind(p) === 'pres' && !p.timer) {
      const n = Chords.steps(p.slides[i]), chip = c.querySelector('.chip');
      if (chip) chip.textContent = 'Slide ' + (i + 1) + (n ? (on ? ` · click ${Math.min(lvStep,n)} of ${n}` : ` · ${n} click${n>1?'s':''}`) : '')
    }
  });
  fitCards('#lvgrid');
  syncCard();
  screenTags();
  const at = (flow ? svcAt : '') + ':' + (cur ? kind(cur) + cur.id : '') + ':' + idx, a = $('#lvgrid .card.on');
  if (a && at !== lvAt) inView(a, { block: 'nearest' });
  lvAt = at;
  if (window.Services) Services.live();
  if (window.View) View.drawn();
  if (window.Access) Access.live();
  renderOut();
  syncLive();
  renderSvc();
  renderVbar();
  renderPres();
  renderMedia()
}
// The live card is the projector in small: the same clicks have been made on it, and moving pictures are the very ones in the Screens preview, which keeps to the projector
let scAt = '';
function syncCard() {
  const on = $('#lvgrid .card.on'), ps = kind(cur) === 'pres' ? SL(cur)[idx] : null, at = cur ? kind(cur) + cur.id + ':' + idx : '';
  $$('#lvgrid .card').forEach(c => {
    if (c === on) return;
    if (c._st !== undefined) { c._st = undefined; Chords.whole(c) }
    c.querySelectorAll('canvas.mir.ct').forEach(x => x.remove())   // a background stays as it was when the slide left the screen: going back to its first picture looks as if the video starts again
  });
  if (on && ps && !ps.img && (on._st !== lvStep || at !== scAt)) {
    Chords.build(on, ps, lvStep, on._st === undefined || at !== scAt ? at !== scAt && !lvStep : lvStep === on._st + 1);
    on._st = lvStep
  }
  scAt = at;
  if (on) mirror()
}
// Runs with the screen only while a video is showing; otherwise it looks twice a second, which costs next to nothing
let mirT = 0;
function mirror() {
  const mon = cur && $('#lvgrid .card.on .mon');
  if (!mon) return false;
  const k = kind(cur), ps = k === 'pres' ? SL(cur)[idx] : null, im = k === 'media' ? cur : ps && ps.img ? mById(ps.img) || ps.im : null, m = im || bgNow;
  if (!m || m.type !== 'video') return false;
  const v = $(im ? '#mon_out>.in:not(.ghost) video' : '#mon_out>.mbl video');
  if (!v || v.readyState < 2 || v.seeking || !v.src.split('#')[0].endsWith('/media/' + m.file)) return;
  let c = mon.querySelector('canvas.mir');
  if (!c) {
    c = document.createElement('canvas');
    c.className = 'mb mir' + (im ? ' ct' : '');
    c.width = Math.min(640, v.videoWidth);
    c.height = Math.round(c.width * v.videoHeight / v.videoWidth);
    const p = mon.querySelector('.mb');
    p ? p.after(c) : mon.prepend(c)
  }
    else if (v.paused && c._t === v.currentTime && c._n > 8) return;
  c._n = c._t === v.currentTime ? (c._n || 0) + 1 : 0;
  c._t = v.currentTime;
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
}
(function turn(t) {
  if (t - mirT < 32) return requestAnimationFrame(turn);
  mirT = t === 1e15 ? 0 : t;
  if (mirror() === false) setTimeout(turn, 500, 1e15); else requestAnimationFrame(turn)
})(100);
$('#flow').onclick = () => {
  flowOn = !flowOn;
  localStorage.gflow = flowOn ? '1' : '0';
  lvAt = '';
  renderLive()
};
function renderVbar() {
  const v = kind(cur) === 'media' && (cur.type === 'video' || cur.type === 'youtube');
  $('#vbar').hidden = !v;
  if (!v) return;
  $$('#vbar button').forEach(b => {
    const d = b.dataset.v;
    if (d === 'play') b.textContent = vid.play ? '⏸\uFE0E Pause' : '▶\uFE0E Play'; else if (d !== 'rs') b.classList.toggle('on', !!vid[d])
  })
}
$('#vbar').onclick = e => {
  const d = e.target.dataset.v;
  if (d) go({ vid: d === 'play' ? { play: !vid.play } : d === 'rs' ? { restart: true } : d === 'loop' ? { loop: !vid.loop } : { mute: !vid.mute } })
};
// Live card and Screens follow Play / Pause / Restart (the Preview card just plays)
let liveRs = null;
function syncLive() {
  if (kind(cur) !== 'media') return;
  const on = vid.play && !blank && !desk, again = liveRs !== vid.rs;
  liveRs = vid.rs;
  $$('#mon_out iframe, #mon_stage iframe, #lvgrid .card.on iframe').forEach(f => {
    const send = (func, args = []) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    const run = () => send(on ? 'playVideo' : 'pauseVideo');
    f.onload = () => [800, 3000, 6000].forEach(ms => setTimeout(() => {
      run();
      send('unloadModule', ['captions']);
      send('unloadModule', ['cc'])
    }, ms));
    run();
    if (again) send('seekTo', [0, true])
  });
}
// where the projector is in this video, by LAMP's clock (it reports its place every few seconds)
function keepUp(v, loop, run) {
  const d = v.duration;
  if (!d || !isFinite(d) || v.seeking) return;
  let p = (vid.pos || 0) + (run ? (Date.now() + Chords.off - (vid.since || 0)) / 1000 : 0);
  p = loop ? p % d : Math.min(p, d - .05);
  const off = Math.abs(v.currentTime - p);
  if ((loop ? Math.min(off, d - off) : off) > .4) v.currentTime = Math.max(0, p)
}
function monVid(k) {
  const s = k === 'pres' ? SL(cur)[idx] || {} : null;
  for (const id of k === 'media' ? ['#mon_out', '#mon_stage'] : k === 'pres' && !s.hold ? ['#mon_out', '#mon_stage'] : []) {
    const v = $(id + '>.in:not(.ghost) video');
    if (!v) continue;
    v.muted = true;
    if (!v._k) { v._k = 1; v.addEventListener('loadedmetadata', () => v.isConnected && monVid(kind(cur))) }
    if (k === 'media') {
      v.loop = !!vid.loop;
      const run = vid.play && !blank && !desk;
      keepUp(v, v.loop, vid.play && !blank);
      run ? v.ended || v.play().catch(() => {}) : v.pause()
    } else { keepUp(v, !!s.loop, true); if (!v.ended) v.play().catch(() => {}) }
  }
}
function renderMode() {
  const m = desk ? 'desktop' : blank ? 'black' : clr ? 'clear' : 'show';
  $$('#mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m))
}
// The Screens preview keeps its background layer between slides, so a background video keeps playing and does not flash or restart
function setMon(el, bg, content, blank, full, fd, ly, tr, trd, b, clr) {
  if (!el._b) {
    el.innerHTML = '<div class="mbl"></div><div class="in"></div>';
    el._b = el.firstChild;
    el._c = el.lastChild;
    el._bh = el._ch = null
  }
  if (el._bh !== bg) {
    el._bh = bg;
    const nb = Chords.stage(bg);
    Chords.whenReady(nb, () => {
      if (el._bh !== bg) return;
      el._b.replaceChildren(...nb.childNodes);
      const v = el._b.querySelector('video');
      if (v) Chords.joinLoop(v, bgAt, Date.now() + Chords.off)
    })
  }
  el._b.style.transition = 'opacity ' + fd + 's linear';
  el._b.style.opacity = blank ? 0 : 1;   // background fades on Black, as on the projector
  const c = content,
    ts = full || el.classList.contains('st') ? null : el._st,
    key = JSON.stringify(ts || 0) + (full ? 'F' : ly ? 'L' : '') + (b ? b.id : '') + c,
    was = el._blank;
  el._blank = blank;
  el._c.style.transition = 'opacity ' + fd + 's linear';
  el._c.style.opacity = blank || clr ? 0 : 1;
  if (el._ch === key) {
    if (!el._busy) {
      if (b && b.step !== el._step) Chords.build(el._c, b.s, b.step, b.step === el._step + 1);
      el._step = b ? b.step : 0
    } else el._b2 = b;
    return
  }
  const first = el._ch == null, box = Chords.stage(ts && !ly && c ? `<div>${c}</div>` : c), n = el._n = (el._n || 0) + 1;
  el._ch = key;
  el._busy = true;
  el._b2 = b;
  Chords.whenReady(box, () => {
    if (n !== el._n) return;
    el._busy = false;
    const b = el._b2;
    el.toggleAttribute('data-iso', !bg);   // no background behind: cross-fade like the projector (no dip towards black)
    const type = tr && !blank && !was ? tr : fd > 0 ? 'fade' : 'none',
      sec = first || type === 'none' ? 0 : tr && type === tr ? trd : fd,
      old = sec ? (el._c.querySelectorAll('iframe').forEach(x => x.remove()), Chords.ghost(el._c)) : null;
    if (!sec) {
      [...el.children].forEach(x => x.classList.contains('ghost') && x.remove());
      el._c.getAnimations().forEach(a => a.cancel())
    }
    el._c.className = 'in' + (full ? ' full' : '') + (ly ? ' ly' : ts ? ' tx' : '');
    el._c.style.fontSize = '';
    el._c.replaceChildren(...box.childNodes);
    Chords.textStyle(el._c, ts);
    el._step = b ? b.step : 0;
    const z = Chords.styleSize(ts);
    if (ly) {
      const f = el._sl;
      if (f && Chords.lps > 0 && !el.classList.contains('st')) Chords.fitSong(el._c, f.sl, 5.06 * z, .8, 'cqw', f.key + JSON.stringify(ts));
      else Chords.fitLines(el._c, el.classList.contains('st') ? 3.4 : 5.06 * z, .8, 'cqw')
    }
      else if (ts && c) Chords.fitLines(el._c, 5.06 * z, .8, 'cqw');
    if (b) Chords.build(el._c, b.s, b.step, !b.step, sec);
    if (old) window.Access && Access.still ? old.remove() : Chords.animate(old, el._c, type, sec);
    if ((el.id === 'mon_out' || el.id === 'mon_stage') && cur) monVid(kind(cur))
  })
}
function renderOut() {
  try { renderOut1() } catch (e) {
    console.error('Screens preview:', e);
    if (!renderOut.warned) { renderOut.warned = 1; toast('Screens preview problem: ' + e.message) }
    for (const m of [$('#mon_out'), $('#mon_stage')]) {
      m._ch = null;
      [...m.children].forEach(x => x.classList && x.classList.contains('ghost') && x.remove())
    }
  }
}
const styleFor = it => {
  const st = gset.styles || {}, k = kind(it);
  const own = k === 'song' && (st.songs || {})[it.id];
  return k === 'song' ? (own && own.on !== false ? { ...st.song, ...own } : { ...st.song }) : k === 'pres' && it.bible ? st.bible || {} : null
};
function renderOut1() {
  const k = kind(cur), s = SL(cur)[idx];
  let bg = '', o = '', st = '', full = false;
  if (cur) {
    if (k === 'song' && s) { bg = monBg(bgNow, '', 1); o = Chords.html(s, 0, false, false, '', true) }
    else if (k === 'pres' && s) {
      if (s.els) {
        if (cur.timer) bg = monBg(bgNow, '', 1);
        o = Chords.picture(s, idFile(cur), 16 / 9);
        full = true
      } else if (s.img) {
        o = Chords.picture(s, null, 0, { im: mById(s.img), attrs: ' class="mb ct"' });
        full = true
      } else { bg = monBg(bgNow, '', 1); o = s.rv ? `<div>${Chords.textHtml(s)}</div>` : E(s.text || '') }
    }
    else if (k === 'media') { o = monBg(cur, 'ct', 1); full = true }
  }
  if (k === 'song' && s) st = Chords.html(s, 0, true); else if (k === 'pres' && s && !s.img) st = E(s.els ? Chords.richText(s) : s.text || '');
  const ps = k === 'pres' && s, tr = ps ? Chords.trans(s, cur) : '';
  $('#mon_out')._st = styleFor(cur);
  $('#mon_out')._sl = k === 'song' ? { sl: SL(cur), key: cur.id + ':' + (cur.body || '').length + ':' + Chords.lps } : null;
  setMon($('#mon_out'), bg, o, blank || desk, full, fadeS, k === 'song', tr, ps ? Chords.transTime(s, cur, fadeS) : 0, ps ? { s, step: lvStep, id: cur.id + ':' + idx } : null, clr && k !== 'media');
  const vis = k === 'media' && !!cur || k === 'pres' && s && !!(s.els || s.img);
  if (ps && !vis && s.rv) st = Chords.textHtml(s);
  setMon($('#mon_stage'), '', vis ? o : st, false, vis, 0, k === 'song', '', 0, ps ? { s, step: lvStep, id: cur.id + ':' + idx } : null);
  monVid(k);
  $('#ph').textContent = (phones ? phones + ' phone(s) connected' : 'No phones connected') + (url() ? ' · ' + url() : '');
  renderMode()
}
async function setMode(m) {
  if (m === 'desktop' && window.Sunday && Sunday.only('Desktop is left alone while you practise.')) return;
  if (m === 'desktop') {
    if (!window.lamp) return alert('Desktop mode works in the LAMP app: it hides the output window so your wallpaper shows on the projector display.');
    desk = await lamp.setDesktop(true);
    if (!desk) toast(I18N.t('Open the main screen first. Desktop then shows your wallpaper there.'), 1);
    return renderMode()
  }
  if (window.lamp && desk) desk = await lamp.setDesktop(false);
  go({ blank: m === 'black', clear: m === 'clear' });
  blank = m === 'black';
  clr = m === 'clear';
  renderMode();
  renderOut()
}
$('#mode').onclick = e => { const m = e.target.dataset.m; if (m) setMode(m) };
// Go to slide i of service item n
const talks = s => ['head', 'track'].includes(svcT(s)),
  gone = s => svcT(s) === 'head' || svcT(s) === 'timer' ? false : ['media', 'track'].includes(svcT(s)) ? mediaIn && !mById(s.id) : cache.get(svcT(s) + ':' + s.id) === false;
const near = (n, d) => {
  while (svc[n] && (talks(svc[n]) || gone(svc[n]))) { if (!talks(svc[n])) sayGone(svc[n]); n += d }
  return n
};   // the next item in that direction that can be shown (headings and music are passed over)
function sayGone(s) {
  if (svcT(s) !== 'media') { cache.delete(svcT(s) + ':' + s.id); itemData(svcT(s), s.id) }
  toast('“' + s.title + '” is no longer in the library', 1)
}   // looked up again, in case it has come back
function goItem(n, i, st) {
  const s = svc[n];
  if (!s || svcT(s) === 'head') return;
  if (gone(s)) return sayGone(s);
  const t = svcT(s);
  if (t === 'track') return Sunday.only('Music is not played while you practise.') || Music.play(s.id);
  svcAt = n;
  if (t === 'timer') return go({ timer: { k: s.k, title: s.title, mins: s.mins, until: s.until, bg: s.bg, auto: s.auto, font: s.font, size: s.size, color: s.color }, part: s.k, blank: false });
  go({ part: s.k, ...(t === 'song' ? { order: s.order || null, lang: s.lang || '' } : {}), [t === 'song' ? 'songId' : t === 'pres' ? 'presId' : 'mediaId']: s.id, slide: i, step: st || 0, blank: false })
}
const clicks = (x, i) => kind(x) === 'pres' ? Chords.steps(x.slides[i]) : 0;
let round = false;
function next() {
  if (!cur) {
    if (flowOn && svc.length && (!pv || $('#rail [data-v=serv]').classList.contains('on'))) return goItem(near(0, 1), 0);
    return sendPv()
  }
  if (lvStep < clicks(cur, idx)) return go({ step: lvStep + 1, blank: false });   // animation clicks come first
  if (idx < SL(cur).length - 1 || round) return go({ slide: idx + 1, blank: false });   // round: the last section is being repeated
  if (matches(svc[svcAt], cur)) goItem(near(svcAt + 1, 1), 0)
}
let backing = false;
async function prev() {
  if (!cur || backing) return;
  if (lvStep > 0 && clicks(cur, idx)) return go({ step: lvStep - 1, blank: false });
  if (idx > 0) return go({ slide: idx - 1, step: clicks(cur, idx - 1), blank: false });
  if (!matches(svc[svcAt], cur)) return;
  const n = near(svcAt - 1, -1), s = svc[n];
  if (!s) return;
  backing = true;   // back into the previous item, at its end
  try {
    if (svcT(s) === 'timer') return goItem(n, 0);
    const x = svcT(s) === 'media' ? mById(s.id) : inPlan(await api(`/api/${svcT(s)==='song'?'songs':'pres'}/${s.id}`), s.order, s.lang),
      last = x && x.id ? Math.max(0, SL(x).length - 1) : 0;
    if (x && x.id) goItem(n, last, clicks(x, last)); else sayGone(s)
  } finally { backing = false }
}
let offT;
const offline = on => {
  const e = $('#offl');
  if (!on) {
    clearTimeout(offT);
    offT = 0;
    return e && e.remove()
  }
  if (!offT) offT = setTimeout(() => {
    const d = document.createElement('div');
    d.id = 'offl';
    d.setAttribute('role', 'alert');
    d.textContent = 'Connection to LAMP lost. Trying again…';
    if (window.Parts && Parts.home) Parts.home(d);
    document.body.append(d)
  }, 1500)
};
function connect() {
  ws = new WebSocket('ws://' + location.host + (AWAY ? '/?desk' : ''));
  ws.onopen = () => { offline(false); ws.send('{"type":"once"}'); if (window.Team) Team.hello(); if (window.Sunday) Sunday.tell(); if (AWAY) return api('/api/info').then(i => { if (!(i.desk && i.desk.parts.includes('slides'))) location.replace('/join.html') }, () => {});   // its own fade and lines do not count
    ws.send('{"type":"main"}'); go({ fade: +(localStorage.gfade || 0), lps: LPS() }) };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'mic') return window.Mic && Mic.heard(m, ws); if (m.type === 'extras') return window.Extras && Extras.draw(m);
    if (m.type === 'pad') return window.Pad && Pad.play(m);
    if (m.type === 'part') return window.Parts ? Parts.hear(m) : (window.early = window.early || []).push(m); if (m.type === 'desks') return window.Join && Join.load();
    if (m.type === 'midi') { if (window.Midi) Midi.draw(m) } else if (m.type === 'heard') { if (window.Listen) Listen.heard(m) } else if (m.type === 'library') { if (window.Services) Services.library() } else if (m.type === 'kept') { if (window.Services) Services.kept(m) } else if (m.type === 'state') {
      if (!Chords.deck(m)) return ws.close();   // the slides that this window already has
      if (!!m.practice !== !!(window.Sunday && Sunday.practising)) return;   // sent just before practice began or ended
      Chords.off = m.now - Date.now();
      if (window.Services) Services.state(m);
      if (window.ScreensUI) ScreensUI.state(m); if (window.Pad) Pad.state(m);
      if (window.General) General.state(m);
      round = !!(m.loop && !m.cued && m.song); window.lastState = m; if (window.MDLine) MDLine(m);
      const ch = Chords.lps !== (m.lps || 0);
      Chords.lps = m.lps || 0;
      $('#lps').value = String(Chords.lps);
      if (ch) { pvs = 0; renderPv() }
      fadeS = +m.fade || 0;
      cur = m.song || m.pres || m.media || null;
      bgNow = m.bg || null;
      bgAt = m.bgAt || 0;
      svUid = m.svc || '';
      lvPart = m.part || '';
      baseBg = m.base || null;
      vid = m.vid || vid;
      idx = m.slide;
      lvStep = m.step || 0;
      if (cur) svcAt = svcIdx();
      blank = m.blank;
      if (window.Panic) Panic.heard(blank);
      clr = !!m.clear;
      if (document.activeElement !== $('#fade')) $('#fade').value = m.fade || 0;
      renderLive();
      if (window.Listen) { Listen.screens(m.screens || []); Listen.state() }
    } else if (window.Team && Team.hear(m)) {
    } else if (m.type === 'phones') { phones = m.n; renderOut() } else if (m.type === 'net') {
      info.ips = m.ips;
      renderOut();
      dispatchEvent(new Event('lamp-net'))
    }
  };
  ws.onclose = () => { offline(true); setTimeout(connect, 1000) }
}
$('#next').onclick = next;
$('#prev').onclick = prev;
$('#fade').onfocus = e => e.target.select();
$('#fade').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
$('#fade').onchange = e => {
  const v = Math.max(0, Math.min(10, parseFloat(e.target.value.replace(',', '.')) || 0));
  e.target.value = v;
  localStorage.gfade = v;
  go({ fade: v })
};
$('#lvgrid').onclick = e => {
  const pl = e.target.dataset.play;
  if (pl) return goItem(+pl);
  const c = e.target.closest('.card');
  if (!c) return;
  const f = c.closest('.fi'), i = +c.dataset.i;
  if (f && (+f.dataset.s !== svcAt || !matches(svc[svcAt], cur))) return goItem(+f.dataset.s, i);
  if (cur && i === idx && !blank && clicks(cur, i)) { if (lvStep < clicks(cur, i)) go({ step: ++lvStep }); return }   // the live slide clicked again: next animation click, no restart
  go({ slide: i, blank: false });
  idx = i;
  lvStep = 0;
  blank = false;
  renderLive()
};
