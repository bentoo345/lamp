// The Bible tab.

// ---- Bible: search a reference or words, pick verses, send them as a presentation
const bb = { ver: localStorage.gbver || '', vers: [], books: [], counts: {}, open: 0, res: null, sel: new Set(), anchor: null, pick: null, seq: 0 };
const bk = (c, v) => c + ':' + v,
  bHint = '<div class="m" style="margin-top:10px;line-height:1.6">Type a verse (<b>John 3:16</b>, <b>Ps 23</b>, <b>1 Cor 13:4-7</b>, <b>Rom 8:28,31</b>), a book (<b>Romans</b>) or any words (<b>love one another</b>). Short forms such as Jn, Mt, 1Co and Rev work.</div>';
async function bStatus() {
  const st = await api('/api/bible/status?ver=' + encodeURIComponent(bb.ver));
  bb.vers = st.versions.map(v => v.ver);
  bb.books = st.books;
  bb.counts = st.counts || {};
  if (!bb.vers.includes(bb.ver)) { bb.ver = bb.vers[0] || ''; if (bb.ver) return bStatus() }
}
async function bOpen(force) {
  await bStatus();
  $('#bsetup').hidden = bb.vers.length > 0 && !force;
  $('#bmain').hidden = !bb.vers.length || !!force;
  $('#b_cancel').hidden = !bb.vers.length;
  $('#bver').innerHTML = bb.vers.map(v => `<option${v===bb.ver?' selected':''}>${E(v)}</option>`).join('');
  bTwo();
  $('#b_rm').innerHTML = bb.ver ? `<a href="#" id="b_del">Remove ${E(bb.ver)} from LAMP</a>` : '';
  $('#bper').value = localStorage.gbper || 'auto';
  $('#bnum').checked = localStorage.gbnum !== '0';
  if (!$('#bmain').hidden) { $('#bq').focus(); bSearch() }
}
// a second version under the first: offered once two Bibles have been added
const bVer2 = () => { const v = localStorage.gbver2 || ''; return v !== bb.ver && bb.vers.includes(v) ? v : '' };
function bTwo() {
  $('#b2row').hidden = bb.vers.length < 2;
  $('#bver2').innerHTML = `<option value="">${E(I18N.t('None'))}</option>` + bb.vers.filter(v => v !== bb.ver).map(v => `<option value="${E(v)}"${v === bVer2() ? ' selected' : ''}>${E(v)}</option>`).join('')
}
$('#bver2').onchange = e => { localStorage.gbver2 = e.target.value; if (bb.sel.size) bMake(r => previewPres(r.id)) };
let bT;
$('#bq').oninput = () => { clearTimeout(bT); bT = setTimeout(bSearch, 180) };
$('#bver').onchange = async e => {
  bb.ver = e.target.value;
  localStorage.gbver = bb.ver;
  await bStatus();
  bTwo();
  bSearch()
};
// the first page: every book, grouped by testament; a book opens to its chapters
function bBooks() {
  const grp = (t, l) => {
    const a = bb.books.filter(b => (b.testament || (b.id <= 39 ? 1 : 2)) === t);
    return a.length ? `<div class="vc">${l}</div>` + a.map(b => {
      const n = bb.counts[b.id] || 0, o = bb.open === b.id && n;
      return `<div class="bk${o?' open':''}" data-bk="${b.id}"><div class="bkh"><span class="car">${o?'▾':'▸'}</span><b>${E(b.name)}</b><span class="m">${n?'':'not in '+E(bb.ver)}</span></div>${o?`<div class="bch">${Array.from({length:n},(_,i)=>`<button data-q="${E(b.name)} ${i+1}">${i+1}</button>`).join('')}</div>`:''}</div>`
    }).join('') : ''
  };
  return `<div class="m" style="margin:8px 0 0">Choose a book, then a chapter. Or search above.</div>` + grp(1, 'Old Testament') + grp(2, 'New Testament')
}
async function bSearch() {
  const q = $('#bq').value.trim(), n = ++bb.seq;
  if (!q) {
    bb.res = null;
    bb.sel = new Set();
    bRender();
    return
  }
  const r = await api('/api/bible/search?ver=' + encodeURIComponent(bb.ver) + '&q=' + encodeURIComponent(q));
  if (n !== bb.seq) return;
  bb.res = r;
  bb.sel = new Set();
  bb.anchor = null;
  let wasPick = false;
  if (r.kind === 'passage') {
    if (!r.whole) r.verses.forEach(v => bb.sel.add(bk(v.chapter, v.verse)));
    if (bb.pick) {
      wasPick = true;
      const p = bb.pick;
      bb.pick = null;
      bb.sel = new Set([bk(p.c, p.v)]);
      bb.anchor = bk(p.c, p.v)
    }
  }
  bRender();
  if (bb.res.kind === 'passage' && bb.sel.size === 1) {
    const el = $('#bres .vr.sel');
    if (el) el.scrollIntoView({ block: 'center' });
    if (wasPick) bMake(r => previewPres(r.id))
  }
}
function bRender() {
  const r = bb.res, el = $('#bres');
  let h = '';
  if (!r) h = bBooks();
  else if (r.kind === 'none') h = `<div class="m" style="margin-top:10px">${E(r.msg||'Nothing found.')}</div>` + bHint;
  else if (r.kind === 'book') h = `<div class="bh"><b>${E(r.book)}</b></div><div class="bch">${Array.from({length:r.chapters},(_,i)=>`<button data-q="${E(r.book)} ${i+1}">${i+1}</button>`).join('')}</div>`;
  else if (r.kind === 'passage') {
    const c = r.chapter, ce = r.chapterEnd;
    let prev = 0;
    h = `<div class="bh"><button data-q="${E(r.book)} ${c-1}" ${c<=1?'disabled':''} title="Previous chapter">‹</button><b>${E(r.ref)} <span class="m" style="font-weight:400">${E(r.ver)}</span></b><button data-q="${E(r.book)} ${ce+1}" ${ce>=r.chapters?'disabled':''} title="Next chapter">›</button></div>`;
    h += r.verses.map(v => {
      const d = c !== ce && v.chapter !== prev ? `<div class="vc">Chapter ${v.chapter}</div>` : '';
      prev = v.chapter;
      return d + `<div class="vr${bb.sel.has(bk(v.chapter,v.verse))?' sel':''}" data-c="${v.chapter}" data-v="${v.verse}"><sup>${v.verse}</sup>${E(v.text)}</div>`
    }).join('');
    if (r.whole) h += '<div class="m" style="margin:8px">Click a verse to preview it, double-click to send it live. Shift-click selects a range.</div>'
  }
    else {
    const ws = ($('#bq').value.match(/[\p{L}\p{N}']+/gu) || []).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      re = ws.length ? new RegExp('(' + ws.join('|') + ')', 'gi') : null;
    if (r.books && r.books.length) h += `<div class="m" style="margin-top:10px">Did you mean: ${r.books.map(b=>`<button data-q="${E(b.q)}" style="margin:2px">${E(b.name)}</button>`).join('')}</div>`;
    h += r.results.length ? `<div class="m" style="margin:10px 0 4px">${r.results.length>=100?'First 100 verses':r.results.length+' verse'+(r.results.length===1?'':'s')}</div>` + r.results.map(x => `<div class="vh" data-b="${E(x.book)}" data-c="${x.chapter}" data-v="${x.verse}"><b>${E(x.book)} ${x.chapter}:${x.verse}</b>${E(x.text).replace(re||/$^/,'<mark>$1</mark>')}</div>`).join('') : (r.books && r.books.length ? '' : '<div class="m" style="margin-top:10px">No verses found.</div>')
  }
  if (r) h = `<button class="bkall" data-q="">☰ All books</button>` + h;
  el.innerHTML = h;
  bBar()
}
function bSelList() { return [...bb.sel].map(k => k.split(':').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]) }
function bBar() {
  const n = bb.sel.size, on = bb.res && bb.res.kind === 'passage';
  $('#bact').hidden = !on;
  if (!on) return;
  $('#bcount').textContent = n ? n + ' verse' + (n === 1 ? '' : 's') + ' selected' : 'No verses selected';
  ['#b_pv', '#b_live', '#b_add'].forEach(s => $(s).disabled = !n)
}
$('#bres').onclick = e => {
  const bh = e.target.closest('.bkh');
  if (bh) {
    const id = +bh.parentNode.dataset.bk;
    bb.open = bb.open === id ? 0 : id;
    bRender();
    const o = $('#bres .bk.open');
    if (o) o.scrollIntoView({ block: 'nearest' });
    return
  }
  const q = e.target.closest('[data-q]');
  if (q && !q.disabled) {
    $('#bq').value = q.dataset.q;
    bSearch();
    return
  }
  const h = e.target.closest('.vh');
  if (h) {
    bb.pick = { c: +h.dataset.c, v: +h.dataset.v };
    $('#bq').value = h.dataset.b + ' ' + h.dataset.c;
    bSearch();
    return
  }
  const v = e.target.closest('.vr');
  if (!v) return;
  const k = bk(v.dataset.c, v.dataset.v), vs = bb.res.verses.map(x => bk(x.chapter, x.verse));
  if (e.shiftKey && bb.anchor) {
    const a = vs.indexOf(bb.anchor), b = vs.indexOf(k);
    bb.sel = new Set(vs.slice(Math.min(a, b), Math.max(a, b) + 1))
  }
    else if (e.metaKey || e.ctrlKey) { bb.sel.has(k) ? bb.sel.delete(k) : bb.sel.add(k); bb.anchor = k }
    else { bb.sel = new Set([k]); bb.anchor = k }
  $$('#bres .vr').forEach(x => x.classList.toggle('sel', bb.sel.has(bk(x.dataset.c, x.dataset.v))));
  bBar();
  bMake(r => previewPres(r.id))
};
$('#bres').ondblclick = e => {
  const v = e.target.closest('.vr');
  if (!v) return;
  const k = bk(v.dataset.c, v.dataset.v);
  if (!bb.sel.has(k)) {
    bb.sel = new Set([k]);
    bb.anchor = k;
    $$('#bres .vr').forEach(x => x.classList.toggle('sel', bb.sel.has(bk(x.dataset.c, x.dataset.v))));
    bBar()
  }
  bMake(r => livePres(r.id))
};
async function bMake(then) {
  if (!bb.sel.size || !bb.res) return;
  const r = await api('/api/bible/passage', { method: 'POST', body: JSON.stringify({ ver: bb.res.ver, ver2: bVer2(), bookId: bb.res.bookId, verses: bSelList(), per: $('#bper').value, nums: $('#bnum').checked }) });
  if (!r.id) { toast(r.error || 'Could not make the slides'); return }
  cache.delete('pres:' + r.id);
  then(r)
}
$('#b_pv').onclick = () => bMake(r => previewPres(r.id));
$('#b_live').onclick = () => bMake(r => livePres(r.id));
$('#b_add').onclick = () => bMake(r => Services.add([{ t: 'pres', id: r.id, title: r.title, sub: 'Bible' }]));
$('#bper').onchange = e => localStorage.gbper = e.target.value;
$('#bnum').onchange = e => localStorage.gbnum = e.target.checked ? '1' : '0';
$('#b_more').onclick = () => { $('#b_msg').textContent = ''; bOpen(true) };
$('#b_cancel').onclick = () => bOpen();
$('#b_rm').onclick = async e => {
  if (e.target.id !== 'b_del') return;
  e.preventDefault();
  if (!await askYesNo('Remove ' + bb.ver + ' from LAMP? You can import it again later.')) return;
  await api('/api/bible/delete', { method: 'POST', body: JSON.stringify({ ver: bb.ver }) });
  bb.ver = '';
  bOpen()
};
$('#b_one').onchange = e => {
  const f = e.target.files[0];
  if (f) $('#b_ver').value = f.name.replace(/\.csv$/i, '').toUpperCase().slice(0, 12)
};
$('#b_go').onclick = async() => {
  const b = $('#b_books').files[0], v = $('#b_verses').files[0], m = $('#b_msg');
  const one = $('#b_one').files[0];
  if (!one && !(b && v)) { m.textContent = 'Choose one combined CSV, or both files.'; return }
  m.textContent = 'Importing… this takes a few seconds.';
  $('#b_go').disabled = true;
  try {
    const r = await api('/api/bible/import', { method: 'POST', body: JSON.stringify({ ver: $('#b_ver').value, ...(one ? { single: await one.text() } : { books: await b.text(), verses: await v.text() }) }) });
    if (r.error) m.textContent = r.error;
    else {
      bb.ver = r.ver;
      localStorage.gbver = r.ver;
      m.textContent = '';
      toast('Imported ' + r.ver + ': ' + r.verses.toLocaleString() + ' verses');
      await bOpen()
    }
  }
    catch (e) { m.textContent = 'Import failed: ' + e.message }
  $('#b_go').disabled = false
};

