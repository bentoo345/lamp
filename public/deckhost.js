// The slide editor: DeckCraft (public/deckcraft/) driven through its ?host=parent messages and window.deckcraft calls.
// LAMP gives it a .pptx plus the fonts that file uses, and reads the .pptx back into slides on Done.
const dkd = $('#dkd'), dkf = $('#dkf'), dkSay = t => $('#dks').textContent = t;
let dkDirty = false, dkTitle = '', dkBusy = false;   // dkDirty: something was changed since this presentation was opened
// the editor is light or dark as LAMP is (Settings > Display)
const dkTheme = () => { const dark = document.documentElement.dataset.theme === 'dark'; dkf.contentWindow && dkf.contentWindow.deckcraft && deckCall('view.dark', { on: dark, value: dark }).catch(() => {}); };
new MutationObserver(dkTheme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
const deckCall = (cmd, params) => dkf.contentWindow.deckcraft.execute(cmd, params);
// The editor is large, so it is loaded once and then kept: later presentations open straight away
let dkReady = null, dkReadyOk = null;
const dkFonts = new Set();
function dkLoad() {
  if (!dkReady) { dkFonts.clear(); dkReady = new Promise(ok => dkReadyOk = ok); dkf.src = '/deckcraft/index.html?host=parent&presenter=false&blank'; }
  return dkReady;
}
const dkReload = () => { dkReady = null; dkLoad(); };
setTimeout(() => fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok && dkLoad(), () => {}), 2500);
// the last frame of a video, as a picture for the editor
function dkFrame(src) {
  return new Promise((ok, no) => {
    const v = document.createElement('video'), fail = setTimeout(no, 8000); v.muted = v.playsInline = true; v.preload = 'auto';
    v.onloadedmetadata = () => { v.currentTime = Math.max(0, v.duration - .05); };
    v.onseeked = () => setTimeout(() => { const c = document.createElement('canvas'); c.width = v.videoWidth || 1280; c.height = v.videoHeight || 720; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); clearTimeout(fail); v.removeAttribute('src'); v.load(); c.toBlob(b => b ? ok(b) : no(), 'image/jpeg', .9); }, 60);
    v.onerror = no; v.src = src;
  });
}
async function dkPosters() {
  let changed = false;
  for (const s of pe.slides || []) {
    const m = s.img && mById(s.img); if (!m || m.type !== 'video' || s.poster) continue;
    try { s.poster = await putAsset(await dkFrame('/media/' + m.file), 'still.jpg', 'pres'); changed = true; } catch (e) { console.warn('still', e); }
  }
  if (changed && pe.id) await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) });
}
async function openDeck() {
  if (dkd.open) return;
  if (!(await fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok, () => false))) return alert('The slide editor has not been downloaded yet. Connect to the internet, run “npm run deckcraft” in the LAMP folder, then start LAMP again.');
  if (pd.open) {   // changes made in the list are saved first, so the editor shows them
    pe.title = $('#p_title').value.trim() || 'Untitled';
    const r = await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) });
    psaved = true; pd.close(); pe = await api('/api/pres/' + (pe.id || r.id));
  }
  dkDirty = false; dkTitle = pe.title || ''; $('#dkt').value = dkTitle; dkSay('Opening…'); $('#dkok').disabled = true; dkf.style.visibility = 'hidden'; dkd.showModal(); dkLoad().then(() => dkd.open && dkStart());
}
async function dkStore(bytes) {
  dkSay('Saving…');
  const j = await (await fetch(`/api/deck?id=${pe.id || ''}&name=${encodeURIComponent($('#dkt').value.trim() || 'Untitled')}`, { method: 'POST', body: bytes })).json();
  if (j.error) { dkSay('Not saved: ' + j.error); return false; }
  pe = await api('/api/pres/' + j.id); dkTitle = pe.title; dkDirty = false; dkSay('Saved');
  const lost = Object.entries(j.skipped || {}).map(([k, v]) => v + ' × ' + k).join(', ');
  if (lost) alert('Saved. These stay in the file but will not show on the projector: ' + lost);
  await Promise.all([loadPres(), loadMedia()]);
  return true;
}
// Things the editor gets wrong in a web view: ⌘C, ⌘X and ⌘V acting twice, ⇧⌘Z for redo, and the ribbon's Paste button (it never asks for the clipboard)
function dkKeys() {
  const w = dkf.contentWindow; let ui = null, menu = false;   // menu: the list under Paste is open
  const at = (e, s, x1, y1, x2, y2) => e.clientX > x1 * s && e.clientX < x2 * s && e.clientY > y1 * s && e.clientY < y2 * s;
  const paste = text => deckCall('edit.paste', text ? { text } : {}).catch(() => {});
  let late = 0;
  w.addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (k === 'z' && e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); deckCall('edit.redo', {}).catch(() => {}); }   // nothing to redo is fine
    // the Mac app sends the key and, a moment later, a copy, cut or paste: the editor would act on both, so it only sees the second
    const does = !e.shiftKey && { c: 'edit.copy', x: 'edit.cut', v: 'edit.paste' }[k];
    if (does) { e.stopImmediatePropagation(); clearTimeout(late); late = setTimeout(() => deckCall(does, {}).catch(() => {}), 300); }   // nothing followed: do it here
  }, true);
  for (const n of ['copy', 'cut']) w.addEventListener(n, () => clearTimeout(late), true);
  w.addEventListener('paste', e => {
    clearTimeout(late); const d = e.clipboardData;
    if (d && !d.getData('text/plain') && !d.files.length) { e.preventDefault(); e.stopImmediatePropagation(); paste(); }   // a copied picture or shape has no text
  }, true);
  w.addEventListener('pointerdown', e => { ui = e.button === 0 && e.clientX < 450 && e.clientY < 360 ? w.deckcraft.uiInspect().catch(() => null) : (menu = false, null); }, true);
  w.addEventListener('pointerup', async e => {
    const u = await ui; ui = null;
    if (!u || u.ui.tab !== 'Home' || u.ui.ribbonCollapsed || u.home || u.backstage || u.palette || u.dialogs.length) { menu = false; return; }
    const s = u.ui.uiScale || 1, listed = menu && at(e, s, 20, 156, 224, 179);   // where Paste sits on the Home tab: the button, and the first line of its list
    menu = !menu && at(e, s, 20, 112, 80, 150);
    if (!listed && !at(e, s, 20, 72, 80, 112)) return;
    paste(await w.navigator.clipboard.readText().catch(() => ''));
  }, true);
}
let dkTurn = 0;   // a newer open cancels an older one that is still loading
async function dkStart() {
  const turn = ++dkTurn;
  try {
    // the editor cannot see the computer's fonts, so it is given the ones these slides use
    const runs = (pe.slides || []).flatMap(x => (x.els || []).flatMap(e => (e.paras || []).flatMap(p => p.runs)));
    const names = [...new Set([...runs.map(r => r.f), 'Arial', 'Calibri'].filter(Boolean))];
    const keys = await api('/api/deckfonts', { method: 'POST', body: JSON.stringify({ names, text: [...new Set(runs.map(r => r.t).join(''))].join('') }) });
    for (let i = 0; i < keys.length; i++) {
      if (dkFonts.has(keys[i])) continue;
      dkSay(`Loading fonts ${i + 1} of ${keys.length}…`);
      const res = await fetch('/api/deckfont?i=' + i); if (!res.ok) continue;
      await deckCall('font.add', { data: await res.text() }).then(() => dkFonts.add(keys[i]), e => console.warn('font', e));   // one unreadable font must not stop the rest
    }
  } catch (e) { console.warn('fonts', e); }
  try {
    dkTheme(); dkSay('Opening…'); if (!pe.deck) await dkPosters();
    const res = await fetch(pe.id ? '/api/deck?pres=' + pe.id : '/blank-deck.dat');
    if (!res.ok) throw new Error('the file could not be read');
    const bytes = await res.arrayBuffer(); if (turn !== dkTurn || !dkd.open) return;
    const name = (pe.title || 'Presentation').replace(/[\\/:]/g, '-') + '.pptx';
    dkf.contentWindow.postMessage({ type: 'deckcraft:open', name, bytes }, location.origin, [bytes]);
    await new Promise(ok => setTimeout(ok, 500));
    dkDirty = false; dkSay(''); dkf.style.visibility = ''; $('#dkok').disabled = false; dkf.focus();
  } catch (e) { dkSay('This presentation could not be opened: ' + e.message); }
}
function dkClose() { dkTurn++; dkd.close(); if (dkDirty) { dkDirty = false; dkReload(); } if (pe.id && isK(pv, 'pres', pe.id)) previewPres(pe.id); }
addEventListener('message', async e => {
  if (e.origin !== location.origin || e.source !== dkf.contentWindow || !e.data) return;
  const d = e.data;
  if (d.type === 'deckcraft:ready') { dkKeys(); dkReadyOk && dkReadyOk(); }
  else if (d.type === 'deckcraft:dirty') { if (d.dirty) { dkDirty = true; dkSay(''); } }
  else if (d.type === 'deckcraft:failed') { dkReady = null; dkSay('The editor could not start: ' + d.error); }
  else if (d.type === 'deckcraft:save') {   // ⌘S, or an export from the File menu
    if (/\.(pptx|deckcraft)$/i.test(d.name)) { dkDirty = true; return dkSay('Press Done to save into LAMP, or Cancel to discard.'); }   // nothing is kept until Done
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bytes])); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
});
$('#dkok').onclick = async () => {
  if (dkBusy) return; dkBusy = true;
  try {
    const renamed = $('#dkt').value.trim() !== dkTitle;
    const info = await dkf.contentWindow.deckcraft.docInspect().catch(() => ({}));
    if (dkDirty || renamed || info.dirty) {
      const r = await deckCall('file.saveBytes', { format: 'pptx' });
      const bin = atob((r.data || r.result.data)), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      if (renamed && pe.id) await api('/api/pres', { method: 'POST', body: JSON.stringify({ ...pe, title: $('#dkt').value.trim() || 'Untitled' }) });
      if (!await dkStore(bytes)) return;
    }
    dkClose();
  } catch (e) { dkSay('Not saved: ' + e.message); }
  finally { dkBusy = false; }
};
$('#dkx').onclick = () => { if (!dkBusy) dkClose(); };   // Cancel: nothing is saved
dkd.addEventListener('cancel', e => e.preventDefault());
$('#pdeck').onclick = openDeck;
