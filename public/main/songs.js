// The Songs tab: search, filter and the list.

// ---- songs
let fChords = '', bpmLo = 0, bpmHi = 0;   // the slowest and fastest song in the library
const fv = () => {
  const a = +$('#fb0').value, b = +$('#fb1').value;
  return { key: $('#fk').value, theme: $('#fth').value, time: $('#ft').value, chords: fChords, min: bpmHi && a > bpmLo ? a : '', max: bpmHi && b < bpmHi ? b : '' }
};
const fOn = f => [f.key, f.theme, f.time, f.chords, f.min || f.max].filter(Boolean).length,
  songUrl = (f, more = '') => '/api/songs?q=' + encodeURIComponent($('#q').value) + Object.entries(f).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join('') + more;
function paintF() {
  const f = fv(), n = fOn(f), span = bpmHi - bpmLo || 1, a = +$('#fb0').value, b = +$('#fb1').value;
  $('#fnum').hidden = !n;
  $('#fnum').textContent = n;
  $('#fbtn').classList.toggle('has', !!n);
  $('#fclr').disabled = !n;
  $('#fbpm').hidden = bpmHi <= bpmLo;
  $('#fbl').textContent = f.min || f.max ? a + ' to ' + b : 'Any';
  $('#frng').style.setProperty('--l', (a - bpmLo) / span * 100 + '%');
  $('#frng').style.setProperty('--r', (bpmHi - b) / span * 100 + '%');
  $$('#fch button').forEach(x => x.classList.toggle('on', x.dataset.c === fChords))
}
// grouped by its first theme, when that is ticked under Filter
const byTheme = () => $('#fgrp').checked, topTheme = s => (s.tags || '').split(',')[0].trim();
$('#fgrp').checked = localStorage.gfgrp === '1';
$('#fgrp').onchange = () => { localStorage.gfgrp = $('#fgrp').checked ? 1 : 0; load() };
$('#fsug').onclick = () => { fpShow(false); Themes.open() };
// the song in the preview is marked in the list. Only the mark moves: a list made again between the two clicks of a double-click would lose the second one
const markSongs = () => $$('#list .row').forEach(r => r.classList.toggle('on', isK(pv, 'song', +r.dataset.id)));
let loadN = 0;
async function load() {
  const f = fv(), n = ++loadN, got = await api(songUrl(f));
  if (n !== loadN) return;
  songs = byTheme() ? got.map((s, i) => [topTheme(s), i, s]).sort((a, b) => !a[0] - !b[0] || a[0].localeCompare(b[0]) || a[1] - b[1]).map(x => x[2]) : got;   // songs without a theme come last
  facets();
  paintF();   // a slow answer to an older search is dropped
  const any = fOn(f) || $('#q').value.trim();
  $('#lcount').textContent = songs.length + (songs.length === 500 ? '+' : '') + ' song' + (songs.length === 1 ? '' : 's') + (any ? ' found' : '');
  $('#lexp').disabled = !songs.length;
  let g = null; const head = s => { if (!byTheme()) return ''; const t = topTheme(s); if (t === g) return ''; g = t; return `<div class="vc"${t ? ' data-raw' : ''}>${E(t || 'No theme yet')}</div>`; };
  $('#list').innerHTML = songs.map(s => head(s) + `<div class="row${isK(pv,'song',s.id)?' on':''}" data-id="${s.id}"><i class="ck"></i><div><b>${E(s.title)}</b><small>${s.chords?'':'<i class="nc" title="This song has words only">No chords</i>'}${E(sub(s))}</small></div><span><button data-a="add" title="Add to service">+</button> <button data-a="edit" title="Edit">✎</button></span></div>`).join('') || (any ? '<p class="m">No songs match.</p>' : '<p class="m">No songs yet. Use “+ Add song”, or drop song files here.</p>');
  if (!S.songs.mode) S.songs.set = new Set([...S.songs.set].filter(id => songs.some(s => s.id === id)));
  paintSel('songs')
}
let fsig = '';
async function facets() {
  const f = await api('/api/facets'), sg = JSON.stringify(f);
  if (sg === fsig) return;
  fsig = sg;
  const was = JSON.stringify(fv());
  const fill = (sel, all, vals, lab) => {
    const c = sel.value;
    sel.innerHTML = `<option value="">${all}</option>` + vals.map(v => `<option value="${E(v)}">${E(lab?lab(v):v)}</option>`).join('');
    sel.value = vals.includes(c) ? c : ''
  };
  fill($('#fk'), 'All keys', f.keys);
  fill($('#fth'), 'All themes', f.themes);
  fill($('#ft'), 'All', f.times);
  const { min, max } = fv(), t = f.tempo || {};
  bpmLo = Math.floor((t.lo || 0) / 5) * 5;
  bpmHi = Math.ceil((t.hi || 0) / 5) * 5;
  for (const [k, v] of [['#fb0', min || bpmLo], ['#fb1', max || bpmHi]]) {
    $(k).min = bpmLo;
    $(k).max = bpmHi;
    $(k).value = v
  }
  paintF();
  if (JSON.stringify(fv()) !== was) load()
}   // the chosen key or theme has just gone from the library
let loadT;
$('#q').oninput = load;
$('#fpop').onchange = load;
$('#fpop').oninput = e => {
  if (e.target.type !== 'range') return;
  const a = $('#fb0'), b = $('#fb1');
  if (+a.value > +b.value) e.target.value = e.target === a ? b.value : a.value;
  a.style.zIndex = +a.value > (bpmLo + bpmHi) / 2 ? 1 : '';
  paintF();
  clearTimeout(loadT);
  loadT = setTimeout(load, 120)
};
$('#fch').onclick = e => { const b = e.target.closest('button'); if (b) { fChords = b.dataset.c; load() } };
$('#fclr').onclick = () => {
  for (const k of['#fk', '#fth', '#ft']) $(k).value = '';
  fChords = '';
  $('#fb0').value = bpmLo;
  $('#fb1').value = bpmHi;
  load()
};
const fpShow = on => { $('#fpop').hidden = !on; $('#fbtn').setAttribute('aria-expanded', on) };
$('#fbtn').onclick = () => fpShow($('#fpop').hidden);
document.addEventListener('pointerdown', e => { if (!e.target.closest('#fpop,#fbtn')) fpShow(false) });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#fpop').hidden) {
    e.stopPropagation();
    fpShow(false);
    $('#fbtn').focus()
  }
}, true);
$('#list').onclick = e => {
  const r = e.target.closest('.row');
  if (!r) return;
  const id = +r.dataset.id, a = e.target.dataset.a, s = songs.find(x => x.id === id);
  if (a === 'add') Services.add([songItem(s)]);
  else if (a === 'edit') window.View && View.now === 'simple' ? SimpleEdit.open(id) : edit(id); else if (selClick('songs', id, e)) {} else if (dbl('s' + id)) liveSong(id, true); else preview(id, true)
};
