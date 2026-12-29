// The Simple layout: change the words of a song. Only the words: the chords, the second language, the key and the order of the sections stay as they are (Chords.reword), and Undo brings the old words back.
window.SimpleEdit = (() => {
  const d = $('#sed'), box = $('#sed_l'); let song = null, secs = [];
  const boxes = () => [...box.querySelectorAll('textarea')], grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; };
  const body = () => Chords.fromSections(secs.map((s, i) => ({ ...s, text: Chords.reword(s.text, boxes()[i].value) })).filter(s => s.text.trim())), changed = () => boxes().some((t, i) => t.value !== Chords.bare(secs[i].text));
  // i: the slide that is on the screen now, so its words are the ones in view
  async function open(id, name) {
    song = await api('/api/songs/' + id); if (!song.id) return toast('That song is no longer in the library', 1);
    secs = Chords.parseSections(song.body || ''); if (!secs.length) secs = [{ label: 'Verse 1', text: '' }];
    $('#sed_t').textContent = song.title; box.innerHTML = secs.map(s => `<label><span data-raw>${E(s.label)}</span><textarea spellcheck="false" rows="1"></textarea></label>`).join('');
    d.showModal(); boxes().forEach((t, i) => { t.value = Chords.bare(secs[i].text); grow(t); });
    const at = Math.max(0, secs.findIndex(s => s.label === name)), t = boxes()[at]; t.focus({ preventScroll: true }); t.setSelectionRange(0, 0); box.scrollTop = at ? t.closest('label').offsetTop - box.offsetTop : 0;
  }
  const put = async b => { await api('/api/songs', { method: 'POST', body: JSON.stringify({ ...song, body: b }) }); await load(); if (isK(pv, 'song', song.id)) { cache.delete('song:' + song.id); renderLive(); } };   // when it is live, the server puts the new words on the screens
  const leave = async () => { if (!changed() || await askYesNo('Close without saving?\n\nYour changes to this song will be lost.')) d.close(); };
  box.oninput = e => grow(e.target); $('#sed_no').onclick = leave; d.oncancel = e => { e.preventDefault(); leave(); };
  $('#sed_ok').onclick = once(async () => {
    if (!changed()) return d.close(); const was = song.body, b = body(); if (!b.trim()) return toast('A song needs at least one word.', 1);
    await put(b); d.close(); toast('Saved', 0, () => put(was));
  });
  return { open };
})();
