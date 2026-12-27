// The slide editor: DeckCraft (public/deckcraft/) driven through its ?host=parent messages and window.deckcraft calls.
// LAMP gives it a .pptx plus the fonts that file uses, and reads the .pptx back into slides on Done.
const dkd = $('#dkd'), dkf = $('#dkf'), dkSay = t => $('#dks').textContent = t;
let dkDirty = false, dkTitle = '', dkBusy = false;
const deckCall = (cmd, params) => dkf.contentWindow.deckcraft.execute(cmd, params);
async function openDeck() {
  if (dkd.open) return;
  if (!(await fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok, () => false))) return alert('The slide editor has not been downloaded yet. Connect to the internet, run “npm run deckcraft” in the LAMP folder, then start LAMP again.');
  if (pd.open) {   // changes made in the list are saved first, so the editor shows them
    pe.title = $('#p_title').value.trim() || 'Untitled';
    const r = await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) });
    psaved = true; pd.close(); pe = await api('/api/pres/' + (pe.id || r.id));
  }
  dkDirty = false; dkTitle = pe.title || ''; $('#dkt').value = dkTitle; dkSay('Opening…'); $('#dkok').disabled = true; dkd.showModal(); dkf.src = '/deckcraft/index.html?host=parent&presenter=false';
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
async function dkStart() {
  try {
    // the editor cannot see the computer's fonts, so it is given the ones these slides use
    const used = (pe.slides || []).flatMap(s => (s.els || []).flatMap(e => (e.paras || []).flatMap(p => p.runs.map(r => r.f))));
    const names = [...new Set([...used, 'Arial', 'Calibri'].filter(Boolean))];
    const found = await api('/api/deckfonts', { method: 'POST', body: JSON.stringify(names) });
    for (let i = 0; i < found; i++) {
      dkSay(`Loading fonts ${i + 1} of ${found}…`);
      const data = await (await fetch('/api/deckfont?i=' + i)).text();
      await deckCall('font.add', { data }).catch(() => {});   // one unreadable font must not stop the rest
    }
  } catch (e) { console.warn('fonts', e); }
  const res = await fetch(pe.id ? '/api/deck?pres=' + pe.id : '/blank-deck.dat');
  if (!res.ok) return dkSay('This presentation could not be opened.');
  const bytes = await res.arrayBuffer();
  dkf.contentWindow.postMessage({ type: 'deckcraft:open', name: (pe.title || 'Presentation').replace(/[\\/:]/g, '-') + '.pptx', bytes }, location.origin, [bytes]);
  dkSay(''); $('#dkok').disabled = false; dkf.focus();
}
function dkClose() { dkd.close(); dkf.src = 'about:blank'; if (pe.id && isK(pv, 'pres', pe.id)) previewPres(pe.id); }
addEventListener('message', async e => {
  if (e.origin !== location.origin || e.source !== dkf.contentWindow || !e.data) return;
  const d = e.data;
  if (d.type === 'deckcraft:ready') dkStart();
  else if (d.type === 'deckcraft:dirty') { dkDirty = d.dirty; if (d.dirty) dkSay(''); }
  else if (d.type === 'deckcraft:failed') dkSay('The editor could not start: ' + d.error);
  else if (d.type === 'deckcraft:save') {   // ⌘S, or an export from the File menu
    if (/\.pptx$/i.test(d.name)) return dkStore(d.bytes);
    if (/\.deckcraft$/i.test(d.name)) return dkSay('Press Done to save into LAMP.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bytes])); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
});
$('#dkok').onclick = async () => {
  if (dkBusy) return; dkBusy = true;
  try {
    const renamed = $('#dkt').value.trim() !== dkTitle;
    if (dkDirty || renamed) {
      const r = await deckCall('file.saveBytes', { format: 'pptx' });
      const bin = atob((r.data || r.result.data)), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      if (renamed && pe.id) await api('/api/pres', { method: 'POST', body: JSON.stringify({ ...pe, title: $('#dkt').value.trim() || 'Untitled' }) });
      if (!await dkStore(bytes)) return;
    }
    dkClose();
  } catch (e) { dkSay('Not saved: ' + e.message); }
  finally { dkBusy = false; }
};
$('#dkx').onclick = async () => { if (dkDirty && !await askYesNo('Discard your changes?')) return; dkClose(); };
dkd.addEventListener('cancel', e => e.preventDefault());
$('#pdeck').onclick = openDeck;
