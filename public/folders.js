// Folders for songs, presentations and media (v3.4, server/folders.js). A button above each list says which one is open; the items are put into folders with a right-click.
window.Folders = (() => {
  const WORDS = { songs: 'All songs', pres: 'All presentations', media: 'All media' }, chosen = JSON.parse(localStorage.gfold || '{}'), post = b => api('/api/folders', { method: 'POST', body: JSON.stringify(b) }); let all = [];
  const plain = () => window.View && View.now === 'simple', of = k => all.filter(f => f.kind === k && f.id !== 'pinned'), at = k => !plain() && of(k).find(f => f.id === chosen[k]) || null;   // Simple has no folders: every song is there
  const only = (k, l) => { const f = at(k); if (!f) return l; const s = new Set(f.ids); return l.filter(x => s.has(x.id)); };
  // pinned presentations: always at the top. A folder that LAMP keeps itself (server/folders.js)
  const pins = () => new Set((all.find(f => f.id === 'pinned') || { ids: [] }).ids), first = l => { const p = pins(); return p.size ? [...l.filter(x => p.has(x.id)), ...l.filter(x => !p.has(x.id))] : l; }, pin = async (ids, on) => { if (took(await post({ id: 'pinned', [on ? 'add' : 'drop']: ids }))) renderPres(); };
  const btn = {}; for (const [k, before] of [['songs', '.lbar'], ['pres', '#plist'], ['media', '#mgrid']]) { const b = btn[k] = document.createElement('button'); b.className = 'fold'; b.dataset.k = k; b.setAttribute('aria-haspopup', 'menu'); const el = $(before); el.before(b); b.onclick = e => pick(k, e); }
  const ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7.500a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  const label = () => { for (const k in btn) { const f = at(k); btn[k].innerHTML = ICON + (f ? `<b data-raw>${E(f.name)}</b>` : `<span>${WORDS[k]}</span>`) + '<i aria-hidden="true">▾</i>'; btn[k].classList.toggle('on2', !!f); btn[k].hidden = AWAY && !of(k).length; } };
  const draw = k => k === 'songs' ? load() : k === 'pres' ? renderPres() : renderMedia(), show = (k, id) => { if (id) chosen[k] = id; else delete chosen[k]; localStorage.gfold = JSON.stringify(chosen); label(); S[k].set.clear(); return draw(k); };
  async function fetchAll() { const l = await api('/api/folders'); if (!Array.isArray(l)) return; const was = JSON.stringify(all); all = l; if (JSON.stringify(all) === was) return; label(); if (!chosen.pres) renderPres(); for (const k in WORDS) if (chosen[k]) draw(k); }
  const make = async k => { const n = await ask('Name of the folder', ''); if (n && n.trim()) { const r = await post({ kind: k, name: n }); if (took(r)) { await show(k, r.id); toast('Folder made. Right-click something in the list and choose Folders to put it in.', 1); } } };
  const took = r => { if (r.error) { toast(r.error, 1); return false; } all = r.folders; label(); return true; };
  function menu(e, items, fn) { const cm = $('#cm'), r = e.currentTarget.getBoundingClientRect(); e.stopPropagation(); cm.innerHTML = items.map(([t, a, n, raw]) => t === null ? '<hr>' : `<button data-a="${E(a)}"${a === 'del' ? ' class="danger"' : ''}><span${raw ? ' data-raw' : ''}>${E(t)}</span>${n === undefined ? '' : `<small data-raw>${n}</small>`}</button>`).join(''); cm.hidden = false; cm.style.left = Math.min(r.left, innerWidth - 230) + 'px'; cm.style.top = Math.max(4, Math.min(r.bottom + 4, innerHeight - cm.offsetHeight - 8)) + 'px'; cm.onclick = ev => { const b = ev.target.closest('button'); cm.hidden = true; if (b) fn(b.dataset.a); }; }
  function pick(k, e) {
    const f = at(k); menu(e, [[WORDS[k], ''], ...of(k).map(x => [x.name, 'f' + x.id, x.ids.length, true]), ...(AWAY ? [] : [[null], ['New folder…', 'new'], ...(f ? [['Rename this folder…', 'ren'], ['Delete this folder', 'del']] : [])])], async a => {
      if (a === 'new') await make(k);
      else if (a === 'ren') { const n = await ask('Name of the folder', f.name); if (n && n.trim()) took(await post({ id: f.id, name: n })); }
      else if (a === 'del') { if (took(await post({ id: f.id, remove: true }))) { await show(k, ''); toast('Folder deleted. What was in it is still in LAMP.', 0, async () => { const r = await post({ kind: k, name: f.name, add: f.ids }); if (took(r)) show(k, r.id); }); } }
      else show(k, a.slice(1)); });
  }
  // ---- which folders these things are in: a tick for each. Half a tick: only some of them are
  const d = document.createElement('dialog'); d.id = 'fod'; d.className = 'xf'; d.style.width = 'min(420px,96vw)'; d.innerHTML = '<h3 class="dh" id="fo_t">Folders</h3><p class="m" id="fo_m" data-raw style="margin:0 0 10px"></p><div id="fo_l"></div><div class="fon"><input id="fo_n" maxlength="80" placeholder="New folder" aria-label="New folder"><button id="fo_a">Add</button></div><div class="foot"><span class="grow"></span><button data-shut="fod" class="on">Done</button></div>'; document.body.append(d);
  let now = null; const list = () => { $('#fo_l').innerHTML = of(now.k).map(f => `<label><input type="checkbox" value="${E(f.id)}"> <span data-raw>${E(f.name)}</span></label>`).join('') || '<p class="m">No folders yet. Type a name below.</p>'; for (const c of $$('#fo_l input')) { const f = all.find(f => f.id === c.value), n = now.ids.filter(i => f.ids.includes(i)).length; c.checked = n === now.ids.length; c.indeterminate = n > 0 && !c.checked; } };
  function put(k, ids, title) { now = { k, ids }; $('#fo_m').textContent = title || I18N.t(ids.length + (k === 'songs' ? ' songs' : ' items')); $('#fo_n').value = ''; list(); d.showModal(); if (!of(k).length) $('#fo_n').focus(); }
  d.onchange = async e => { if (e.target.type === 'checkbox') { took(await post({ id: e.target.value, [e.target.checked ? 'add' : 'drop']: now.ids })); list(); } };
  $('#fo_a').onclick = once(async () => { const n = $('#fo_n').value.trim(); if (n && took(await post({ kind: now.k, name: n, add: now.ids }))) { $('#fo_n').value = ''; list(); } }); $('#fo_n').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#fo_a').click(); } };
  d.addEventListener('close', () => { if (now && at(now.k)) draw(now.k); });
  // something new was made while a folder was open: it belongs there
  const born = async (k, id) => { const f = at(k), ids = [].concat(id).map(Number).filter(Boolean); if (f && ids.length && !AWAY && took(await post({ id: f.id, add: ids }))) draw(k); };
  new MutationObserver(() => { label(); for (const k in WORDS) if (chosen[k]) draw(k); }).observe(document.documentElement, { attributeFilter: ['data-view'] });
  label(); fetchAll();
  return { only, at, of, ICON, pins, first, pin, make, show, put, born, load: fetchAll, get all() { return all; } };
})();
