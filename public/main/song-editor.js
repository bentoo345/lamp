// The song editor, importing songs, and changing the key of a song.

// ---- song editor
const dlg = $('#dlg'),
  F = k => $('#f_' + k),
  ta = i => whole ? $('#wtx') : $$('#secs .l1')[i],
  ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  ALT = { Db: 'C#', 'D#': 'Eb', 'G#': 'Ab', 'A#': 'Bb' };
const CHORDONLY = ['Intro', 'Outro', 'Interlude', 'Instrumental', 'Turnaround'],
  toEd = a => a.map(s => ({ ...Chords.splitLabel(s.label), text: s.text, second: s.second || '' }));
const fromEd = () => Chords.fromSections(secs.filter(s => s.text.trim()).map(s => ({ label: Chords.joinLabel(s), text: s.text, second: s.second })));
F('root').innerHTML += ROOTS.map(k => `<option>${k}</option>`).join('');
F('time').innerHTML += ['4/4', '3/4', '6/8', '2/4', '12/8', '2/2', '9/8'].map(k => `<option>${k}</option>`).join('');
$('#addbtns').innerHTML = ['Verse', 'Chorus', 'Pre-Chorus', 'Post-Chorus', 'Bridge', 'Tag', 'Intro', 'Interlude', 'Instrumental', 'Turnaround', 'Ending', 'Outro'].map(t => `<button data-t="${t}">+ ${t}</button>`).join('');
const keyStr = () => F('root').value ? F('root').value + F('mode').value : '', base = () => Chords.diatonic(keyStr());
const edPv = () => {
  const box = $('#edpv'), top = box.scrollTop, sl = Chords.slides(fromEd());
  box.innerHTML = sl.map((s, i) => card(s, 0, '', true, first(sl, i))).join('') || '<p class="m">Your slides appear here as you type.</p>';
  // between two lines: a place to start a new slide; above a slide you started yourself: a way to join it back
  const at = [];
  secs.forEach((s, i) => edLines(s).forEach((l, k) => at.push({ i, k, own: l.own })));
  let n = 0;
  $$('#edpv .card').forEach((c, j) => [...c.querySelectorAll('.ln:not(.l2)')].slice(0, sl[j].lines.length).forEach((ln, x) => {
    const a = at[n++];
    if (!a || !a.k || (!x && !a.own)) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = x ? 'cut' : 'join';
    b.dataset.i = a.i;
    b.dataset.k = a.k;
    if (x) b.setAttribute('aria-label', 'Start a new slide here'); else { b.textContent = 'Join with the slide above'; }
    ln.before(b)
  }));
  box.scrollTop = top
};
// the lines of a section that are shown, with their place in its text; own = a blank line above starts a new slide
const edLines = s => {
  const t = s.text.split('\n'), out = [];
  t.forEach((l, at) => {
    if (l.trim() && !/^\{.*\}$/.test(l)) out.push({ at, own: out.length > 0 && t.slice(out[out.length - 1].at + 1, at).some(x => !x.trim()) })
  });
  return out
};
function cutAt(i, k, on) {
  const kindOf = s => s.type === 'Other' ? s.other.toLowerCase().replace(/\s*\d+$/, '') : s.type, n = edLines(secs[i]).length, done = [];
  secs.forEach((s, j) => {
    const L = edLines(s);
    if (j !== i && !($('#cutall').checked && kindOf(s) === kindOf(secs[i]) && L.length === n) || L[k].own === on) return;
    const t = s.text.split('\n');
    if (on) t.splice(L[k].at, 0, ''); else for (let x = L[k].at - 1; x > L[k - 1].at; x--) if (!t[x].trim()) t.splice(x, 1);
    s.text = t.join('\n');
    done.push(Chords.joinLabel(s))
  });
  tgt = null;
  renderSecs();
  $('#msg').textContent = '✓ ' + (on ? 'New slide before line ' + (k + 1) + ' in ' : 'Joined again in ') + [...new Set(done)].join(', ') + '.'
}
$('#edpv').onclick = e => {
  const b = e.target.closest('.cut,.join');
  if (b) cutAt(+b.dataset.i, +b.dataset.k, b.classList.contains('cut'))
};
function pal() {
  const b = base(), v = Chords.variations(lastChord), btn = (c, k) => `<button type="button"${k?' data-k="1"':''}>${c}</button>`;
  $('#pal').innerHTML = (b.length ? `<div class="m">Key chords · Alt+1 to Alt+7</div>` + b.map(c => btn(c, 1)).join('') : '<div class="m">Pick a key above to see chord suggestions</div>')
    + (v.length ? `<div class="m">${tgt?'Replace '+lastChord+' with':'Variations of '+lastChord}</div>` + v.map(c => btn(c)).join('') : '')
}
// the whole song as one text: the same sections, written with [Verse 1] headings
let whole = false, edSig = '';
const readWhole = () => { secs = toEd(Chords.fromWhole($('#wtx').value)); unpack(kept); if (duo) readTwo() };
// A song keeps every language it was given. s.tr = a section's words in each of them, so that they go along when it is moved, renamed or copied;
// s.second = the one on the slides, in the language `lang`. kept = all of them while the song is one text: headings are half typed there
let lang = 'zh', kept = {}, translating = false;
const pack = () => { const t = {}; for (const s of secs) for (const [l, w] of Object.entries(s.tr || {})) if (w.trim()) (t[l] = t[l] || []).push([Chords.joinLabel(s), w]); return t };
function unpack(t) {
  secs.forEach(s => { s.tr = {} });
  for (const [l, a] of Object.entries(t || {})) {
    const left = a.map(x => [...x]), add = (s, w) => { s.tr[l] = (s.tr[l] ? s.tr[l] + '\n\n' : '') + w };
    for (const s of secs) { const i = left.findIndex(x => x[0].toLowerCase() === Chords.joinLabel(s).toLowerCase()); if (i >= 0) add(s, left.splice(i, 1)[0][1]) }
    for (const s of secs) if (left.length && !s.tr[l]) add(s, left.shift()[1]);   // renamed sections: in the order written
    if (secs.length) left.forEach(x => add(secs[secs.length - 1], x[1]))
  }
}
const stash = () => { if (duo) secs.forEach(s => { s.tr = { ...s.tr, [lang]: s.second || '' } }) };
const showLang = l => { lang = l; secs.forEach(s => { s.second = (s.tr || {})[l] || '' }) };
const langsNow = () => { stash(); const t = pack(); return { on: duo && t[lang] ? lang : '', last: lang, t } };
// the second language: a text beside each section, or beside the whole song. duo: the box is ticked
let duo = false;
const readTwo = () => { const got = Chords.giveSecond(secs.map(s => ({ label: Chords.joinLabel(s), text: s.text })), $('#wt2').value); secs.forEach((s, i) => { s.second = got[i].second }) };
const showTwo = on => { duo = on; $('#ed_two').checked = on; dlg.classList.toggle('duo', on) };
$('#ed_two').onchange = e => {
  const on = e.target.checked;
  if (whole) readWhole();
  stash();
  const t = pack();
  if (on) showLang(t[lang] ? lang : Object.keys(t)[0] || localStorage.gtrl || lang); else secs.forEach(s => { s.second = '' });
  showTwo(on);
  renderSecs();
  $('#msg').textContent = !on && t[lang] ? 'Not shown any more. The words stay with the song.' : '';
  if (on) (whole ? $('#wt2') : $('#secs .l2t') || $('#wt2')).focus()
};
// ...or a translation that can be sung to the same tune, as a draft to change
const TRL = [['zh', '简体中文'], ['zh-Hant', '繁體中文'], ['ms', 'Bahasa Melayu'], ['ta', 'தமிழ்'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'], ['km', 'ខ្មែរ'], ['en', 'English'], ['hi', 'हिन्दी'], ['ja', '日本語'], ['ko', '한국어'], ['fil', 'Filipino'], ['th', 'ไทย'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português']];
$('#tr_l').innerHTML = TRL.map(([v, t]) => `<option value="${v}" data-raw>${t}</option>`).join('');
$('#tr_l').insertAdjacentHTML('beforeend', '<option value="other">Other language</option>');
const markLangs = () => {   // a tick beside each language this song has
  stash();
  const t = pack();
  for (const o of $('#tr_l').options) { const n = o.textContent.replace(/ ✓$/, ''); o.textContent = n + (t[o.value] ? ' ✓' : '') }
  $('#tr_l').value = lang;
  $('#tr_go').disabled = translating || lang === 'other'
};
// which language words can be in, by their letters
const LETTERS = { ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u, zh: /\p{Script=Han}/u, 'zh-Hant': /\p{Script=Han}/u, ta: /\p{Script=Tamil}/u, km: /\p{Script=Khmer}/u, th: /\p{Script=Thai}/u, hi: /\p{Script=Devanagari}/u, vi: /[ăđơưạảấầẩậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i };
const fits = (l, t) => l === 'other' || !t.trim() || (l in LETTERS && l !== 'vi' ? LETTERS[l] : /\p{Script=Latin}/u).test(t);
const guessLang = t => { if (fits(lang, t)) return lang; const l = Object.keys(LETTERS).find(l => LETTERS[l].test(t)), was = localStorage.gtrl; return l || (was && fits(was, t) ? was : /\p{Script=Latin}/u.test(t) ? 'ms' : 'other') };
const secondText = () => secs.map(s => s.second || '').join('\n');
// words pasted under the wrong language are moved to their own, unless that one has words already
function settle(to) {
  if (whole) readWhole();
  const t = secondText(), l = to || guessLang(t);
  if (l === lang || secs.some(s => ((s.tr || {})[l] || '').trim())) return false;
  secs.forEach(s => { delete (s.tr || {})[lang] });
  if (whole) delete kept[lang];
  lang = l;
  markLangs();
  return true
}
$('#wt2').onchange = () => { settle(); markLangs(); kept = pack() };
$('#tr_l').onchange = e => {
  const l = localStorage.gtrl = e.target.value;
  if (whole) readWhole();
  if (!fits(lang, secondText()) && fits(l, secondText()) && settle(l)) return;   // the list was on the wrong language: only its name changes
  stash();
  showLang(l);
  renderSecs();
  const have = [...$('#tr_l').options].filter(o => / ✓$/.test(o.textContent)).map(o => o.textContent.slice(0, -2));
  $('#msg').textContent = have.length ? I18N.t('Kept with this song: {}. The screens show the language chosen here.').replace('{}', () => have.join(', ')) : ''
};
const sungLine = l => /^\{.*\}$/.test(l) ? '' : l.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
$('#tr_go').onclick = async() => {
  const b = $('#tr_go'), msg = t => { $('#msg').textContent = t };
  if (b.disabled) return;
  if (whole) readWhole();
  if (secs.some(s => s.second) && !await askYesNo('Replace the second language with a new translation?')) return;
  const song = editing, to = lang, was = secs.map(s => s.text), label = b.textContent;
  b.disabled = translating = true;
  b.textContent = I18N.t('Translating…');
  msg('');
  const r = await api('/api/songs/translate', { method: 'POST', body: JSON.stringify({ title: F('title').value, lang, sections: secs.map(s => ({ label: Chords.joinLabel(s), lines: s.text.split('\n').map(sungLine).filter(Boolean) })) }) }).catch(e => ({ error: e.message }));
  translating = false;
  b.disabled = lang === 'other';
  b.textContent = label;
  if (editing !== song || !dlg.open || !duo || lang !== to) return;   // another song or language was chosen meanwhile
  if (r.error || !r.sections) return msg(r.error || 'The translation did not work. Try again.');
  if (whole) readWhole();
  if (secs.length !== was.length || secs.some((s, i) => s.text !== was[i])) return msg('The words changed while LAMP was translating. Press Translate again.');
  secs.forEach((s, i) => { let n = 0; s.second = s.text.split('\n').map(l => !l.trim() ? '' : sungLine(l) ? r.sections[i][n++] : null).filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim() });
  renderSecs();
  msg('✓ ' + I18N.t('A draft by {}. Sing it through, and ask someone who speaks the language to check it.').replace('{}', () => r.by) + (r.off ? ' ' + I18N.t('Lines that may not fit the tune: {}').replace('{}', r.off) : ''))
};
$('#wt2').oninput = () => { readTwo(); edPv() };
function setWhole(on) {
  if (whole && !on) readWhole();
  whole = on;
  $('#edl').classList.toggle('w', on);
  $('#wtip').hidden = !on;
  $$('#edm button').forEach(b => b.classList.toggle('on', (b.dataset.w === '1') === on));
  act = -1;
  tgt = null;
  renderSecs()
}
$('#edm').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const on = b.dataset.w === '1';
  if (on === whole) return;
  setWhole(on);
  localStorage.gwhole = +on;
  if (on) $('#wtx').focus()
};
// a section's boxes are as tall as its words, wrapped lines too
function grow() {
  if (!whole && dlg.open) document.querySelectorAll('#secs .tw').forEach(w => { const b = [...w.children]; b.forEach(t => t.style.height = ''); const h = Math.max(...b.map(t => t.scrollHeight + 2)); b.forEach(t => { if (h > t.offsetHeight) t.style.height = h + 'px' }) })
}
function renderSecs(focus) {
  markLangs();
  if (whole) {
    kept = pack();
    const t = $('#wtx');
    t.value = Chords.toWhole(secs.map(s => ({ label: Chords.joinLabel(s), text: s.text })));
    if (duo) $('#wt2').value = secs.some(s => s.second) ? Chords.toWhole(secs.map(s => ({ label: Chords.joinLabel(s), text: s.second || '' }))) : '';
    t.setSelectionRange(0, 0);
    t.scrollTop = 0;
    return edPv()
  }
  $('#secs').innerHTML = secs.map((s, i) => `<div class="sec" data-i="${i}" style="--c:${Chords.color(Chords.joinLabel(s))}"><div class="sh"><select class="ty">${Chords.TYPES.concat('Other').map(t=>`<option${t===s.type?' selected':''}>${t}</option>`).join('')}</select>${s.type==='Other'?`<input class="ot" value="${E(s.other)}" placeholder="Section name">`:`<input class="nu" type="number" min="1" max="20" value="${s.num}" placeholder="No.">`}<span class="grow"></span><button data-a="up">↑</button><button data-a="dn">↓</button><button data-a="dup" title="Duplicate">⧉</button><button data-a="rm" title="Delete section">${TRASH}</button></div><div class="tw"><textarea class="l1" rows="${Math.max(3,s.text.split('\n').length+1)}" placeholder="${CHORDONLY.includes(s.type)?'Chords only: click chords above, or type [G] [C] [D]':'Words and chords for this section'}">${E(s.text)}</textarea>${duo?`<textarea class="l2t" placeholder="Second language, line by line">${E(s.second)}</textarea>`:''}</div></div>`).join('') || '<p class="m">No sections yet. Use the buttons below to add a Verse, Chorus and so on.</p>';
  grow();
  if (focus != null) { const t = ta(focus); t && t.focus() }
  edPv()
}
function put(i, s, e, chord) {
  const t = ta(i),
    sec = whole ? toEd(Chords.fromWhole(t.value.slice(0, s))).pop() : secs[i],
    tail = sec && CHORDONLY.includes(sec.type) && s === e ? ' ' : '';
  t.setRangeText('[' + chord + ']' + tail, s, e, 'end');
  t.focus();
  if (whole) readWhole(); else secs[i].text = t.value;
  tgt = { i, s, e: s + chord.length + 2 };
  lastChord = chord;
  act = i;
  pal();
  edPv()
}
function chordAt(t) {
  const p = t.selectionStart, re = /\[[^\]]+\]/g;
  let m;
  while ((m = re.exec(t.value))) if (p >= m.index && p <= m.index + m[0].length) return { s: m.index, e: m.index + m[0].length, c: m[0].slice(1, -1) };
  return null
}
function insChord(c) {
  const i = whole ? 0 : act >= 0 ? act : secs.length - 1;
  if (i < 0 || !ta(i)) return alert('Add a section first.');
  const t = ta(i);
  put(i, t.selectionStart, t.selectionEnd, c)
}
function swapChord(c) {
  if (tgt && ta(tgt.i) && ta(tgt.i).value.slice(tgt.s, tgt.e) === '[' + lastChord + ']') return put(tgt.i, tgt.s, tgt.e, c);
  const i = whole ? 0 : act >= 0 ? act : secs.length - 1, t = ta(i), h = t && chordAt(t);
  if (h) return put(i, h.s, h.e, c);
  insChord(c)
}
// several artists: each name is a chip; stored as "A, B, C"
let arts = [];
function addArt(t) {
  const v = t === undefined ? F('artin').value : t;
  F('artin').value = '';
  for (const n of String(v).split(/\s*[|;,]\s*/).map(x => x.trim()).filter(Boolean)) if (!arts.some(a => a.toLowerCase() === n.toLowerCase())) arts.push(n);
  $$('#artists .arc').forEach(x => x.remove());
  arts.forEach((a, i) => {
    const c = document.createElement('span');
    c.className = 'arc';
    c.innerHTML = E(a) + '<button type="button" data-i="' + i + '" title="Remove">×</button>';
    $('#artists').insertBefore(c, F('artin'))
  });
  F('author').value = arts.join(', ')
}
$('#artists').onclick = e => {
  const b = e.target.closest('button');
  if (b) { arts.splice(+b.dataset.i, 1); addArt('') } else F('artin').focus()
};
F('artin').onkeydown = e => {
  if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addArt() } else if (e.key === 'Backspace' && !e.target.value && arts.length) { arts.pop(); addArt('') }
};
F('artin').onblur = () => addArt();
F('artin').onpaste = () => setTimeout(() => addArt());
async function edit(id, draft) {
  editing = id ? await api('/api/songs/' + id) : draft || {};   // draft = an import not saved yet
  for (const k of['title', 'author', 'ccli', 'tags', 'tempo']) F(k).value = editing[k] || '';
  arts = [];
  addArt(editing.author || '');
  F('time').value = editing.timesig || '';
  const km = /^([A-G][#b]?)(m)?$/.exec(editing.key || '');
  F('root').value = km ? (ALT[km[1]] || km[1]) : '';
  F('mode').value = km && km[2] ? 'm' : '';
  secs = toEd(Chords.parseSections(editing.body || ''));
  if (!secs.length) secs = [{ type: 'Verse', num: '1', other: '', text: '', second: '' }];
  {
    const L = editing.langs || {}, has = secs.some(s => s.second), t = secondText(), words = secs.map(s => s.second);
    duo = false;
    unpack(L.t);
    lang = L.on || L.last || localStorage.gtrl || 'zh';
    if (has) lang = guessLang(t);
    secs.forEach((s, i) => { s.second = words[i] });   // what is on the slides counts, also when it was changed elsewhere
    showTwo(has)
  }
  act = -1;
  tgt = null;
  lastChord = '';
  $('#trk').value = '';
  $('#msg').textContent = '';
  $('#del').hidden = !id;
  await seFill(id);
  showPage(1);
  pal();
  whole = false;
  setWhole(localStorage.gwhole === '1');
  dlg.showModal(); grow();
  edSig = draft ? '' : edNow()
}
// closing with unsaved changes asks first
const edNow = () => JSON.stringify([...['title', 'author', 'ccli', 'tags', 'tempo', 'time'].map(k => F(k).value), keyStr(), fromEd(), langsNow().t, $('#se_on').checked ? tsRead('se') : 0]);
async function edLeave() {
  addArt();
  if (edNow() === edSig || await askYesNo('Close without saving?\n\nYour changes to this song will be lost.')) dlg.close()
}
$('#edcancel').onclick = edLeave;
dlg.oncancel = e => { if (e.target === dlg) { e.preventDefault(); edLeave() } };
$('#del').innerHTML = $('#pdel').innerHTML = TRASH + ' Delete';
const am = $('#addmenu');
$('#new').onclick = e => { e.stopPropagation(); am.hidden = !am.hidden };
document.addEventListener('click', e => { if (!am.hidden && !e.target.closest('#addmenu')) am.hidden = true });
am.onclick = async e => {
  const b = e.target.closest('button');
  if (!b) return;
  am.hidden = true;
  if (b.dataset.a === 'imp') imp.click();
  else {
    await edit(0);
    if (b.dataset.a === 'paste') {
      secs = [];
      setWhole(true);
      edSig = edNow();
      $('#wtx').focus()
    }
  }
};
{
  const vs = $('#v_songs'), ok = e => [...(e.dataTransfer && e.dataTransfer.types || [])].includes('Files');   // drop song files anywhere on the Songs list
  vs.ondragover = e => { if (ok(e)) { e.preventDefault(); vs.classList.add('drop') } };
  vs.ondragleave = e => { if (!vs.contains(e.relatedTarget)) vs.classList.remove('drop') };
  vs.ondrop = async e => {
    vs.classList.remove('drop');
    if (!ok(e)) return;
    e.preventDefault();
    e.stopPropagation();   // otherwise the whole column adds the files to Media as well
    const ens = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean), fb = [...e.dataTransfer.files];
    importSongs(await dropped(ens, fb))
  }
}
F('root').onchange = F('mode').onchange = pal;
function showPage(p) {
  $$('.tabs button').forEach(b => b.classList.toggle('on', +b.dataset.p === p));
  $('#pg1').hidden = p !== 1;
  $('#pg2').hidden = p !== 2;
  $('#pg3').hidden = p !== 3;
  $('#back').hidden = p === 1;
  $('#nextp').hidden = p === 3;
  $('#nextp').textContent = p === 1 ? 'Next: Details →' : 'Next: Style →';
  if (p === 3) tsShow('se')
}
$('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) showPage(+b.dataset.p) };
const curPage = () => +$('.tabs button.on').dataset.p;
$('#nextp').onclick = () => showPage(curPage() + 1);
$('#back').onclick = () => showPage(curPage() - 1);
$('#addbtns').onclick = e => {
  const t = e.target.dataset.t;
  if (!t) return;
  secs.push({ type: t, num: t === 'Verse' ? String(secs.filter(s => s.type === 'Verse').length + 1) : '', other: '', text: '', second: '' });
  act = secs.length - 1;
  tgt = null;
  renderSecs(act)
};
$('#pal').onclick = e => {
  const b = e.target;
  if (b.tagName === 'BUTTON') b.dataset.k ? insChord(b.textContent) : swapChord(b.textContent)
};
$('#secs').oninput = e => {
  const i = +e.target.closest('.sec').dataset.i, t = e.target;
  if (t.matches('.l1')) secs[i].text = t.value;
  else if (t.matches('.l2t')) secs[i].second = t.value;
  else if (t.matches('.nu')) secs[i].num = t.value; else if (t.matches('.ot')) secs[i].other = t.value;
  if (t.matches('textarea') && t.scrollHeight > t.clientHeight + 2) grow();
  edPv()
};
$('#secs').onchange = e => {
  if (e.target.matches('.l2t')) { settle(); markLangs() }
  if (e.target.matches('.ty')) {
    const i = +e.target.closest('.sec').dataset.i;
    secs[i].type = e.target.value;
    renderSecs()
  }
};
$('#secs').onfocusin = e => { const s = e.target.closest('.sec'); if (s && e.target.matches('textarea')) act = +s.dataset.i };
const track = e => {
  if (!e.target.matches('.l1,#wtx')) return;
  const i = whole ? 0 : +e.target.closest('.sec').dataset.i, c = chordAt(e.target);
  if (c) {
    tgt = { i, s: c.s, e: c.e };
    lastChord = c.c;
    pal()
  } else tgt = null
};
$('#secs').onkeyup = track;
$('#secs').onclick = e => {
  if (e.target.matches('textarea')) return track(e);
  const a = e.target.dataset.a, s = e.target.closest('.sec');
  if (!a || !s) return;
  const i = +s.dataset.i;
  if (a === 'rm') secs.splice(i, 1);
  else if (a === 'dup') secs.splice(i + 1, 0, { ...secs[i] });
  else if (a === 'up' && i > 0) [secs[i - 1], secs[i]] = [secs[i], secs[i - 1]];
  else if (a === 'dn' && i < secs.length - 1) [secs[i + 1], secs[i]] = [secs[i], secs[i + 1]];
  tgt = null;
  renderSecs()
};
$('#secs').onkeydown = $('#wtx').onkeydown = e => {
  if (e.altKey && /^Digit[1-7]$/.test(e.code)) { e.preventDefault(); insChord(base()[+e.code.slice(5) - 1]) }
};
$('#secs').onpaste = e => {
  if (!e.target.matches('.l1')) return;
  const t = e.clipboardData.getData('text/plain'), n = t.replace(/\r/g, '').split('\n').filter(Chords.isChordLine).length;
  if (!n) return;
  e.preventDefault();
  document.execCommand('insertText', false, Chords.toChordPro(t));
  $('#msg').textContent = '✓ Converted ' + n + ' chord line(s).'
};
$('#wtx').onkeyup = $('#wtx').onclick = track;
$('#wtx').oninput = () => { readWhole(); edPv() };
$('#wtx').onpaste = e => {
  const t = e.clipboardData.getData('text/plain').replace(/\r/g, ''), box = e.target;
  if (!t.includes('\n')) return;
  const was = box.value.slice(0, box.selectionStart) + box.value.slice(box.selectionEnd);
  if (!was.replace(/^\s*\[Verse 1\]\s*$/, '').trim()) {
    e.preventDefault();
    const had = pack();
    secs = toEd(Chords.toSections(t));
    unpack(had);
    renderSecs();
    $('#msg').textContent = '✓ Found ' + secs.length + ' section' + (secs.length === 1 ? '' : 's') + '. Check the headings.';
    return
  }
  const n = Chords.toChordPro(Chords.dropNotes(t)).replace(/^\{c:\s*(.*?)\}$/gm, '[$1]');
  if (n !== t) { e.preventDefault(); document.execCommand('insertText', false, n) }
};
$('#save').onclick = once(async() => {
  addArt();
  if (whole) readWhole();
  const body = fromEd(), langs = langsNow();
  const r = await api('/api/songs', { method: 'POST', body: JSON.stringify({ id: editing.id, title: F('title').value.trim() || 'Untitled', author: F('author').value, ccli: F('ccli').value, timesig: F('time').value, tags: F('tags').value, tempo: F('tempo').value, key: keyStr(), body, ...(Object.keys(langs.t).length || Object.keys((editing.langs || {}).t || {}).length ? { langs } : {}) }) });
  const sid = editing.id || r.id;
  const had = ((gset.styles || {}).songs || {})[sid], on = $('#se_on').checked;
  if (on || had) await api('/api/settings', { method: 'POST', body: JSON.stringify({ style: { scope: String(sid), value: { ...tsRead('se'), on } } }) });
  dlg.close();
  await load();
  await loadSettings();
  if (isK(pv, 'song', editing.id)) preview(pv.id, false, undefined, itemOf(pv))   // if it is live, the server has already put the new words on the screens
});
$('#del').onclick = async() => {
  if (await askYesNo('Delete this song?' + (isK(cur, 'song', editing.id) ? ' It is live now and will leave the screens.' : ''))) {
    await api('/api/songs/' + editing.id, { method: 'DELETE' });
    svcKeep(notSvc('song', editing.id));
    if (isK(pv, 'song', editing.id)) { pv = null; renderPv() }
    dlg.close();
    load();
    renderSvc()
  }
};
$('#imp').onchange = e => {
  const fs = [...e.target.files];
  e.target.value = '';
  importSongs(fs)
};
// ---- importing many song files at once: SongSelect PDFs, OpenLP / OpenLyrics .xml, chord charts and ChordPro, in any mix, from files or a whole folder
const IMPORT_EXT = /\.(pdf|txt|pro|cho|crd|chordpro|chopro|onsong|xml)$/i;
function ipb(msg) {
  let e = $('#ipb');
  if (!e) {
    e = document.createElement('div');
    e.id = 'ipb';
    document.body.append(e)
  }
  if (msg == null) e.remove(); else e.textContent = msg
}
async function importSongs(files) {
  files = [...files];
  const songsIn = files.filter(f => IMPORT_EXT.test(f.name)), other = files.length - songsIn.length;
  if (!songsIn.length) {
    if (files.length) alert('No song files found. LAMP can import SongSelect PDFs, OpenLP .xml files, .txt chord charts and ChordPro files.');
    return
  }
  const parsed = [], bad = [];
  for (let n = 0; n < songsIn.length; n++) {
    const f = songsIn[n];
    if (songsIn.length > 1) ipb('Reading song ' + (n + 1) + ' of ' + songsIn.length + '…');
    try {
      let s;
      if (/\.pdf$/i.test(f.name)) {
        const r = await fetch('/api/pdf', { method: 'POST', body: f }).then(r => r.json());
        if (r.error) throw new Error(r.error);
        s = Chords.fromSongSelect(r.text, f.name);
        s._pdf = 1
      }
        else if (/\.xml$/i.test(f.name)) s = Chords.fromOpenLyrics(await f.text(), f.name);
        else s = Chords.parseImport(await f.text(), f.name);
      parsed.push(s)
    } catch (err) { bad.push(f.name + ': ' + err.message) }
    if (n % 10 === 9) await new Promise(r => setTimeout(r));
  }   // let the window breathe while reading hundreds of files
  ipb(null);
  const batch = [];
  let merged = 0;
  for (const s of parsed) {
    const i = batch.findIndex(x => Chords.sameSong(x, s));
    if (i < 0) batch.push(s); else { batch[i] = Chords.mergeSongs(batch[i], s); merged++ }
  }
  const msg = (bad.length ? '\n\nCould not read ' + bad.length + ' file' + (bad.length > 1 ? 's' : '') + ':\n' + bad.slice(0, 8).join('\n') + (bad.length > 8 ? '\n…and ' + (bad.length - 8) + ' more' : '') : '');
  if (songsIn.length === 1 && batch.length === 1) {
    if (msg) alert('Read 1 song.' + msg);
    const o = batch[0];
    delete o._pdf;
    await edit(0, o);
    $('#msg').textContent = 'Not saved yet. Check it, then press Save (Cancel discards it).';
    return
  }
  let have = [];
  try { have = await api('/api/songs/index') } catch (e) {}
  const fresh = batch.filter(s => !have.some(h => Chords.sameSong(h, s))), dups = batch.length - fresh.length;
  if (!fresh.length) {
    alert((dups ? 'All ' + dups + ' song' + (dups > 1 ? 's are' : ' is') + ' already in your library, so nothing was imported.' : 'No songs could be read.') + msg);
    return
  }
  const lines = ['Import ' + fresh.length + ' song' + (fresh.length > 1 ? 's' : '') + ' into the library?'];
  if (merged) lines.push(merged + ' duplicate file' + (merged > 1 ? 's were' : ' was') + ' combined (for example a PDF and an OpenLP file of the same song).');
  if (dups) lines.push(dups + ' song' + (dups > 1 ? 's are' : ' is') + ' already in your library and will be skipped.');
  if (other) lines.push(other + ' other file' + (other > 1 ? 's were' : ' was') + ' ignored.');
  if (!await askYesNo(lines.join('\n') + msg)) return;
  fresh.forEach(s => delete s._pdf);
  for (let i = 0; i < fresh.length; i += 100) {
    ipb('Saving songs ' + Math.min(i + 100, fresh.length) + ' of ' + fresh.length + '…');
    await api('/api/songs', { method: 'POST', body: JSON.stringify(fresh.slice(i, i + 100)) })
  }
  ipb(null);
  toast('Imported ' + fresh.length + ' song' + (fresh.length > 1 ? 's' : ''));
  load()
}
// dropping files or whole folders onto the Songs list
async function dropped(ens, fallback) {
  const out = [];
  const walk = async en => {
    if (en.isFile) out.push(await new Promise((ok, no) => en.file(ok, no)));
    else if (en.isDirectory) {
      const rd = en.createReader();
      let all = [];
      for (; ; ) {
        const b = await new Promise((ok, no) => rd.readEntries(ok, no));
        if (!b.length) break;
        all = all.concat(b)
      }
      for (const c of all) await walk(c)
    }
  };
  if (ens.length) for (const en of ens) await walk(en); else out.push(...fallback);
  return out
}
// ---- right-click menu on songs
async function delSong(id) {
  const s = songs.find(x => x.id === id), back = Services.undo();
  if (!await askYesNo('Delete “' + (s ? s.title : 'this song') + '”? It stays in Recently deleted for 30 days.' + (isK(cur, 'song', id) ? ' It is live now and will leave the screens.' : ''))) return;
  await api('/api/songs/' + id, { method: 'DELETE' });
  svcKeep(notSvc('song', id));
  if (isK(pv, 'song', id)) { pv = null; renderPv() }
  renderSvc();
  load();
  back(1)
}
$('#list').oncontextmenu = e => selMenu('songs', e);
addEventListener('click', () => $('#cm').hidden = true);
addEventListener('keydown', e => { if (e.key === 'Escape') $('#cm').hidden = true });
// ---- transpose the whole song (chords and key)
const IDX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
$('#trk').innerHTML += ROOTS.map(k => `<option>${k}</option>`).join('');
function shiftSong(n) {
  const from = F('root').value;
  if (!n) return;
  const to = from ? ROOTS[(IDX[from] + n + 120) % 12] : '';
  const fl = to ? (to.includes('#') ? false : to.includes('b') ? true : Chords.useFlat(to + F('mode').value, 0)) : n < 0;
  secs.forEach(s => s.text = Chords.transposeText(s.text, n, fl));
  if (to) F('root').value = to;
  lastChord = '';
  tgt = null;
  renderSecs();
  pal();
  $('#msg').textContent = '✓ Transposed ' + (from ? from + ' → ' + to : 'by ' + n + ' semitone' + (Math.abs(n) > 1 ? 's' : '')) + '. Press Save to keep it, or Cancel to discard.'
}
$('#trd').onclick = () => shiftSong(-1);
$('#tru').onclick = () => shiftSong(1);
$('#trk').onchange = e => {
  const t = e.target.value;
  e.target.value = '';
  if (!t) return;
  const from = F('root').value;
  if (!from) return alert('Set the song\'s current key first (Key of …), then choose the key to transpose to.');
  const n = (IDX[t] - IDX[from] + 12) % 12;
  shiftSong(n > 6 ? n - 12 : n)
};
