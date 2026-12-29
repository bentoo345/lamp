// Drag songs, Bible verses, presentations, media and music into the service, in every layout. The rows of a service are put in order by dragging too (dragList in live.js).
// Where the library and the service take turns in one place, hold what you drag over Service and it opens. Everything goes through grab (live.js), so a finger works as well as a mouse.
(() => {
  const many = (k, id, list) => S[k].set.has(id) && S[k].set.size > 1 ? list.filter(x => S[k].set.has(x.id)) : list.filter(x => x.id === id);   // several chosen: all of them come along
  const passage = async (bookId, verses) => {
    const r = await api('/api/bible/passage', { method: 'POST', body: JSON.stringify({ ver: bb.res.ver || bb.ver, ver2: bVer2(), bookId, verses, per: $('#bper').value, nums: $('#bnum').checked }) });
    if (!r.id) { toast(r.error || 'Could not make the slides', 1); return []; }
    cache.delete('pres:' + r.id); return [{ t: 'pres', id: r.id, title: r.title, sub: 'Bible' }];
  };
  // where a drag can start: the list, one thing in it, and what that is -> [its name, the items for the service (or a promise of them)]
  const FROM = [
    ['#list', '.row', el => { const l = many('songs', +el.dataset.id, songs); return [l, () => l.map(songItem)]; }],
    ['#plist', '.row', el => { const l = many('pres', +el.dataset.id, pres); return [l, () => l.map(presItem)]; }],
    ['#mgrid', '.mc', el => { const l = many('media', +el.dataset.id, GR.media.list()); return [l, () => l.map(mediaItem)]; }],
    ['#mulist', '.row', el => { const l = allm.filter(m => m.id === +el.dataset.id); return [l, () => l.map(Music.item)]; }],
    ['#bres', '.vr', el => {
      const k = bk(el.dataset.c, el.dataset.v); if (!bb.sel.has(k)) { bb.sel = new Set([k]); bb.anchor = k; $$('#bres .vr').forEach(x => x.classList.toggle('sel', x === el)); bBar(); }
      const v = bSelList(), id = bb.res.bookId; return [[{ title: bb.res.book + ' ' + v[0].join(':') + (v.length > 1 ? ' +' + (v.length - 1) : '') }], () => passage(id, v)]; }],
    ['#bres', '.vh', el => { const x = bb.res.results[$$('#bres .vh').indexOf(el)]; return x ? [[{ title: x.book + ' ' + x.chapter + ':' + x.verse }], () => passage(x.bookId, [[x.chapter, x.verse]])] : null; }]
  ];
  const TAB = '#rail [data-v=serv], #vw_tabs [data-l=serv]', rows = () => $$('#svc .row');
  const wipe = () => { rows().forEach(x => x.classList.remove('dropa', 'dropb')); $$('.dropin').forEach(x => x.classList.remove('dropin')); };
  // what is under the pointer: the Service button, one of the services in the list, a place in the open service, or nothing
  const aim = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
    const tab = el.closest(TAB); if (tab) return { tab };
    const sv = el.closest('#sv_list .svr'); if (sv) return { sv };
    if (!el.closest('#v_serv, #vw_serv')) return null; if ($('#sv_flow').hidden) return { ask: 1 };
    return { at: rows().filter(x => { const r = x.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; }).length };
  };
  const show = a => {
    wipe(); if (!a) return; if (a.tab || a.sv) return (a.tab || a.sv).classList.add('dropin'); if (a.ask) return $('#sv_home').classList.add('dropin');
    const l = rows(); if (!l.length) $('#svc').classList.add('dropin'); else if (a.at < l.length) l[a.at].classList.add('dropb'); else l[l.length - 1].classList.add('dropa');
  };
  async function drop(a, get) {
    const items = await get(); if (!items.length) return; const open = Services.open;
    if (a.sv && !(open && open.uid === a.sv.dataset.u)) return Services.put(a.sv.dataset.u, items);   // another service than the open one
    if (!open) return Services.add(items);   // asks which one
    const ks = items.map(x => x.k = Math.random().toString(36).slice(2, 10)), at = Math.min(a.at ?? svc.length, svc.length);
    svc.splice(at, 0, ...items); if (svcAt >= at) svcAt += items.length; renderLive(); $$('#svc .row').slice(at, at + items.length).forEach(x => x.scrollIntoView({ block: 'nearest' }));
    Services.told(items.length === 1 ? '“' + items[0].title + '”' : I18N.t(items.length + (items.every(x => x.t === 'song') ? ' songs' : ' items')), Services.label(), () => { svcKeep(s => !ks.includes(s.k)); renderLive(); });
  }
  for (const [box, sel, what] of FROM) $(box).addEventListener('dragstart', e => e.preventDefault());
  for (const box of new Set(FROM.map(f => f[0]))) $(box).addEventListener('pointerdown', e => {
    if (e.target.closest('button,input,a')) return; const f = FROM.find(f => f[0] === box && e.target.closest(f[1])); if (!f) return;
    const el = e.target.closest(f[1]); let got = null, a = null, wait = 0, over = null, back = null;
    const spring = t => {   // held over the Service button: it opens, and afterwards the library comes back
      if (t === over) return; clearTimeout(wait); over = t; if (!t) return;
      wait = setTimeout(() => { const was = $('#rail .on'); t.click(); Services.dock(); back = () => t.closest('#rail') ? was && was.click() : $('#vw_tabs [data-l=lib]').click(); }, 450);
    };
    grab(e, {
      begin() { got = f[2](el); if (!got || !got[0].length) return false; document.body.classList.add('dragadd'); return got[0].length > 1 ? I18N.t(got[0].length + (box === '#list' ? ' songs' : ' items')) : got[0][0].title || got[0][0].name; },
      scroll: () => $('#sv_flow').hidden ? $('#sv_list') : $('#svc'),
      move(ev) { a = aim(ev); spring(a && a.tab); show(a); },
      end(ok) { clearTimeout(wait); wipe(); document.body.classList.remove('dragadd'); if (ok && a) drop(a, got[1]); if (back) setTimeout(back, 10); }
    });
  });
})();
