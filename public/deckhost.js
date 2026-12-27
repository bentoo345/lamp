// Runs the whole DeckCraft editor (public/deckcraft/) over LAMP, using its ?host=parent messages.
// The .pptx is the presentation's master copy; LAMP reads it again after every save.
const dkd = $('#dkd'), dkf = $('#dkf'), dkSay = t => $('#dks').textContent = t;
let dkDirty = false;
async function openDeck() {
  if (!(await fetch('/deckcraft/index.html', { method: 'HEAD' }).then(r => r.ok, () => false))) return alert('DeckCraft is not installed yet. Connect to the internet, run “npm run deckcraft” in the LAMP folder, then start LAMP again.');
  const used = (pe.slides || []).some(s => s.img || (s.text || '').trim() || (s.els || []).length > 1);
  if (!pe.deck && used && !await askYesNo('This presentation has no PowerPoint file, so DeckCraft starts empty and saving there replaces these slides. To keep them, import the original PowerPoint again. Continue?')) return;
  pe.title = $('#p_title').value; dkDirty = false; dkSay('Loading DeckCraft…'); dkd.showModal(); dkf.src = '/deckcraft/index.html?host=parent&presenter=false';
}
addEventListener('message', async e => {
  if (e.origin !== location.origin || e.source !== dkf.contentWindow || !e.data) return;
  const d = e.data;
  if (d.type === 'deckcraft:ready') {
    const bytes = await (await fetch(pe.deck ? '/api/deck?m=' + pe.deck : '/blank-deck.dat')).arrayBuffer();
    dkf.contentWindow.postMessage({ type: 'deckcraft:open', name: (pe.title || 'Presentation').replace(/[\\/:]/g, '-') + '.pptx', bytes }, location.origin, [bytes]);
    dkSay('Press ⌘S (Ctrl+S) to save into LAMP'); dkf.focus();
  } else if (d.type === 'deckcraft:dirty') { dkDirty = d.dirty; if (d.dirty) dkSay('Not saved yet: press ⌘S (Ctrl+S)'); }
  else if (d.type === 'deckcraft:failed') dkSay('DeckCraft could not start: ' + d.error);
  else if (d.type === 'deckcraft:save') {
    if (/\.deckcraft$/i.test(d.name)) return dkSay('Not saved. Use Save As and choose PowerPoint (.pptx).');
    if (!/\.pptx$/i.test(d.name)) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bytes])); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return dkSay('Exported ' + d.name); }
    dkSay('Saving…');
    const j = await (await fetch(`/api/deck?id=${pe.id || ''}&name=${encodeURIComponent(pe.title || d.name.replace(/\.pptx$/i, ''))}`, { method: 'POST', body: d.bytes })).json();
    if (j.error) return dkSay('Not saved: ' + j.error);
    pe = await api('/api/pres/' + j.id); psaved = true; dkDirty = false; $('#p_title').value = pe.title; $('#pdel').hidden = false;
    await loadMedia(); renderPe(); renderPres();
    const lost = Object.entries(j.skipped || {}).map(([k, v]) => v + ' × ' + k).join(', ');
    dkSay(lost ? 'Saved, but these will not show on the projector: ' + lost : 'Saved to LAMP');
  }
});
$('#dkx').onclick = async () => { if (dkDirty && !await askYesNo('Close DeckCraft without saving the changes?')) return; dkd.close(); dkf.src = 'about:blank'; };
dkd.addEventListener('cancel', e => e.preventDefault());
$('#pdeck').onclick = openDeck;
