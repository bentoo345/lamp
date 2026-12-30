// A background on one slide: drag it from Backgrounds onto a slide drawn as a picture (FreeShow and Churchfront layouts), or right-click a slide in any layout.
// It goes on until the next slide that has one, so the first slide is enough for a whole song. The rule is slideBg in chords.js.
(() => {
  // the card under something, and what it belongs to
  const at = el => {
    const c = el && el.closest && el.closest('#lvgrid .card, #pvgrid .card'); if (!c) return null;
    const f = c.closest('.fi'), live = !!c.closest('#lvgrid'), s = f && !f.classList.contains('cur') && svc[+f.dataset.s], x = s ? itemX(s) : live ? cur : pv; if (!x) return null;
    return { c, x, i: +c.dataset.i, part: s ? s.k : live ? lvPart : x.part || '' };
  };
  // null = it can have one; otherwise why not
  const cannot = ({ x, i }) => kind(x) === 'media' ? 'A picture or video fills the screen, so it has no background.' : kind(x) === 'pres' && !x.timer && (x.slides[i].img || x.slides[i].els && !x.slides[i].clear) ? 'This slide has a design of its own, so a background would not show.' : null;
  const onSlide = (sl, i, marks) => Object.keys(marks).filter(k => { const m = Chords.slideBg(sl, i, { [k]: 'none' }, () => true); return m && m.at === i; });
  // bg: a media number, 'none', or null to go back to what is behind the slide otherwise
  async function put(o, bg) {
    const no = cannot(o); if (no) return toast(I18N.t(no), 1);
    const { x, i, part } = o, it = part && svc.find(s => s.k === part);
    if (kind(x) === 'pres' && x.timer) { if (!it) return; if (bg) it.bg = bg; else delete it.bg; renderLive(); if (isLv(svc.indexOf(it))) goItem(svc.indexOf(it), 0); return; }
    if (kind(x) === 'pres') {   // each slide keeps its own, so the slides after it that looked the same change with it
      const p = await api('/api/pres/' + x.id), was = p.slides.map(s => s.bg == null || s.bg === '' ? null : s.bg), old = was[i];
      for (let n = i; n < p.slides.length && was[n] === old; n++) if (!cannot({ x: p, i: n })) p.slides[n].bg = bg;
      const save = async q => { await api('/api/pres', { method: 'POST', body: JSON.stringify(q) }); cache.delete('pres:' + x.id); if (isK(pv, 'pres', x.id)) { pv = { ...pv, slides: q.slides }; renderPv(); } renderLive(); };
      await save(p); return toast(done(bg), 0, () => save({ ...p, slides: p.slides.map((s, n) => ({ ...s, bg: was[n] })) }));
    }
    const before = { slides: { ...(gset.slideBg || {})[x.id] }, own: (gset.songBg || {})[x.id], part: it && it.bg }, sl = SL(x), marks = { ...before.slides };
    onSlide(sl, i, marks).forEach(k => delete marks[k]);
    const own = async v => { await setLook({ songId: x.id, songBg: v == null ? null : v, keep: 1 }); };
    const here = v => { if (v == null) delete it.bg; else it.bg = v; renderLive(); renderPv(); };
    if (i) { if (bg != null) marks[Chords.slideKey(sl, i)] = bg; }
    else if (it && it.bg) here(bg); else await own(bg);   // the first slide: behind the whole song
    await setLook({ songId: x.id, slides: marks });
    toast(done(bg), 0, async () => { if (it && !i && before.part) here(before.part); else if (!i) await own(before.own); await setLook({ songId: x.id, slides: before.slides }); });
  }
  const done = bg => I18N.t(bg == null ? 'Background removed from this slide' : 'Background changed from this slide on');
  // ---- right-click
  const menu = e => {
    const o = at(e.target); if (!o) return; const { x, i } = o, k = kind(x), s = SL(x)[i];
    const can = (k === 'song' || k === 'pres' && !x.timer && !x.bible) && x.id, open = () => k === 'pres' ? editPres(x.id, i) : View.now === 'simple' ? SimpleEdit.open(x.id, s.name) : edit(x.id, null, s.empty ? null : { name: s.name, line: (s.lines || [])[0] }), first = can ? [['Edit this slide', 'e']] : [];
    if (cannot(o)) return first.length && Services.pop(e, first, open);
    const now = kind(o.x) === 'song' ? onSlide(SL(o.x), o.i, (gset.slideBg || {})[o.x.id] || {}).map(k => gset.slideBg[o.x.id][k])[0] ?? (o.i ? null : (gset.songBg || {})[o.x.id]) : o.x.slides[o.i].bg;
    Services.pop(e, [...first, ['Background from this slide on', 'g', now ? bgSays(now) : ''], ...(now ? [['Remove this background', 'x']] : [])], a => a === 'e' ? open() : a === 'x' ? put(o, null)
      : Services.pick(ttl(o.x), 'Behind this slide and the ones after it, until a slide with another background.', now, 'Same as before', 0, v => put(o, v || null)));
  };
  $('#lvgrid').oncontextmenu = $('#pvgrid').oncontextmenu = menu;
  // ---- drag. With the pointer, as the other lists do: a web view does not always pass on the browser's own drag and drop
  const box = $('#bgrid'); box.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('pointerdown', e => {
    const m = e.target.closest('.mc'); if (!m || e.button || !View.one || e.target.closest('button')) return;
    const id = +m.dataset.id; let over = null;
    const mark = c => { if (over === c) return; if (over) over.classList.remove('dropbg'); over = c; if (c) c.classList.add('dropbg'); };
    grab(e, {
      begin: () => m.querySelector('.tw').cloneNode(true), scroll: () => $('#lvgrid'),
      move: ev => { const o = at(document.elementFromPoint(ev.clientX, ev.clientY)); mark(o && o.c); },
      end: ok => { const o = ok && over && at(over); mark(null); if (o) put(o, id); }
    });
  });
})();
