// Column widths, text styles and backgrounds, choosing several things at once, and the Media and Backgrounds tabs.

// ---- columns: drag a handle to resize that column on its own (double-click a handle to reset it)
const COLS = [['lib', 270], ['pv', 270], ['live', 320]], RAIL = 78, SCR_MIN = 220;   // Screens takes whatever is left, so the window edge is the limit
const maxSum = () => Math.max(420, innerWidth - RAIL - SCR_MIN);
const defCols = () => {
  const w = Math.max(1180, innerWidth) - RAIL;
  return [.23, .28, .28].map((f, i) => Math.max(COLS[i][1], Math.round(w * f)))
};
let cw = (() => {
  try {
    const a = JSON.parse(localStorage.gcols3);
    if (Array.isArray(a) && a.length === 3) return a.map((x, i) => Math.max(COLS[i][1], +x || 0))
  } catch {}
  return defCols()
})();
const saveCols = () => localStorage.gcols3 = JSON.stringify(cw);
function applyCols() {
  const over = cw[0] + cw[1] + cw[2] - maxSum(), spare = cw.map((w, i) => w - COLS[i][1]), all = spare[0] + spare[1] + spare[2];
  if (over > 0 && all > 0) cw = cw.map((w, i) => w - Math.min(spare[i], Math.ceil(over * spare[i] / all)))   // shrink with the window, never below the minimum widths
  COLS.forEach(([k], i) => $(`section[data-col=${k}]`).style.width = cw[i] + 'px')
}
applyCols();
addEventListener('resize', applyCols);
$$('.grip').forEach(g => {
  const i = COLS.findIndex(c => c[0] === g.dataset.g);
  g.onpointerdown = e => {
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    g.classList.add('drag');
    const x0 = e.clientX, w0 = cw[i], others = cw.reduce((a, b) => a + b, 0) - cw[i];
    g.onpointermove = ev => {
      cw[i] = Math.max(Math.min(COLS[i][1], cw[i]), Math.min(Math.round(w0 + ev.clientX - x0), maxSum() - others));
      applyCols()
    };
    g.onpointerup = () => {
      g.classList.remove('drag');
      g.onpointermove = g.onpointerup = null;
      saveCols()
    }
  };
  g.ondblclick = () => {
    cw[i] = defCols()[i];
    applyCols();
    saveCols()
  }
});
// refit lyric cards while a column is dragged
for (const [c, g] of [['pv', '#pvgrid'], ['live', '#lvgrid']]) new ResizeObserver(() => fitCards(g)).observe($(`section[data-col=${c}]`));
// ---- settings and backgrounds
const TSD = { font: '', size: 96, color: '#ffffff', align: 'center', pos: 'middle', bold: true, caps: false, shadow: true }, TSK = Object.keys(TSD);
const tsEl = (p, k) => $(`#${p}_${k}`), tsBool = k => typeof TSD[k] === 'boolean';
for (const p of['ts', 'se']) $(`#${p}_form`).innerHTML = `<div id="${p}_prev" class="mon" style="margin:10px 0"><div class="in tx">Amazing grace, how sweet the sound</div></div>
<div style="display:grid;grid-template-columns:90px 1fr;gap:6px;align-items:center">
<span>Font</span><select id="${p}_font"></select><span>Size (pt)</span><input id="${p}_size" type="number" min="40" max="220" step="4">
<span>Colour</span><input id="${p}_color" type="color" style="height:34px;width:70px;padding:2px">
<span>Align</span><select id="${p}_align"><option value="center">Centre</option><option value="left">Left</option><option value="right">Right</option></select>
<span>Position</span><select id="${p}_pos"><option value="middle">Middle</option><option value="top">Top</option><option value="bottom">Bottom</option></select>
<span>Style</span><span><label><input type="checkbox" id="${p}_bold"> Bold</label> <label><input type="checkbox" id="${p}_caps"> All caps</label> <label><input type="checkbox" id="${p}_shadow"> Shadow</label></span></div>
<p class="m" style="font-size:12px">Size is the largest the text gets on a 1080p screen. A slide that would not fit is still shrunk.</p>`;
const tsRead = p => Object.fromEntries(TSK.map(k => [k, tsBool(k) ? tsEl(p, k).checked : k === 'size' ? Math.min(220, Math.max(40, +tsEl(p, k).value || 96)) : tsEl(p, k).value]));
const tsShow = p => {
  const v = tsRead(p), b = $(`#${p}_prev .in`);
  Chords.textStyle(b, v);
  b.style.fontSize = 5 * Chords.styleSize(v) + 'cqw'
};
const tsSet = (p, v) => { for (const k of TSK) tsEl(p, k)[tsBool(k) ? 'checked' : 'value'] = v[k]; tsShow(p) };
async function tsFonts(p) {
  const f = await api('/api/fonts');
  tsEl(p, 'font').innerHTML = '<option value="">Standard (system)</option>' + f.map(x => { const n = E(x.family || x.name || x); return `<option value="${n}">${n}</option>`}).join('')
}
for (const p of['ts', 'se']) for (const k of TSK) tsEl(p, k).oninput = () => tsShow(p);
// song editor, Style tab. Unticked = follows the global style
let seOwn = null;
const seSync = () => {
  const on = $('#se_on').checked;
  $('#se_box').disabled = !on;
  $('#se_box').style.opacity = on ? 1 : .45;
  tsSet('se', { ...TSD, ...(gset.styles || {}).song, ...(on ? seOwn : {}) })
};
async function seFill(id) {
  await tsFonts('se');
  seOwn = ((gset.styles || {}).songs || {})[id] || null;
  $('#se_on').checked = !!seOwn && seOwn.on !== false;
  seSync();
  seBg()
}
$('#se_on').onchange = () => { if (!$('#se_on').checked) seOwn = tsRead('se'); seSync() };
// global style: all songs, or all Bible passages
const tsFill = () => tsSet('ts', { ...TSD, ...(gset.styles || {})[$('#ts_scope').value] });
async function textDialog(bible) {
  await loadSettings();
  await tsFonts('ts');
  $('#ts_scope').innerHTML = '<option value="song">All songs</option><option value="bible">All Bible passages</option>';
  $('#ts_scope').value = bible ? 'bible' : 'song';
  tsFill();
  tsd.showModal();
  tsShow('ts')
}
$('#tsb').onclick = () => textDialog(!!(pv && pv.bible));
$('#ts_scope').onchange = tsFill;
async function tsPost(value) {
  await api('/api/settings', { method: 'POST', body: JSON.stringify({ style: { scope: $('#ts_scope').value, value } }) });
  await loadSettings()
}
$('#ts_save').onclick = async() => {
  const v = tsRead('ts');
  await tsPost(Object.fromEntries(TSK.filter(k => v[k] !== TSD[k]).map(k => [k, v[k]])));
  tsd.close()
};
$('#ts_reset').onclick = async() => { await tsPost(null); tsFill() };
async function loadSettings() {
  gset = await api('/api/settings');
  renderMedia();
  seBg();
  renderPv();
  renderLive()
}
const seBg = () => { $('#se_bgr').hidden = !(editing && editing.id); $('#se_bg').textContent = editing && bgSays(songBgOf(editing.id)) || I18N.t('Default background') };
const setLook = async o => { await api('/api/settings', { method: 'POST', body: JSON.stringify(o) }); await loadSettings() }, setBg = id => setLook({ bg: id });
// each tab has a default of its own: [key, name, what it is behind, the first choice, what that one looks like, chosen now]
const TABBG = () => [['bg', 'Songs', 'Behind songs and countdowns.', 'No background', null, gset.bg], ['bibleBg', 'Bible', 'Behind Bible passages.', 'Same as songs', gset.bg, gset.bibleBg === true || gset.bibleBg === undefined ? null : gset.bibleBg === false ? 'none' : gset.bibleBg], ['presBg', 'Presentations', 'Behind slides without a background of their own.', 'No background', null, gset.presBg]];
const pickTab = k => { const [, name, about, same, under, now] = TABBG().find(x => x[0] === k); Services.pick(I18N.t(name), about, now, same, under, v => setLook({ [k]: k === 'bibleBg' ? (v === 'none' ? false : v || true) : v === 'none' ? null : v }), same !== 'No background') };
// a background of a song's own goes with it into every service, unless a part of the service has one
const songBgOf = id => (gset.songBg || {})[id];
const pickSong = (id, title) => Services.pick(title, 'Behind this song wherever it is used. A part of a service can still have another.', songBgOf(id), 'Default background', gset.bg, v => setLook({ songId: id, songBg: v }));
const bgSays = v => v === 'none' ? I18N.t('No background') : (mById(v) || {}).name || '';
// mode: song = default means the global background; part = whatever the service has there; pres = no background unless chosen; slide = same as the presentation unless chosen
function bgOpts(sel, mode = 'song') {
  const cur = sel != null && sel !== '' && sel !== 'none' ? mById(sel) : null, list = cur && !bgs.some(b => b.id === cur.id) ? [...bgs, cur] : bgs;
  return (mode === 'song' ? '<option value="">Default background</option>' : mode === 'part' ? '<option value="">Same as the service</option>' : mode === 'slide' ? '<option value="">Same as presentation</option>' : '<option value="">No background</option>') + (mode === 'pres' ? '' : '<option value="none"' + (sel === 'none' ? ' selected' : '') + '>No background</option>') + list.map(m => `<option value="${m.id}"${String(sel)===String(m.id)?' selected':''}>${E(m.name)}${m.type==='video'?' (video)':''}</option>`).join('')
}
const bgVal = v => v === '' ? null : v === 'none' ? 'none' : +v;
// ---- multi-select (shift-click a range, ctrl/cmd-click to add, right-click for the menu) shared by Media, Backgrounds and Presentations
const GR = { songs: { el: '#list', item: '.row', list: () => songs }, media: { el: '#mgrid', item: '.mc', list: () => window.Folders ? Folders.only('media', media) : media }, bg: { el: '#bgrid', item: '.mc', list: () => bgs }, pres: { el: '#plist', item: '.row', list: () => window.Folders ? Folders.first(Folders.only('pres', pres)) : pres } };
const S = { songs: { set: new Set(), a: null, mode: false }, media: { set: new Set(), a: null }, bg: { set: new Set(), a: null }, pres: { set: new Set(), a: null } };
const paintSel = k => {
  $$(GR[k].el + ' ' + GR[k].item).forEach(c => c.classList.toggle('sel2', S[k].set.has(+c.dataset.id) && (k !== 'songs' || S[k].mode || S[k].set.size > 1)));
  if (k === 'songs') paintBar()
};
function paintBar() {
  const s = S.songs, n = s.set.size, on = s.mode || n > 1;
  $('#list').classList.toggle('pick', s.mode);
  $('#selbar').hidden = !on;
  $('#lsel').hidden = $('#lexp').hidden = on;
  $('#selnum').textContent = n ? n + ' selected' : 'Click songs to select them';
  $$('#selbar button').forEach(b => b.disabled = !n && !['all', 'done'].includes(b.dataset.a))
}
const selEnd = () => {
  const s = S.songs;
  s.mode = false;
  s.set.clear();
  s.a = null;
  paintSel('songs')
};
$('#lsel').onclick = () => {
  S.songs.mode = true;
  S.songs.set.clear();
  paintSel('songs')
};
$('#lexp').onclick = () => exportSongs(null);
$('#selbar').onclick = e => {
  const b = e.target.closest('button'), s = S.songs, ids = [...s.set];
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'done') selEnd();
  else if (a === 'all') { s.set = new Set([...s.set, ...songs.map(x => x.id)]); paintSel('songs') } else if (a === 'edit') bulkEdit(ids);
  else if (a === 'exp') exportSongs(ids); else if (a === 'del') bulkDelete('songs', ids); else if (a === 'add') addMany(ids)
};
const presItem = x => ({ t: 'pres', id: x.id, title: x.title, sub: 'Presentation' }), mediaItem = x => ({ t: 'media', id: x.id, title: x.name, sub: x.type === 'video' ? 'Video' : 'Image' });
const songItem = x => ({ t: 'song', id: x.id, title: x.title, key: x.key });
async function addMany(ids) {
  const all = await api('/api/songs?all=1');
  Services.add(ids.map(id => all.find(y => y.id === id)).filter(Boolean).map(songItem))
}
// the same details for several songs
let beIds = [];
function bulkEdit(ids) {
  beIds = ids;
  if (ids.length === 1) return edit(ids[0]);
  $('#be_t').textContent = 'Edit ' + ids.length + ' songs';
  for (const k of['add', 'drop', 'author', 'tempo']) $('#be_' + k).value = '';
  $('#be_time').innerHTML = '<option value="">Leave as it is</option>' + [...F('time').options].filter(o => o.value).map(o => `<option>${o.value}</option>`).join('');
  bed.showModal()
}
$('#be_ok').onclick = once(async() => {
  const v = k => $('#be_' + k).value.trim(), t = v('tempo');
  if (t && !(+t >= 30 && +t <= 240)) return toast('Tempo must be between 30 and 240', 1);
  if (!v('add') && !v('drop') && !v('author') && !v('time') && !t) return toast('Nothing is filled in yet', 1);
  const r = await api('/api/songs/bulk', { method: 'POST', body: JSON.stringify({ ids: beIds, add: v('add'), drop: v('drop'), set: { author: v('author').split(/\s*[|;,]\s*/).filter(Boolean).join(', '), timesig: v('time'), tempo: t } }) });
  bed.close();
  await load();
  if (pv && kind(pv) === 'song' && beIds.includes(pv.id)) preview(pv.id, false, undefined, itemOf(pv));
  toast(r.n + ' songs changed')
});
// export: ids, or null for every song in the list
let exIds = null;
async function exportSongs(ids) {
  if (!ids) ids = (await api(songUrl(fv(), '&all=1'))).map(s => s.id);
  exIds = ids;
  const one = ids.length === 1 && songs.find(s => s.id === ids[0]);
  $('#ex_t').textContent = one ? 'Export “' + one.title + '”' : 'Export ' + ids.length + ' songs';
  $('#ex_m').textContent = 'It will be saved in your Downloads folder.';
  $('#ex_show').hidden = true;
  $('#ex_ok').hidden = false;
  $('#ex_f').hidden = false;
  $('#ex_no').textContent = 'Cancel';
  exd.showModal()
}
const exF = () => $('input[name=exf]:checked').value;
$('#ex_f').onchange = () => { $('#ex_c').style.visibility = exF() === 'pdf' ? '' : 'hidden' };
$('#ex_ok').onclick = once(async() => {
  $('#ex_m').textContent = 'Exporting…';
  const r = await api('/api/songs/export', { method: 'POST', body: JSON.stringify({ ids: exIds, format: exF(), chords: $('#ex_ch').checked }) }).catch(e => ({ error: e.message }));
  if (r.error) { $('#ex_m').textContent = 'Could not export: ' + r.error; return }
  $('#ex_m').textContent = '✓ Saved in Downloads: ' + r.path.split(/[\\/]/).pop() + (r.missing ? '. ' + r.missing + ' letter' + (r.missing > 1 ? 's' : '') + ' could not be shown and became “?”.' : '');
  $('#ex_f').hidden = true;
  $('#ex_ok').hidden = true;
  $('#ex_show').hidden = false;
  $('#ex_no').textContent = 'Done'
});
$('#ex_show').onclick = () => api('/api/songs/reveal', { method: 'POST' });
function selClick(k, id, e) {
  const s = S[k], order = GR[k].list().map(x => x.id);   // true when the click only changed the selection
  if (e.shiftKey && s.a != null && order.includes(s.a)) {
    const i = order.indexOf(s.a), j = order.indexOf(id);
    s.set = new Set(order.slice(Math.min(i, j), Math.max(i, j) + 1))
  }
    else if (e.metaKey || e.ctrlKey || s.mode) { s.set.has(id) ? s.set.delete(id) : s.set.add(id); s.a = id }
    else {
    s.set = new Set([id]);
    s.a = id;
    paintSel(k);
    return false
  }
  paintSel(k);
  return true
}
const activeScope = () => ['songs', 'media', 'bg', 'pres'].find(k => !$('#v_' + k).hidden && !(k === 'pres' && $('#v_mine').hidden));
async function bulkDelete(k, ids) {
  const n = ids.length, one = n === 1 ? (k === 'songs' ? songs : k === 'pres' ? pres : allm).find(x => x.id === ids[0]) : null;
  if (!n) return;
  let warn = '';
  if (k === 'songs') {
    if (cur && kind(cur) === 'song' && ids.includes(cur.id)) warn = '\n\n“' + cur.title + '” is live now and will leave the screens.'
  }
    else if (k !== 'pres') {
    const u = await api('/api/media/used', { method: 'POST', body: JSON.stringify({ ids }) }).catch(() => ({})), t = u.titles || [];
    if (t.length) warn = '\n\nStill used in: ' + t.join(', ') + '. Those slides will be left blank.'
  }
  if (!await askYesNo((one ? 'Delete “' + (one.title || one.name) + '”? It stays in Recently deleted for 30 days.' : 'Delete ' + n + ' ' + (k === 'songs' ? 'songs' : k === 'pres' ? 'presentations' : 'items') + '? They stay in Recently deleted for 30 days.') + warn)) return;
  const back = Services.undo();
  if (k === 'songs') {
    await api('/api/songs/delete', { method: 'POST', body: JSON.stringify({ ids }) });
    svcKeep(s => !((s.t || 'song') === 'song' && ids.includes(s.id)));
    if (pv && kind(pv) === 'song' && ids.includes(pv.id)) { pv = null; renderPv() }
    selEnd();
    await load();
    await loadSettings()
  }
    else if (k === 'pres') {
    await api('/api/pres/delete', { method: 'POST', body: JSON.stringify({ ids }) });
    svcKeep(s => !(s.t === 'pres' && ids.includes(s.id)));
    if (pv && kind(pv) === 'pres' && ids.includes(pv.id)) { pv = null; renderPv() }
    S.pres.set.clear();
    await Promise.all([loadPres(), loadMedia()])
  }
    else {
    await api('/api/media/delete', { method: 'POST', body: JSON.stringify({ ids }) });
    svcKeep(s => !(s.t === 'media' && ids.includes(s.id)));
    if (pv && kind(pv) === 'media' && ids.includes(pv.id)) { pv = null; renderPv() }
    S[k].set.clear();
    if (ids.includes(gset.bg)) await api('/api/settings', { method: 'POST', body: JSON.stringify({ bg: null }) });
    await loadMedia();
    await loadSettings()
  }
  renderSvc();
  back(n)
}
const addSvc = (k, ids) => Services.add(ids.map(id => k === 'pres' ? pres.find(p => p.id === id) : mById(id)).filter(Boolean)
  .map(k === 'pres' ? presItem : mediaItem));
async function renameMedia(id) {
  const m = mById(id), n = m && await ask('Rename', m.name);
  if (!n || !n.trim()) return;
  await api('/api/media/' + id, { method: 'PUT', body: JSON.stringify({ name: n.trim() }) });
  svc.forEach(s => { if (s.t === 'media' && s.id === id) s.title = n.trim() });
  await loadMedia();
  if (isK(pv, 'media', id)) previewMedia(id);
  renderSvc()
}
function selMenu(k, e) {
  const c = e.target.closest(GR[k].item);
  if (!c) return;
  e.preventDefault();
  const id = +c.dataset.id, s = S[k];
  if (!s.set.has(id)) {
    s.set = new Set([id]);
    s.a = id;
    paintSel(k)
  }
  const ids = [...s.set], n = ids.length, cm = $('#cm');
  const FO = k === 'bg' || AWAY || View.now === 'simple' ? [] : [['Folders…', 'fo']];
  const pinned = k === 'pres' && window.Folders && ids.every(i => Folders.pins().has(i)), PI = k !== 'pres' || AWAY ? [] : [[pinned ? 'Unpin' : 'Pin to the top', 'pin']];
  const items = k === 'songs' ? (n > 1 ? [[`Edit ${n} songs`, 'r'], [`Export ${n} songs`, 'x'], [`Add ${n} to service`, 'a'], ...FO, ['Clear selection', 'c'], [`Delete ${n} songs`, 'd']] : [['Preview', 'p'], ['Send live', 'l'], ['Add to service', 'a'], ['Edit', 'r'], ...(songs.find(y => y.id === id && y.more) ? [['Languages', 'y']] : []), ['Background', 'g'], ...FO, ['Export', 'x'], ['Delete', 'd']]) : n > 1 ? [[`Delete ${n} items`, 'd'], ...(k === 'bg' ? [] : [[`Add ${n} to service`, 'a']]), ['Clear selection', 'c']]
    : [['Preview', 'p'], ...(k === 'bg' ? [['Default for songs', 'b'], ['Default for the Bible', 'bb'], ['Default for presentations', 'bp'], ...(Services.open ? [['Behind this service', 'bs']] : [])] : [['Send live', 'l'], ['Add to service', 'a']]), [k === 'pres' ? 'Edit' : 'Rename', 'r'], ...(k === 'pres' ? [['Slide order and backgrounds', 's']] : []), ...PI, ...FO, ['Delete', 'd']];
  cm.innerHTML = items.map(([t, a]) => `<button data-a="${a}"${a==='d'?' class="danger"':''}>${a==='d'?TRASH+' ':''}${t}</button>`).join('');
  cm.hidden = false;
  cm.style.left = Math.min(e.clientX, innerWidth - 210) + 'px';
  cm.style.top = Math.min(e.clientY, innerHeight - 40 - items.length * 34) + 'px';
  cm.onclick = async ev => {
    const a = ev.target.dataset.a;
    cm.hidden = true;
    if (!a) return;
    if (a === 'pin') return Folders.pin(ids, !pinned);
    if (a === 'fo') { const x = n === 1 && GR[k].list().find(y => y.id === id); return Folders.put(k, ids, x ? '“' + (x.title || x.name) + '”' : '') }
    if (k === 'songs') {
      const x = songs.find(y => y.id === id);
      if (a === 'd') n > 1 ? bulkDelete(k, ids) : delSong(id);
      else if (a === 'c') selEnd();
      else if (a === 'x') exportSongs(ids);
      else if (a === 'y') songLang(id); else if (a === 'g') pickSong(id, x.title);
      else if (a === 'r') bulkEdit(ids);
      else if (a === 'a') n > 1 ? addMany(ids) : Services.add([songItem(x)]);
      else if (a === 'p') preview(id, false); else if (a === 'l') liveSong(id, false);
      return
    }
    if (a === 'd') bulkDelete(k, ids);
    else if (a === 'c') { s.set.clear(); paintSel(k) } else if (a === 'a') addSvc(k, ids);
      else if (a === 'p') k === 'pres' ? previewPres(id) : previewMedia(id);
    else if (a === 'l') k === 'pres' ? livePres(id) : liveMedia(id);
    else if (a === 'b') setBg(id); else if (a === 'bb') setLook({ bibleBg: id }); else if (a === 'bp') setLook({ presBg: id }); else if (a === 'bs') Services.setServiceBg(id);
    else if (a === 's') api('/api/pres/' + id).then(p => {
      pdraft = new Set();
      pe = p;
      openEditor()
    });
    else if (a === 'r') k === 'pres' ? editPres(id) : renameMedia(id)
  }
}
addEventListener('keydown', e => {
  const k = activeScope();
  if (!k || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '') || '') || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') { if (k === 'songs') selEnd(); else { S[k].set.clear(); paintSel(k) } }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && S[k].set.size && (k !== 'songs' || S[k].mode || S[k].set.size > 1)) { e.preventDefault(); bulkDelete(k, [...S[k].set]) }
    else if ((e.metaKey || e.ctrlKey) && e.key === 'a') {
    e.preventDefault();
    if (k === 'songs') S[k].mode = true;
    S[k].set = new Set(GR[k].list().map(x => x.id));
    paintSel(k)
  }
});
// ---- media and backgrounds
const thumb = m => m.type === 'youtube' ? `<img class="th" src="${ytImg(m)}" loading="lazy">` : m.type === 'video' ? `<video class="th" src="/media/${E(m.file)}#t=0.1" preload="metadata" muted></video>` : `<img class="th" src="/media/${E(m.file)}" loading="lazy">`;
const ytPost = (path, o) => api('/api/youtube/' + path, { method: 'POST', body: JSON.stringify(o) }), ytSay = t => $('#yt_msg').textContent = t;
async function ytAdd(url) {
  ytSay('Adding…');
  const r = await ytPost('add', { url });
  if (!r.ok) return ytSay(r.error || 'Could not add that video.');
  await loadMedia();
  $('#yt_q').value = '';
  $('#yt_res').innerHTML = '';
  ytSay('');
  ytd.close();
  toast(r.had ? 'Already in Media' : 'Added to Media')
}
const plain = s => new DOMParser().parseFromString(s, 'text/html').body.textContent;
async function ytGo() {
  const q = $('#yt_q').value.trim();
  if (!q) return;
  $('#yt_res').innerHTML = '';
  if (/youtu\.?be/i.test(q)) return ytAdd(q);
  if (!(await api('/api/youtube/status')).hasKey) return ytSay('To search inside LAMP, add a key below. Or find the video in your browser and paste its link here.');
  ytSay('Searching…');
  const r = await api('/api/youtube/search?q=' + encodeURIComponent(q));
  ytSay(r.error || (r.results.length ? '' : 'Nothing found.'));
  $('#yt_res').innerHTML = (r.results || []).map(v => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><img src="${ytImg({file:v.id})}" style="width:96px;border-radius:4px"><div style="flex:1;min-width:0"><b>${E(plain(v.title))}</b><br><small class="m">${E(plain(v.channel))}</small></div><button data-id="${v.id}">Add</button></div>`).join('')
}
$('#ytb').onclick = () => { ytSay(''); ytd.showModal() };
$('#yt_go').onclick = ytGo;
$('#yt_q').onkeydown = e => { if (e.key === 'Enter') ytGo() };
$('#yt_res').onclick = e => {
  const id = e.target.dataset.id;
  if (id) ytAdd('https://youtu.be/' + id)
};
$('#yt_ks').onclick = async() => {
  await ytPost('key', { key: $('#yt_key').value });
  $('#yt_key').value = '';
  ytSay('Key saved.')
};
async function loadMedia() {
  allm = await api('/api/media');
  mediaIn = true;
  media = allm.filter(m => m.scope === 'media');
  bgs = allm.filter(m => m.scope === 'bg');
  if (window.Music) Music.draw();
  renderMedia();
  renderPv();
  renderLive()
}   // renderLive/Pv too: after a reload the slides draw before the media list arrives
function renderGrid(k, btns, empty) {
  setHtml($(GR[k].el), GR[k].list().map(m => `<div class="mc" data-id="${m.id}"><div class="tw">${thumb(m)}${m.type==='video'?'<b>▶ video</b>':m.type==='youtube'?'<b>▶ YouTube</b>':''}${k==='bg'&&m.id===gset.bg?'<b class="df">★ Songs</b>':''}</div><div class="nm" title="${E(m.name)}">${E(m.name)}</div><div class="ab">${k==='bg'?(m.id===gset.bg?'<button class="wide on" data-a="bgoff" title="Click to stop using this as the default background">★ Default for songs</button>':'<button class="wide" data-a="bg" title="Show this behind every song (a song can still choose its own)">☆ Default for songs</button>'):''}${btns}</div></div>`).join('') || `<p class="m" style="grid-column:1/-1">${empty}</p>`);
  $$(GR[k].el + ' .mc').forEach(c => c.classList.toggle('on', isK(pv, 'media', +c.dataset.id) || isK(cur, 'media', +c.dataset.id)));
  paintSel(k)
}
function renderMedia() {
  setHtml($('#bgdef'), TABBG().map(([k, name, , same, under, now]) => { const v = now || under; return `<button data-k="${k}"><span class="mon">${mById(v) ? stillBg(mById(v)) : ''}</span><span><b>${name}</b><small${now && now !== 'none' ? ' data-raw' : ''}>${E(now && now !== 'none' ? bgSays(now) : now === 'none' ? 'No background' : same)}</small></span></button>` }).join(''));
  paintStills();
  renderGrid('media', '<button data-a="svc" title="Add to service">+</button><button data-a="del" title="Delete">' + TRASH + '</button>', window.Folders && Folders.at('media') ? 'This folder is empty.' : 'No media yet. Add photos, videos and other items.');
  renderGrid('bg', '<button data-a="del" title="Delete">' + TRASH + '</button>', 'No backgrounds yet. Add images or looping videos to use behind songs.')
}
function gridClick(k, e) {
  const c = e.target.closest('.mc');
  if (!c) return;
  const id = +c.dataset.id, a = e.target.dataset.a;
  if (a === 'svc') addSvc('media', [id]);
  else if (a === 'bg') setBg(id);
  else if (a === 'bgoff') setBg(null);
  else if (a === 'ren') renameMedia(id);
  else if (a === 'del') bulkDelete(k, S[k].set.has(id) && S[k].set.size > 1 ? [...S[k].set] : [id]);
  else if (selClick(k, id, e)) {} else if (dbl(k + id)) liveMedia(id); else previewMedia(id)
}
$('#mgrid').onclick = e => gridClick('media', e);
$('#bgrid').onclick = e => gridClick('bg', e);
$('#mgrid').oncontextmenu = e => selMenu('media', e);
$('#bgrid').oncontextmenu = e => selMenu('bg', e);
$('#plist').oncontextmenu = e => selMenu('pres', e);
$('#bgdef').onclick = e => { const b = e.target.closest('button'); if (b) pickTab(b.dataset.k) };
$('#se_bg').onclick = () => pickSong(editing.id, editing.title);
async function putAsset(blob, name, scope) {
  const r = await fetch('/api/media?scope=' + scope + '&name=' + encodeURIComponent(name), { method: 'POST', body: blob }).then(r => r.json());
  if (r.error) throw new Error(r.error);
  if (scope === 'pres') pdraft.add(r.id);
  return r.id
}
const natural = a => [...a].sort((x, y) => (x.webkitRelativePath || x.name).localeCompare(y.webkitRelativePath || y.name, undefined, { numeric: true }));
async function upload(files, scope) {
  const ids = [], bad = [], a = natural(files), st = $(scope === 'bg' ? '#bst' : '#mst');
  for (let i = 0; i < a.length; i++) {
    st.textContent = 'Adding ' + (i + 1) + ' of ' + a.length + ': ' + a[i].name + '…';
    try { ids.push(await putAsset(a[i], a[i].name, scope)) } catch (err) { bad.push(a[i].name + ': ' + err.message) }
  }
  if (scope === 'media' && window.Folders) await Folders.born('media', ids);
  st.textContent = ids.length ? '✓ Added ' + ids.length + ' file(s).' : '';
  await loadMedia();
  if (bad.length) alert('Could not add:\n' + bad.join('\n'));
  return ids
}
$('#mimp').onchange = async e => {
  const f = [...e.target.files];
  e.target.value = '';
  await upload(f, 'media')
};
$('#bimp').onchange = async e => {
  const f = [...e.target.files];
  e.target.value = '';
  await upload(f, 'bg')
};
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => e.preventDefault());
$('#lib').ondrop = async e => {
  const f = [...e.dataTransfer.files];
  if (!f.length) return;
  if (!$('#v_pres').hidden) { presSub('mine'); return importFiles(f) }
  const k = activeScope();
  $$('#rail button').find(b => b.dataset.v === (k || 'media')).click();
  await upload(f, k || 'media')
};
