// The slide editor: DeckCraft (public/deckcraft/) driven through its ?host=parent messages and window.deckcraft calls.
// LAMP gives it a .pptx plus the fonts that file uses, and reads the .pptx back into slides on Done.
const dkd = $('#dkd'), dkf = $('#dkf'), dkSay = t => $('#dks').textContent = t;
let dkTitle = '', dkBusy = false;
let dkIds = [], dkClean = '', dkTold = '', dkTouched = false, dkAt = 0;   // dkIds: the editor's own number for each slide -> its place when it was opened (null = new); dkClean, dkTold: what was opened or last saved, and the last safety copy, as a short sum; dkTouched: a key or the mouse was used since that copy; dkAt: the slide to open at
// the editor has LAMP's colour scheme, and is light or dark as LAMP is (Settings > General)
const dkLook = () => { const l = window.LOOKS.find(x => x.id === (localStorage.glook || '')) || window.LOOKS[0]; return [...l.light, ...l.dark].map(c => c.slice(1)).join('-'); };
// the editor takes the keyboard when it loads, also when it loads out of sight: give it back, or the hotkeys do nothing until the next click
let dkHad = null; addEventListener('focusin', e => { if (e.target !== dkf) dkHad = e.target; });
addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== dkf || dkd.open) return; dkf.blur(); window.focus(); if (dkHad && dkHad.isConnected && /INPUT|TEXTAREA/.test(dkHad.tagName)) dkHad.focus(); }));
const dkTheme = () => { const dark = document.documentElement.dataset.theme === 'dark'; dkf.contentWindow && dkf.contentWindow.deckcraft && deckCall('view.dark', { on: dark, value: dark }).catch(() => {}); };
new MutationObserver(dkTheme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
const deckCall = (cmd, params) => dkf.contentWindow.deckcraft.execute(cmd, params);
// The editor is large, so it is loaded once and then kept: later presentations open straight away
async function dkGive(names, text, say) {
  const keys = await api('/api/deckfonts', { method: 'POST', body: JSON.stringify({ names, text: [...new Set(text)].join('') }) });
  for (let i = 0; i < keys.length; i++) {
    if (dkFonts.has(keys[i])) continue;
    if (say) say(`Loading fonts ${i + 1} of ${keys.length}…`);
    const res = await fetch('/api/deckfont?i=' + i); if (!res.ok) continue;
    await deckCall('font.add', { data: await res.text() }).then(() => dkFonts.add(keys[i]), e => console.warn('font', e));   // one unreadable font must not stop the rest
  }
}
let dkReady = null, dkReadyOk = null, dkHas = '';   // dkHas: the colours the loaded editor has
const dkFonts = new Set();
function dkLoad() {
  if (dkReady && dkHas !== dkLook()) dkReady = null;   // another colour scheme was chosen
  if (!dkReady) { dkFonts.clear(); dkReady = new Promise(ok => dkReadyOk = ok); dkHas = dkLook(); dkf.src = '/deckcraft/index.html?host=parent&presenter=false&blank&look=' + dkHas + (document.documentElement.dataset.theme === 'dark' ? '&dark' : ''); }
  return dkReady;
}
const dkReload = () => { dkReady = null; dkLoad(); };
const dkOpened = async () => (await deckCall('file.list', {})).documents;
// the editor keeps every file it was given: closed here, or each one stays in memory
let dkShutting = Promise.resolve();   // one at a time
const dkShut = () => dkShutting = dkShutting.then(dkShutAll);
async function dkShutAll() { if (!dkReady) return; try { await dkReady; for (let n = (await dkOpened()).length; n > 0; n--) await deckCall('file.close', {}); if ((await dkOpened()).length) dkReload(); } catch (e) { console.warn('editor', e); dkReload(); } }
let dkSoon = 0; new MutationObserver(() => { clearTimeout(dkSoon); dkSoon = setTimeout(() => { if (dkReady && !dkd.open && !dkBusy) dkLoad(); }, 1500); }).observe(document.documentElement, { attributeFilter: ['data-look'] });   // ready before it is next opened
// the editor takes about 330 MB of memory, so it is loaded when the Presentations tab is first opened, not at every start; it is ready in well under a second
$('#rail [data-v=pres]').addEventListener('click', () => { if (!dkReady) fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok && dkLoad(), () => {}); });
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
async function openDeck(at) {
  if (dkd.open) return;
  dkAt = Number.isInteger(at) ? at : 0;
  if (!(await fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok, () => false))) return alert('The slide editor has not been downloaded yet. Connect to the internet, run “npm run deckcraft” in the LAMP folder, then start LAMP again.');
  if (pd.open) {   // changes made in the list are saved first, so the editor shows them
    pe.title = $('#p_title').value.trim() || 'Untitled';
    const r = await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) });
    psaved = true; pd.close(); pe = await api('/api/pres/' + (pe.id || r.id));
  }
  dkTitle = pe.title || ''; $('#dkt').value = dkTitle; dkSay('Opening…'); dkTold = dkClean = ''; dkTouched = false; dkIds = []; $('#dkok').disabled = true; dkf.style.visibility = 'hidden'; dkd.showModal(); dkLoad().then(() => dkd.open && dkStart());
}
const dkBytes = async () => { const r = await deckCall('file.saveBytes', { format: 'pptx' }), bin = atob(r.data || r.result.data); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const dkSum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-1', b))].join() + $('#dkt').value.trim();   // the editor writes the same file for the same slides
const dkDoc = () => dkf.contentWindow.deckcraft.docInspect();
const dkPost = async (path, bytes) => (await fetch(`/api/deck${path}?id=${pe.id || ''}&name=${encodeURIComponent($('#dkt').value.trim() || 'Untitled')}&from=${await dkFrom()}`, { method: 'POST', body: bytes })).json();
const dkFrom = async () => { const m = new Map(dkIds); return (await dkDoc()).slides.map(s => m.get(s.id) ?? '').join(); };
// what the editor has now is what later changes are measured against: which slides were touched
async function dkBase() { const d = await dkDoc(), b = await dkBytes(); dkIds = d.slides.map((s, i) => [s.id, i]); dkClean = await dkSum(b); await dkPost('/base', b); }
// close: Done. Otherwise ⌘S, and the editor stays open
async function dkStore(bytes, close) {
  dkSay('Saving…');
  const j = await dkPost('', bytes);
  if (j.error) { dkSay('Not saved: ' + j.error); return false; }
  pe = await api('/api/pres/' + j.id); dkTitle = pe.title; dkTold = ''; dkTouched = false;
  let none = 0;
  if (close) none = await dkDraw(); else await dkBase();
  dkSay('Saved');
  const lost = [dkLost(none), ...Object.entries(j.skipped || {}).map(([k, v]) => v + ' × ' + k)].filter(Boolean).join(', ');
  if (close && lost) alert('Saved. These stay in the file but will not show on the projector: ' + lost);
  await Promise.all([loadPres(), loadMedia()]);
  return true;
}
// the pictures of new or changed tables and charts. The editor draws them itself, so this waits until it is closed
const dkUndrawn = () => (pe && pe.slides || []).some(s => (s.els || []).some(e => e.fr != null && !e.img));
async function dkDraw() {
  if (!pe.deck || !dkUndrawn()) return 0;
  dkf.style.visibility = 'hidden'; const none = await dkFrames(pe.slides, pe.deck, dkSay);
  if (pe.slides.some(s => (s.els || []).some(e => e.fr != null && e.img))) await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) });
  return none;
}
// A safety copy of unfinished changes every few seconds, for when LAMP or the computer stops. The server keeps it beside the library
let dkKeeping = false, dkRest = 0;   // dkRest: no copy before this time, so that a very large file does not slow the typing
async function dkKeep() {
  if (!dkd.open || dkBusy || dkKeeping || !dkTouched || $('#dkok').disabled || Date.now() < dkRest) return; dkKeeping = true; dkTouched = false;
  const turn = dkTurn, t = performance.now();
  try { const b = await dkBytes(), sum = await dkSum(b); dkRest = Date.now() + (performance.now() - t) * 40; if (sum !== (dkTold || dkClean) && turn === dkTurn && dkd.open && !dkBusy) { const r = await dkPost('/draft', b); if (!r.error) dkTold = sum; } } catch (e) { console.warn('safety copy', e); }
  dkKeeping = false;
}
setInterval(dkKeep, 4000);
const dkForget = () => api('/api/deck/draft/drop', { method: 'POST', body: JSON.stringify({ id: pe && pe.id || 0 }) }).catch(() => {});
async function dkSave(close) {
  if (dkBusy || $('#dkok').disabled) return false; dkBusy = true;
  try {
    while (dkKeeping) await new Promise(ok => setTimeout(ok, 50));   // a safety copy on its way must not arrive after this
    const b = await dkBytes(); if (await dkSum(b) !== dkClean || (pe.deck && !pe.fv)) return await dkStore(b, close);
    if (close) await dkDraw(); else dkSay('Saved');
    return true;
  } catch (e) { dkSay('Not saved: ' + e.message); return false; }
  finally { dkBusy = false; }
}
// Things the editor gets wrong in a web view: ⌘C, ⌘X and ⌘V acting twice, ⇧⌘Z for redo, and the ribbon's Paste button (it never asks for the clipboard)
function dkKeys() {
  const w = dkf.contentWindow; let ui = null, menu = false;   // menu: the list under Paste is open
  // Present would start a show inside the editor and not on the projector, so it is covered. The editor draws everything on one picture and has no setting for this
  const cov = w.document.createElement('div'); cov.id = 'lamp_np'; w.document.body.append(cov);
  const cover = async () => { const u = await w.deckcraft.uiInspect().catch(() => null), s = u && u.ui.uiScale || 1; cov.style.cssText = `position:fixed;z-index:9;right:${46 * s}px;top:${5 * s}px;width:${84 * s}px;height:${28 * s}px;background:${getComputedStyle(document.documentElement).getPropertyValue('--bg')}`; };
  let cv = 0; for (const n of ['pointerup', 'keyup', 'resize']) w.addEventListener(n, () => { clearTimeout(cv); cv = setTimeout(cover, 120); }, true); new MutationObserver(cover).observe(document.documentElement, { attributeFilter: ['data-theme'] }); cover();
  for (const n of ['keydown', 'pointerup', 'paste', 'drop']) w.addEventListener(n, () => { dkTouched = true; }, true);
  const at = (e, s, x1, y1, x2, y2) => e.clientX > x1 * s && e.clientX < x2 * s && e.clientY > y1 * s && e.clientY < y2 * s;
  const paste = text => deckCall('edit.paste', text ? { text } : {}).catch(() => {});
  let late = 0;
  w.addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (k === 's' && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) dkSave(); return; }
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
// Tables, charts and SmartArt: the editor draws each one alone on a clear slide, and the picture takes its place on LAMP's slide.
// Gives back how many could not be drawn.
async function dkFrames(slides, deck, say) {
  const all = slides.flatMap((s, i) => (s.els || []).filter(e => e.fr != null && !e.img).map(e => ({ e, i }))); if (!all.length) return 0;
  say = say || (() => {}); let bad = 0;
  try {
    await dkLoad(); await dkGive([...new Set(all.flatMap(x => x.e.ff || []))], all.map(x => x.e.ft || '').join('') + ' 0123456789.,-%ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');
    for (let n = 0; n <= Math.max(...all.map(x => x.e.fr)); n++) {
      const now = all.filter(x => x.e.fr === n); if (!now.length) continue;
      const res = await fetch(`/api/deck/frames?m=${deck}&n=${n}`); if (!res.ok) throw new Error('the file could not be read');
      const bytes = await res.arrayBuffer(), name = 'frames-' + n + '-' + Date.now() + '.pptx';
      const opened = new Promise((ok, no) => { const t = setTimeout(() => no(new Error('the editor did not answer')), 20000), look = setInterval(async () => { const d = await dkf.contentWindow.deckcraft.docInspect().catch(() => null); if (d && JSON.stringify([d.title, d.name, d.path]).includes(name.slice(0, -5))) { clearInterval(look); clearTimeout(t); ok(); } }, 100); setTimeout(() => clearInterval(look), 20500); });
      dkf.contentWindow.postMessage({ type: 'deckcraft:open', name, bytes }, location.origin, [bytes]); await opened;
      for (const { e, i } of now) {
        say(`Drawing table or chart ${all.findIndex(x => x.e === e) + 1} of ${all.length}…`);
        const r = await deckCall('file.render', { slide: i, scale: 2, transparentBackground: true }), png = r.png || r.result.png;
        const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
        const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = im.width; c.height = im.height; g.drawImage(im, 0, 0);
        const px = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer); let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;   // where something was drawn: a table can be taller than its frame
        for (let y = 0, k = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, k++) if (px[k] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
        if (x1 < 0) { bad++; continue; }
        const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0);
        e.img = await putAsset(await new Promise(ok => o.toBlob(ok, 'image/png')), 'table.png', 'pres');
        const p = (v, d) => +(v / d * 100).toFixed(3); Object.assign(e, { x: p(x0, c.width), y: p(y0, c.height), w: p(o.width, c.width), h: p(o.height, c.height) });
      }
    }
  } catch (err) { console.warn('tables and charts', err); bad = all.filter(x => !x.e.img).length; }
  await dkShut(); return bad;
}
const dkLost = n => n ? n + ' × tables, charts or SmartArt' : '';
let dkTurn = 0;   // a newer open cancels an older one that is still loading
async function dkStart() {
  const turn = ++dkTurn;
  try {
    // the editor cannot see the computer's fonts, so it is given the ones these slides use
    const runs = (pe.slides || []).flatMap(x => (x.els || []).flatMap(e => (e.paras || []).flatMap(p => p.runs)));
    const names = [...new Set([...runs.map(r => r.f), 'Arial', 'Calibri'].filter(Boolean))];
    const frs = (pe.slides || []).flatMap(x => (x.els || []).filter(e => e.ff));
    await dkGive([...new Set([...names, ...frs.flatMap(e => e.ff)])], runs.map(r => r.t).join('') + frs.map(e => e.ft).join(''), dkSay);
  } catch (e) { console.warn('fonts', e); }
  try {
    dkTheme(); dkSay('Opening…'); if (!pe.deck) await dkPosters();
    // changes that were never finished, because LAMP or the computer stopped
    let left = await api('/api/deck/draft?id=' + (pe.id || 0)).catch(() => ({}));
    if (left.at && !await askLeft(left.title, left.at)) { await dkForget(); left = {}; }
    if (turn !== dkTurn || !dkd.open) return;
    const res = await fetch(left.at ? '/api/deck/draft?file=1&id=' + (pe.id || 0) : pe.id ? '/api/deck?pres=' + pe.id : '/blank-deck.dat');
    if (!res.ok) throw new Error('the file could not be read');
    const bytes = await res.arrayBuffer(); if (turn !== dkTurn || !dkd.open) return;
    const name = (pe.title || 'Presentation').replace(/[\\/:]/g, '-') + '.pptx'; await dkShut(); await dkLoad();
    dkf.contentWindow.postMessage({ type: 'deckcraft:open', name, bytes }, location.origin, [bytes]);
    for (let n = 0; !(await dkOpened()).length; n++) { if (n > 800) throw new Error('the editor did not answer'); await new Promise(ok => setTimeout(ok, 25)); }
    if (turn !== dkTurn || !dkd.open) return;
    if (left.at) { dkIds = (await dkDoc()).slides.map((s, i) => [s.id, left.from[i]]); $('#dkt').value = left.title; dkClean = '-'; } else await dkBase();
    if (dkAt) await deckCall('slide.go', { index: dkAt }).catch(() => {});
    await new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 60))); if (turn !== dkTurn || !dkd.open) return;
    dkTouched = false; dkSay(''); dkf.style.visibility = ''; $('#dkok').disabled = false; dkf.focus();
  } catch (e) { dkSay('This presentation could not be opened: ' + e.message); }
}
function dkClose() { dkTurn++; dkd.close(); dkShut(); if (pe && pe.id && isK(pv, 'pres', pe.id)) previewPres(pe.id); }
addEventListener('message', async e => {
  if (e.origin !== location.origin || e.source !== dkf.contentWindow || !e.data) return;
  const d = e.data;
  if (d.type === 'deckcraft:ready') { dkKeys(); dkReadyOk && dkReadyOk(); }
  else if (d.type === 'deckcraft:dirty') { if (d.dirty) { dkTouched = true; dkSay(''); } }
  else if (d.type === 'deckcraft:failed') { dkReady = null; dkSay('The editor could not start: ' + d.error); }
  else if (d.type === 'deckcraft:save') {   // ⌘S, or an export from the File menu
    if (/\.(pptx|deckcraft)$/i.test(d.name)) { return dkSave(); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bytes])); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
});
$('#dkok').onclick = async () => { if (await dkSave(true)) dkClose(); };
// Cancel: changes since the last save go, after a question. Anything saved with ⌘S stays
$('#dkx').onclick = async () => {
  if (dkBusy) return; const ready = !$('#dkok').disabled;
  if (ready && await dkSum(await dkBytes()) !== dkClean) { if (!await askYesNo('Close without saving?\n\nYour changes to this presentation will be lost.')) return; if (dkBusy || !dkd.open) return; }
  dkBusy = true; try { while (dkKeeping) await new Promise(ok => setTimeout(ok, 50)); if (ready) { await dkForget(); await dkDraw(); } } catch (e) { console.warn('close', e); } finally { dkBusy = false; }
  dkClose(); loadPres();
};
dkd.addEventListener('cancel', e => e.preventDefault());
$('#pdeck').onclick = () => openDeck();
dkd.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); if (!e.repeat) dkSave(); } });
