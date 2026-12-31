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
  readKey();
  const box = $('#edpv'), top = box.scrollTop, sl = Chords.slides(fromEd());
  // another language first: drawn as the screens show it, without chords
  const as = one === 'orig' || !duo ? null : Chords.slides(Chords.plan({ body: fromEd(), langs: { ...langsNow(), on: lang } }, null, one + (two ? '+' + two : '')).body);
  box.innerHTML = sl.map((s, i) => card(as && as[i] || s, 0, '', !as, first(sl, i))).join('') || '<p class="m">Your slides appear here as you type.</p>';
  // between two lines: a place to start a new slide; above a slide you started yourself: a way to join it back
  const at = [];
  secs.forEach((s, i) => edLines(s).forEach((l, k) => at.push({ i, k, own: l.own })));
  let n = 0;
  $$('#edpv .card').forEach((c, j) => [...sl[j].lines].map((_, x, l) => { const t = c.querySelectorAll('.ln:not(.l2)'); return t.length === l.length ? t[x] : null }).forEach((ln, x) => {
    const a = at[n++];
    if (ln && a) ln.dataset.at = a.i + ',' + a.k;
    if (!ln || !a || !a.k || (!x && !a.own)) return;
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
// A note at the foot of the editor with Undo, after something typing cannot take back: a section deleted or moved, a new key. It goes when anything else is changed
const edWas = () => { stash(); const s = JSON.stringify([secs, F('root').value, F('mode').value, keyAuto, by]); return () => { if (whole) readWhole(); const [a, r, m, k, b] = JSON.parse(s); secs = a; by = b; keyAuto = k; F('root').value = r; F('mode').value = m; kept = pack(); if (duo) showLang(lang); act = -1; tgt = null; lastChord = ''; renderSecs(); pal(); $('#msg').textContent = '' } };
function edSay(text, back) {
  $('#msg').textContent = text;
  if (!back) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'edundo'; b.textContent = 'Undo'; b.onclick = back;
  $('#msg').append(' ', b)
}
dlg.addEventListener('input', () => { if ($('#edundo')) $('#msg').textContent = '' });
function cutAt(i, k, on) {
  const kindOf = s => s.type === 'Other' ? s.other.toLowerCase().replace(/\s*\d+$/, '') : s.type, n = edLines(secs[i]).length, done = [], back = edWas();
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
  edSay('✓ ' + (on ? 'New slide before line ' + (k + 1) + ' in ' : 'Joined again in ') + [...new Set(done)].join(', ') + '.', back)
}
$('#edpv').onclick = e => {
  const b = e.target.closest('.cut,.join');
  if (b) return cutAt(+b.dataset.i, +b.dataset.k, b.classList.contains('cut'));
  const l = e.target.closest('.ln[data-at]'); if (l) edGo(...l.dataset.at.split(',').map(Number))   // a line in the preview: to the same line in the words
};
// puts the cursor in line k (of the lines that are shown) of section i
function edGo(i, k) {
  if (!secs[i]) return;
  const line = (edLines(secs[i])[k] || { at: 0 }).at, before = whole ? Chords.toWhole(secs.slice(0, i + 1).map((s, j) => ({ label: Chords.joinLabel(s), text: j < i ? s.text : '\u0000' }))).split('\u0000')[0] : '', t = ta(i);
  if (!t) return;
  const at = before.length + secs[i].text.split('\n').slice(0, line).join('\n').length + (line ? 1 : 0);
  t.focus({ preventScroll: true }); t.setSelectionRange(at, at);
  const box = whole ? t : $('#secs'), high = parseFloat(getComputedStyle(t).lineHeight) || 20, rows = t.value.slice(0, at).split('\n').length - 1;
  if (whole) box.scrollTop = Math.max(0, rows * high - box.clientHeight / 3); else { const a = t.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += a.top + rows * high - b.top - box.clientHeight / 3 }
}
// the key: read from the chords, unless the song has one or somebody chose it (Chords panel)
let keyAuto = false;
function readKey() {
  if (keyAuto) {
    const t = fromEd(), g = Chords.guessKey(t), all = [...t.matchAll(/\[([A-G][#b]?)(m(?!aj))?[^\]]*\]/g)], a = all[0], z = all[all.length - 1], low = g && a[2] && z[2] && a[1] === z[1] && (IDX[a[1]] + 3) % 12 === IDX[g] ? a[1] : '';   // begins and ends on the minor chord: a minor key
    const k = low ? ALT[low] || low : g; if (k !== F('root').value || (low ? 'm' : '') !== F('mode').value) { F('root').value = k; F('mode').value = low ? 'm' : ''; pal() }
  }
  $('#ed_kn').textContent = keyStr()
}
function pal() {
  const b = base(), v = Chords.variations(lastChord), btn = (c, k) => `<button type="button"${k?' data-k="1"':''}>${c}</button>`;
  $('#pal').innerHTML = (b.length ? `<div class="m">Key chords · Alt+1 to Alt+7</div>` + b.map(c => btn(c, 1)).join('') : '<div class="m">Pick a key above to see chord suggestions</div>')
    + (v.length ? `<div class="m">${tgt?'Replace '+lastChord+' with':'Variations of '+lastChord}</div>` + v.map(c => btn(c)).join('') : '')
}
// what is not needed for every song is folded away: the languages, the chords to click, and the kinds of section to add
const PANELS = { l: ['#ed_lb', '#ed_lp'], c: ['#ed_cb', '#ed_cp'], add: ['#ed_add', '#addbtns'] };
const panel = (k, on) => { const [b, p] = PANELS[k]; $(p).hidden = !on; $(b).classList.toggle('open', on); $(b).setAttribute('aria-expanded', on) };
for (const k in PANELS) $(PANELS[k][0]).onclick = () => { const on = $(PANELS[k][1]).hidden; panel(k, on); if (k === 'c') localStorage.gedc = +on; if (k === 'add' && on) $('#addbtns').scrollIntoView({ block: 'nearest' }) };
// the whole song as one text: the same sections, written with [Verse 1] headings
let whole = false, edSig = '';
const readWhole = () => { secs = toEd(Chords.fromWhole($('#wtx').value)); unpack(kept); if (duo) readTwo() };
// A song keeps every language it was given. s.tr = a section's words in each of them, so that they go along when it is moved, renamed or copied;
// s.second = the one on the slides, in the language `lang`. kept = all of them while the song is one text: headings are half typed there
let lang = 'zh', kept = {}, translating = false, by = {};   // by: where the words of a language come from, { ms: 'pub', zh: 'ai' }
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
// what the screens show: `one` first and `two` under it ('' = nothing). 'orig' = the original, which is always the box with the chords; the other box holds the words of `lang`
let one = 'orig', two = '', duo = false;   // duo: the other box is open
const langsNow = () => {
  stash();
  const t = pack(), ok = l => l === 'orig' || !!t[l], a = ok(one) ? one : 'orig', b = two && two !== a && ok(two) ? two : '';
  return { ...Chords.setPair(a, b), last: lang, orig: F('orig').value, by: Object.fromEntries(Object.entries(by).filter(([l, v]) => v && t[l])), t }
};
const readTwo = () => { const got = Chords.giveSecond(secs.map(s => ({ label: Chords.joinLabel(s), text: s.text })), $('#wt2').value); secs.forEach((s, i) => { s.second = got[i].second }) };
function pair(a, b, words) {   // words: the language to write in the other box, when both are translations
  if (whole) readWhole();
  stash();
  one = a;
  two = b === a ? '' : b;
  const l = [one, two].filter(x => x && x !== 'orig');
  duo = l.length > 0;
  if (duo) showLang(l.includes(words) ? words : l.includes(lang) ? lang : l[0]); else secs.forEach(s => { s.second = '' });
  dlg.classList.toggle('duo', duo);
  renderSecs();
  if (duo && dlg.open && !secondText().trim()) (whole ? $('#wt2') : $('#secs .l2t') || $('#wt2')).focus()
}
$('#ed_one').onchange = e => { const v = e.target.value; localStorage.gtrl = v === 'orig' ? localStorage.gtrl || '' : v; pair(v, v === two ? one : two, v) };   // the same as the second: they change places
$('#ed_two').onchange = e => {
  stash();
  const t = pack();
  pair(one, !e.target.checked ? '' : one !== 'orig' ? 'orig' : t[lang] ? lang : Object.keys(t)[0] || freeLang());
  if (!e.target.checked && Object.keys(t).length) $('#msg').textContent = I18N.t('Not shown any more. The words stay with the song.')
};
$('#tr_w').onclick = e => {
  const b = e.target.closest('button'), l = b && b.dataset.l;
  if (!l || duo && l === lang) return;
  $('#msg').textContent = '';
  if (l === 'orig') return duo && pair('orig', '');
  if ([one, two].includes(l)) pair(one, two, l); else pair(one, l, l);
  localStorage.gtrl = l
};
$('#tr_w').onchange = e => { const l = e.target.value; if (e.target.id === 'tr_add' && l) { $('#msg').textContent = ''; localStorage.gtrl = l; pair(one === l ? 'orig' : one, l, l) } };
$('#tr_by').onclick = e => { const b = e.target.closest('button'); if (b) { by[lang] = by[lang] === b.dataset.b ? '' : b.dataset.b; markLangs() } };
// ...or a translation that can be sung to the same tune, as a draft to change
const TRL = [['zh', '简体中文'], ['zh-Hant', '繁體中文'], ['ms', 'Bahasa Melayu'], ['ta', 'தமிழ்'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'], ['km', 'ខ្មែរ'], ['en', 'English'], ['hi', 'हिन्दी'], ['ja', '日本語'], ['ko', '한국어'], ['fil', 'Filipino'], ['th', 'ไทย'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português']];
const markOf = (B, l) => B && B[l] === 'pub' ? I18N.t('Published') : B && B[l] === 'ai' ? I18N.t('AI') : '';
const tname = l => (TRL.find(x => x[0] === l) || [])[1] || I18N.t('Other language');
F('orig').innerHTML = TRL.map(([v, t]) => `<option value="${v}" data-raw>${t}</option>`).join('') + '<option value="other">Other language</option>';
F('orig').onchange = () => { if (duo && lang === F('orig').value && !secondText().trim()) { const n = freeLang(); pair(one === lang ? n : one, two === lang ? n : two, n) } else markLangs() };
// the choices in a list of languages: those the song has, then (add) the others. not: the one that is chosen in the other list
const langOpts = (orig, have, now, not, add, B) => {
  const o = l => `<option value="${l}" data-raw${l === now ? ' selected' : ''}>${E(l === 'orig' ? tname(orig) + ' (' + I18N.t('original') + ')' : tname(l) + (markOf(B, l) && ' · ' + markOf(B, l)))}</option>`, mine = ['orig', ...have].filter(l => l !== not);
  if (!add) return mine.map(o).join('');
  return `<optgroup label="${E(I18N.t('In this song'))}">${mine.map(o).join('')}</optgroup><optgroup label="${E(I18N.t('Add a language'))}">${[...TRL.map(x => x[0]), 'other'].filter(l => l !== orig && l !== not && !have.includes(l)).map(o).join('')}</optgroup>`
};
// the language a song was written in, by its letters; Latin letters count as English until you say otherwise
const firstLang = body => { const t = Chords.inLang(body, {}, 'orig').body.replace(/\[[^\]]*\]|\{[^}]*\}/g, ''); return Object.keys(LETTERS).find(l => LETTERS[l].test(t)) || 'en' };
const origOf = s => (s.langs || {}).orig || firstLang(s.body || '');
const freeLang = () => [localStorage.gtrl, 'zh', 'en'].find(l => l && l !== F('orig').value);
// the languages of a song besides its own; its second language from before v2.9.2 has no name yet
const allTongues = s => { const L = { ...(s.langs || {}), t: { ...(s.langs || {}).t } }; if (Chords.hasTongue(s.body)) { const a = Chords.parseSections(s.body).filter(x => x.second).map(x => [x.label, x.second]), w = a.map(x => x[1]).join('\n'); L.on = L.on || Object.keys(LETTERS).find(l => LETTERS[l].test(w)) || (origOf(s) === 'en' ? 'other' : 'en'); L.t[L.on] = a } return L };
const tonguesOf = s => s && typeof s.body === 'string' ? Object.keys(allTongues(s).t) : [];
const langName = (v, s) => Chords.langPair({}, v || 'orig', '').filter(Boolean).map(l => tname(l === 'orig' ? origOf(s) : l)).join(' + ');
// the same choice for a part of a service, or from the song list: a language, a box to tick, and the second language. own: also offer "As set in the song"
function pickLang(s, now, fn, own) {
  const L = allTongues(s), have = Object.keys(L.t), d = $('#lgd'), A = $('#lg_a'), B = $('#lg_b'), on = $('#lg_on'), P = Chords.langPair(L, now, s.body), ok = l => l === 'orig' || have.includes(l);
  let a = own && !now ? '' : ok(P[0]) ? P[0] : 'orig', b = a && ok(P[1]) ? P[1] : '';
  const val = () => !a ? '' : b ? a + '+' + b : a;
  const draw = () => {
    A.innerHTML = (own ? `<option value="">${E(I18N.t('As set in the song'))}</option>` : '') + langOpts(origOf(s), have, a, '', false, L.by);
    A.value = a;
    on.checked = !!b;
    $('#lg_two').hidden = !a;
    B.hidden = !b;
    B.innerHTML = langOpts(origOf(s), have, b, a, false, L.by);
    if (b) B.value = b;
    const x = Chords.slides(Chords.plan({ body: s.body, langs: L }, null, val()).body)[0];
    $('#lg_p').innerHTML = x ? `<div class="in tx"><div>${Chords.html(x, 0, false, false, '', true)}</div></div>` : ''
  };
  A.onchange = () => { const v = A.value; if (v && v === b) b = a || ''; else if (!v) b = ''; a = v; draw() };
  on.onchange = () => { b = on.checked ? (a === 'orig' ? have[0] : 'orig') : ''; draw() };
  B.onchange = () => { b = B.value; draw() };
  $('#lg_t').textContent = s.title;
  $('#lg_ok').onclick = () => { d.close(); fn(val()) };
  draw();
  d.showModal()
}
// the song's own setting, from the song list: what the screens show unless a service says otherwise
async function songLang(id) {
  const s = await api('/api/songs/' + id), L = allTongues(s), was = { body: s.body, langs: L };
  pickLang({ ...s, langs: L }, '', async v => {
    const [a, b] = Chords.langPair(L, v), set = Chords.setPair(a, b);
    await api('/api/songs', { method: 'POST', body: JSON.stringify({ ...s, body: Chords.inLang(was.body, L, set.on ? 'orig+' + set.on : 'orig').body, langs: { ...L, ...set, last: set.on || L.last } }) });
    await load();
    if (isK(pv, 'song', id)) preview(id, false, undefined, itemOf(pv));
    toast(I18N.t('Screens show: {}').replace('{}', () => langName(v, s)))
  })
}
const markLangs = () => {   // the lists above the words, with what this song has
  stash();
  const o = F('orig').value, have = Object.keys(pack()), l = [one, two].filter(x => x && x !== 'orig');
  $('#ed_one').innerHTML = langOpts(o, have, one, '', true, by);
  $('#tr_l').innerHTML = langOpts(o, have, two, one, true, by);
  $('#ed_ln').textContent = l.length || have.length ? [one, two].filter(Boolean).map(x => tname(x === 'orig' ? o : x)).join(' + ') : tname(o);
  $('#ed_two').checked = !!two;
  $('#tr_l').hidden = !two;
  // every language of the song, with where its words come from. Press one to write in it; the original closes the second box
  const all = [...new Set([...have, ...l])], tag = (x, t) => t ? `<i class="${by[x] || ''}">${E(t)}</i>` : '';
  $('#tr_w').innerHTML = [['orig', tname(o), I18N.t('original')], ...all.map(x => [x, tname(x), markOf(by, x)])].map(([x, n, t]) => `<button type="button" data-l="${x}" data-raw class="${(duo ? x === lang : x === 'orig') ? 'on' : ''}" aria-pressed="${duo ? x === lang : x === 'orig'}">${E(n)}${tag(x, t)}</button>`).join('')
    + `<select id="tr_add" data-names aria-label="${E(I18N.t('Add a language'))}"><option value="">${E('+ ' + I18N.t('Add a language'))}</option>${[...TRL.map(x => x[0]), 'other'].filter(x => x !== o && !all.includes(x)).map(x => `<option value="${x}">${E(tname(x))}</option>`).join('')}</select>`;
  $$('#tr_by button').forEach(b => { const on = by[lang] === b.dataset.b; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) });
  $('#tr_go').disabled = translating || lang === 'other';
  $('#tr_fi').disabled = lang === 'other'
};
// which language words can be in, by their letters
const LETTERS = { ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u, zh: /\p{Script=Han}/u, 'zh-Hant': /\p{Script=Han}/u, ta: /\p{Script=Tamil}/u, km: /\p{Script=Khmer}/u, th: /\p{Script=Thai}/u, hi: /\p{Script=Devanagari}/u, vi: /[ăđơưạảấầẩậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i };
const fits = (l, t) => l === 'other' || !t.trim() || (l in LETTERS && l !== 'vi' ? LETTERS[l] : /\p{Script=Latin}/u).test(t);
const guessLang = t => { if (fits(lang, t)) return lang; const l = Object.keys(LETTERS).find(l => LETTERS[l].test(t)), was = localStorage.gtrl; return l || (was && fits(was, t) ? was : /\p{Script=Latin}/u.test(t) ? (F('orig').value === 'en' ? 'ms' : 'en') : 'other') };
const secondText = () => secs.map(s => s.second || '').join('\n');
// words pasted under the wrong language are moved to their own, unless that one has words already
function settle(to) {
  if (whole) readWhole();
  const t = secondText(), l = to || guessLang(t);
  if (l === lang || l === F('orig').value || [one, two].includes(l) || secs.some(s => ((s.tr || {})[l] || '').trim())) return false;
  secs.forEach(s => { delete (s.tr || {})[lang] });
  if (by[lang]) { by[l] = by[lang]; delete by[lang] }
  if (whole) delete kept[lang];
  if (one === lang) one = l; else two = l;
  lang = l;
  markLangs();
  return true
}
$('#wt2').onchange = () => { settle(); markLangs(); kept = pack() };
$('#tr_l').onchange = e => {
  const l = e.target.value;
  if (whole) readWhole();
  if (l !== 'orig') { localStorage.gtrl = l; if (two === lang && !fits(lang, secondText()) && fits(l, secondText()) && settle(l)) return }   // the list was on the wrong language: only its name changes
  pair(one, l, l)
};
const sungLine = l => /^\{.*\}$/.test(l) ? '' : l.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
$('#tr_go').onclick = async() => {
  const b = $('#tr_go'), msg = t => { $('#msg').textContent = t };
  if (b.disabled) return;
  if (whole) readWhole();
  if (secs.some(s => s.second) && !await askYesNo(I18N.t(by[lang] === 'pub' ? 'These are the published words. Replace them with an AI draft?' : 'Replace the second language with a new translation?'))) return;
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
  by[to] = 'ai';
  renderSecs();
  msg('✓ ' + I18N.t('A draft by {}. Sing it through, and ask someone who speaks the language to check it.').replace('{}', () => r.by) + (r.off ? ' ' + I18N.t('Lines that may not fit the tune: {}').replace('{}', r.off) : ''))
};
// ...or the published words, from a page on the web or pasted. They are put beside the song like any pasted words
let fwN = 0;
$('#tr_fi').onclick = () => {
  $('#fw_t').textContent = F('title').value + ' · ' + tname(lang);
  for (const k of ['#fw_q', '#fw_w']) $(k).value = '';
  $('#fw_l').innerHTML = $('#fw_m').textContent = '';
  $('#fw_ok').disabled = true;
  fwN++;
  $('#fwd').showModal();
  $('#fw_q').focus()
};
const fwPost = (p, b) => api('/api/songs/words/' + p, { method: 'POST', body: JSON.stringify(b) }).catch(e => ({ error: e.message })), fwSay = t => { $('#fw_m').textContent = I18N.t(t) };
$('#fw_go').onclick = async () => {
  const n = ++fwN; $('#fw_l').innerHTML = ''; fwSay('Searching…');
  const r = await fwPost('find', { title: F('title').value, author: F('author').value, known: $('#fw_q').value, lang });
  if (n !== fwN) return;
  fwSay(r.error || '');
  $('#fw_l').innerHTML = (r.pages || []).map(x => `<button type="button" data-u="${E(x.url)}" data-raw><b>${E(x.title)}</b><small>${E(x.site)}</small></button>`).join('')
};
$('#fw_q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#fw_go').click() } };
$('#fw_l').onclick = async e => {
  const b = e.target.closest('button'), n = ++fwN; if (!b) return;
  $$('#fw_l button').forEach(x => x.classList.toggle('on', x === b)); fwSay('Reading the page…');
  const r = await fwPost('read', { url: b.dataset.u, lang, original: secs.map(s => s.text.split('\n').map(sungLine).join('\n')).join('\n') });
  if (n !== fwN) return;
  fwSay(r.error || 'Check that these are the right words, and take out what does not belong.');
  if (r.text) { $('#fw_w').value = r.text; $('#fw_ok').disabled = false }
};
$('#fw_w').oninput = () => { $('#fw_ok').disabled = !$('#fw_w').value.trim() };
$('#fw_br').onclick = () => api('/api/shell', { method: 'POST', body: JSON.stringify({ cmd: 'openUrl', arg: 'https://www.google.com/search?q=' + encodeURIComponent([$('#fw_q').value.trim() || F('title').value, tname(lang), 'lyrics'].join(' ')) }) });
$('#fw_ok').onclick = async () => {
  if (whole) readWhole();
  if (secs.some(s => s.second) && !await askYesNo('Replace the second language with these words?')) return;
  const got = Chords.giveSecond(secs.map(s => ({ label: Chords.joinLabel(s), text: s.text })), $('#fw_w').value);
  secs.forEach((s, i) => { s.second = got[i].second });
  by[lang] = 'pub';
  $('#fwd').close();
  renderSecs();
  $('#tr_fi').focus();
  $('#msg').textContent = I18N.t('Published words added. Check that each line is beside the right one.')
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
  $('#secs').innerHTML = secs.map((s, i) => `<div class="sec" data-i="${i}" style="--c:${Chords.color(Chords.joinLabel(s))}"><div class="sh"><select class="ty" aria-label="Section type">${Chords.TYPES.concat('Other').map(t=>`<option${t===s.type?' selected':''}>${t}</option>`).join('')}</select>${s.type==='Other'?`<input class="ot" value="${E(s.other)}" placeholder="Section name">`:`<input class="nu" type="number" min="1" max="20" value="${s.num}" placeholder="No.">`}<span class="grow"></span><span class="mv"><button data-a="up" title="Move up">↑</button><button data-a="dn" title="Move down">↓</button><button data-a="dup" title="Duplicate">⧉</button><button data-a="rm" title="Delete section">${TRASH}</button></span><button data-a="more" class="mo" title="More" aria-expanded="false">⋯</button></div><div class="tw"><textarea class="l1" rows="${Math.max(3,s.text.split('\n').length+1)}" placeholder="${CHORDONLY.includes(s.type)?'Chords only: type [G] [C] [D], or press Chords above':'Words and chords for this section'}">${E(s.text)}</textarea>${duo?`<textarea class="l2t" placeholder="Second language, line by line">${E(s.second)}</textarea>`:''}</div></div>`).join('') || '<p class="m">No sections yet. Use the buttons below to add a Verse, Chorus and so on.</p>';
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
// Unfinished changes are kept every few seconds, for when LAMP or the computer stops: one song, on this computer
const edKept = () => { try { return JSON.parse(localStorage.geddraft || 'null') } catch { return null } }, edDrop = () => { edLast = ''; localStorage.removeItem('geddraft') };
let edLast = '';
setInterval(() => {
  if (!dlg.open || edBusy) return;
  const now = edNow(); if (now === edLast) return; edLast = now;
  if (now === edSig) edDrop(); else try { localStorage.geddraft = JSON.stringify({ at: Date.now(), song: edSong() }) } catch (e) { console.warn('safety copy', e) }
}, 3000);
dlg.addEventListener('close', edDrop);
// at: { name, line } = the section to open at, and a line in it
async function edit(id, draft, at) {
  editing = id ? await api('/api/songs/' + id) : draft || {};   // draft = an import not saved yet
  const left = edKept(), mine = left && (left.song.id || 0) === (id || 0) && !draft && (id ? editing.id : true);
  let again = false;
  if (mine) {
    again = await askLeft(left.song.title, left.at);
    if (again) editing = { ...editing, ...left.song }; else edDrop()
  }
  for (const k of['title', 'author', 'ccli', 'tags', 'tempo']) F(k).value = editing[k] || '';
  arts = [];
  addArt(editing.author || '');
  F('time').value = editing.timesig || '';
  const km = /^([A-G][#b]?)(m)?$/.exec(editing.key || '');
  F('root').value = km ? (ALT[km[1]] || km[1]) : '';
  F('mode').value = km && km[2] ? 'm' : '';
  keyAuto = !km;
  secs = toEd(Chords.parseSections(editing.body || ''));
  if (!secs.length) secs = [{ type: 'Verse', num: '1', other: '', text: '', second: '' }];
  {
    const L = editing.langs || {}, has = secs.some(s => s.second), t = secondText(), words = secs.map(s => s.second);
    const [a, b] = Chords.langPair(L, '', editing.body);
    duo = false;
    by = { ...L.by };
    unpack(L.t);
    F('orig').value = origOf(editing);
    lang = L.on || L.last || freeLang();
    if (has) lang = guessLang(t);
    secs.forEach((s, i) => { s.second = words[i] });   // what is on the slides counts, also when it was changed elsewhere
    duo = has;
    one = !has || a === 'orig' ? 'orig' : lang;
    two = !has ? '' : one === 'orig' ? lang : b;
    dlg.classList.toggle('duo', has)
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
  panel('l', duo);
  panel('c', localStorage.gedc === '1');
  panel('add', false);
  whole = false;
  setWhole(localStorage.gwhole === '1');
  dlg.showModal(); grow();
  edSig = draft || again ? '' : edNow();
  if (at) {
    const words = l => Chords.parseLine(l).map(x => x.t).join('').replace(/\s+/g, ' ').trim(), want = at.line ? words(at.line) : '', same = secs.map((s, i) => ({ s, i })).filter(x => Chords.joinLabel(x.s) === at.name), hit = l => want && words(l) === want, x = same.find(x => x.s.text.split('\n').some(hit)) || same[0];
    if (x) { const t = x.s.text.split('\n'); edGo(x.i, Math.max(0, edLines(x.s).findIndex(l => hit(t[l.at])))) }
  }
}
// closing with unsaved changes asks first
const edNow = () => JSON.stringify([...['title', 'author', 'ccli', 'tags', 'tempo', 'time'].map(k => F(k).value), keyStr(), fromEd(), { ...langsNow(), last: 0, on: 0 }, $('#se_on').checked ? tsRead('se') : 0]);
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
F('root').onchange = F('mode').onchange = () => { keyAuto = !F('root').value; readKey(); pal() };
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
  panel('add', false);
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
  const i = +s.dataset.i, L = I18N.t(Chords.joinLabel(secs[i])), back = edWas();
  if (a === 'more') { e.target.setAttribute('aria-expanded', s.querySelector('.sh').classList.toggle('open')); return }
  if (a === 'rm') secs.splice(i, 1);
  else if (a === 'dup') secs.splice(i + 1, 0, { ...secs[i] });
  else if (a === 'up' && i > 0) [secs[i - 1], secs[i]] = [secs[i], secs[i - 1]];
  else if (a === 'dn' && i < secs.length - 1) [secs[i + 1], secs[i]] = [secs[i], secs[i + 1]];
  tgt = null;
  renderSecs();
  if (a === 'rm') edSay(I18N.t('Deleted {}').replace('{}', () => L), back)
};
dragList($('#secs'), '.sec', (a, b) => { const back = edWas(), L = Chords.joinLabel(secs[a]); secs.splice(b, 0, secs.splice(a, 1)[0]); act = -1; tgt = null; renderSecs(); edSay(I18N.t('Moved {}').replace('{}', () => L), back) }, i => Chords.joinLabel(secs[i]));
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
// the song as it is in the editor now
function edSong() {
  const langs = langsNow(), body = Chords.inLang(fromEd(), { ...langs, on: duo ? lang : '' }, langs.on ? 'orig+' + langs.on : 'orig').body;
  return { id: editing.id, title: F('title').value.trim() || 'Untitled', author: [...arts, F('artin').value.trim()].filter(Boolean).join(', '), ccli: F('ccli').value, timesig: F('time').value, tags: F('tags').value, tempo: F('tempo').value, key: keyStr(), body, ...(Object.keys(langs.t).length || langs.orig !== firstLang(body) || (editing.langs || {}).orig || Object.keys((editing.langs || {}).t || {}).length ? { langs } : {}) }
}
let edBusy = false;
// stay: ⌘S, the editor stays open
async function edSave(stay) {
  if (edBusy) return;
  edBusy = true;
  try {
    addArt();
    if (whole) readWhole();
    readKey();
    const sent = edNow(), song = edSong(), r = await api('/api/songs', { method: 'POST', body: JSON.stringify(song) });
    const sid = song.id || r.id;
    if (!sid) throw new Error(r.error || 'The song was not saved. Try again.');
    const had = ((gset.styles || {}).songs || {})[sid], on = $('#se_on').checked;
    if (on || had) await api('/api/settings', { method: 'POST', body: JSON.stringify({ style: { scope: String(sid), value: { ...tsRead('se'), on } } }) });
    editing = { ...editing, ...song, id: sid };
    if (stay) { edSig = sent; $('#del').hidden = false; $('#msg').textContent = '✓ ' + I18N.t('Saved') } else dlg.close();
    await load();
    await loadSettings();
    if (isK(pv, 'song', sid)) preview(sid, false, undefined, itemOf(pv))   // if it is live, the server has already put the new words on the screens
  } catch (e) { $('#msg').textContent = e.message } finally { edBusy = false }
}
$('#save').onclick = () => edSave();
dlg.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); if (!e.repeat) edSave(true) } });
// LAMP stopped during an edit: say so once at the next start. The question itself comes when it is opened
setTimeout(async () => {
  const s = edKept(), old = x => x && x.at && Date.now() - x.at > 15000, say = (t, f) => toast(I18N.t('Unfinished changes: {}').replace('{}', () => t || 'Untitled'), 1, f, I18N.t('Open'));
  if (document.querySelector('dialog[open]')) return;
  if (old(s)) { if (!s.song.id || (await api('/api/songs/' + s.song.id)).id) return say(s.song.title, () => edit(s.song.id || 0)); edDrop() }
  const p = (await api('/api/pres')).find(p => p.draft), d = await api('/api/deck/draft?id=' + (p ? p.id : 0));
  if (old(d)) say(d.title, () => editPres(p ? p.id : 0))
}, 2500);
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
        else { const t = await f.text(); s = /CCLI\s*Song\s*#?\s*\d/i.test(t) ? Chords.fromSongSelect(t, f.name) : Chords.parseImport(t, f.name) }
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
  const from = F('root').value, back = edWas();
  if (!n) return;
  const to = from ? ROOTS[(IDX[from] + n + 120) % 12] : '';
  const fl = to ? (to.includes('#') ? false : to.includes('b') ? true : Chords.useFlat(to + F('mode').value, 0)) : n < 0;
  secs.forEach(s => s.text = Chords.transposeText(s.text, n, fl));
  if (to) F('root').value = to;
  $('#ed_kn').textContent = keyStr();
  lastChord = '';
  tgt = null;
  renderSecs();
  pal();
  edSay('✓ Transposed ' + (from ? from + ' → ' + to : 'by ' + n + ' semitone' + (Math.abs(n) > 1 ? 's' : '')) + '. Press Save to keep it, or Cancel to discard.', back)
}
$('#trd').onclick = () => shiftSong(-1);
$('#tru').onclick = () => shiftSong(1);
$('#trk').onchange = e => {
  const t = e.target.value;
  e.target.value = '';
  if (!t) return;
  const from = F('root').value;
  if (!from) return alert('This song has no chords to change yet.');
  const n = (IDX[t] - IDX[from] + 12) % 12;
  shiftSong(n > 6 ? n - 12 : n)
};
