// Presentations, imported PowerPoint and PDF files, and Canva.

// ---- presentations (a presentation is its own set of slides; its pictures belong to it and never appear in Media)
async function loadPres() { pres = await api('/api/pres'); renderPres() }
function renderPres() {
  const F = window.Folders, pins = F ? F.pins() : new Set(), l = GR.pres.list(), n = l.filter(p => pins.has(p.id)).length, open = F && F.at('pres'), PIN = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M8 3h8l-1.200 6.500L18 13v2h-5v6l-1 1-1-1v-6H6v-2l3.200-3.500z" fill="currentColor"/></svg>';
  // pinned ones first, then the folders as rows of their own, then the rest (v3.6.3)
  const mid = open ? `<button class="fdr" data-f="">‹ <span>All presentations</span></button>` : F && !(window.View && View.now === 'simple') ? F.of('pres').map(f => `<button class="fdr" data-f="${E(f.id)}">${F.ICON}<span data-raw>${E(f.name)}</span><small data-raw>${f.ids.length}</small></button>`).join('') : '';
  setHtml($('#plist'), (open ? mid : '') + (n ? '<h5 class="pnh">Pinned</h5>' : '') + l.map((p, i) => (i === n && !open ? (n && !mid ? '<h5 class="pnh">Others</h5>' : '') + mid : i === n && n ? '<h5 class="pnh">Others</h5>' : '') + `<div class="row rt${pins.has(p.id) ? ' pnd' : ''}" data-id="${p.id}">${presThumb(p.id)}<div><b>${E(p.title)}</b><small>${p.n} slide${p.n===1?'':'s'}${p.draft?' · '+E(I18N.t('Unfinished changes')):''}</small></div><span>${AWAY || !F ? '' : `<button data-a="pin" class="pnb" aria-pressed="${pins.has(p.id)}" title="${pins.has(p.id) ? 'Unpin' : 'Pin to the top'}">${PIN}</button> `}<button data-a="add" title="Add to service">+</button> <button data-a="edit" title="Edit">✎</button> <button data-a="del" title="Delete">${TRASH}</button></span></div>`).join('') + (!open && l.length === n ? mid : '') || (window.Folders && Folders.at('pres') ? '<p class="m">This folder is empty.</p>' : '') || '<p class="m">No presentations yet. Create one, or import a PowerPoint, a PDF, a folder of PNGs or a single picture.</p>');
  $$('#plist .row').forEach(r => r.classList.toggle('on', isK(pv, 'pres', +r.dataset.id) || isK(cur, 'pres', +r.dataset.id)));   // only the mark moves: see markSongs
  paintSel('pres')
}
$('#plist').onclick = e => {
  const f = e.target.closest('.fdr'); if (f) return Folders.show('pres', f.dataset.f);
  const r = e.target.closest('.row');
  if (!r) return;
  const id = +r.dataset.id, a = e.target.dataset.a;
  if (e.target.closest('[data-a=pin]')) Folders.pin([id], !Folders.pins().has(id));
  else if (a === 'add') addSvc('pres', [id]);
  else if (a === 'edit') editPres(id);
  else if (a === 'del') bulkDelete('pres', S.pres.set.has(id) && S.pres.set.size > 1 ? [...S.pres.set] : [id]);
  else if (selClick('pres', id, e)) {} else if (dbl('r' + id)) livePres(id); else previewPres(id)
};
const pd = $('#pd'), pst = t => $('#pst').textContent = t || '', stem = n => n.replace(/\.[^.]+$/, '');
let pdraft = new Set(), psaved = false, pickIdx = -1;
const trOpts = (sel, none) => `<option value="">${none}</option>` + Chords.TRANS.map(([v, t]) => `<option value="${v}"${sel===v?' selected':''}>${t}</option>`).join('');
function openEditor() {
  $('#p_tr').innerHTML = trOpts(pe.tr, 'Standard (Fade box)');
  $('#p_title').value = pe.title || '';
  $('#p_bg').innerHTML = bgOpts(pe.bg, pe.bible ? 'song' : 'pres');
  $('#pdel').hidden = !pe.id;
  psaved = false;
  renderPe();
  pd.showModal();
  findClicks(pe.slides).then(() => { if (pd.open) renderPe() })
}
async function editPres(id, at) {   // at: the slide to open at
  pdraft = new Set();
  pe = id ? await api('/api/pres/' + id) : { title: '', bg: null, slides: [{ text: '', img: null, bg: null }] };
  if (!pe.slides) return;
  if (pe.bible) return openEditor();
  psaved = true;
  openDeck(at)
}
pd.addEventListener('close', async() => {
  if (psaved) {
    psaved = false;
    pdraft.clear();
    return
  }   // cancelled: throw away pictures uploaded for this draft
  if (pdraft.size) {
    const ids = [...pdraft];
    pdraft.clear();
    await api('/api/assets/discard', { method: 'POST', body: JSON.stringify({ ids }) });
    await loadMedia()
  }
});
async function renderPdf(buf, title, label) {
  const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: new Uint8Array(buf) }), doc = await task.promise, ids = [];
  for (let n = 1; n <= doc.numPages; n++) {
    pst(label + ': page ' + n + ' of ' + doc.numPages + '…');
    const pg = await doc.getPage(n),
      w = pg.getViewport({ scale: 1 }).width,
      vp = pg.getViewport({ scale: 1920 / w }),
      cv = document.createElement('canvas');
    cv.width = Math.round(vp.width);
    cv.height = Math.round(vp.height);
    // the words of the page are in the file itself: kept beside the picture, so that AI control can follow a talk (listen-ui.js)
    const say = await pg.getTextContent().then(t => { let s = '', y = null; for (const i of t.items) { if (!i.str) { if (i.hasEOL) s += '\n'; continue } if (y !== null && Math.abs(i.transform[5] - y) > 3 && !/\s$/.test(s)) s += '\n'; y = i.transform[5]; s += i.str + (i.hasEOL ? '\n' : '') } return s.replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim().slice(0, 1500) }).catch(() => '');
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: cx, viewport: vp }).promise;
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9));
    ids.push({ img: await putAsset(blob, title + ' – ' + String(n).padStart(3, '0') + '.jpg', 'pres'), words: say });
    pg.cleanup()
  }
  await task.destroy();
  return { title, bg: null, slides: ids.map(x => ({ text: '', img: x.img, bg: null, ...(x.words ? { words: x.words } : {}) })) }
}
let importNotes = [];
async function importPptx(f) {
  pst('Importing ' + f.name + '…');
  const j = await fetch('/api/pptx?name=' + encodeURIComponent(f.name), { method: 'POST', body: f }).then(r => r.json());
  if (j.error) throw new Error(j.error);
  if (j.fontsAdded) $('#fcss').href = '/fonts.css?' + Date.now();
  j.slides.forEach(s => [s.bgi, ...(s.els || []).map(e => e.img || e.fimg)].forEach(x => x && pdraft.add(x)));
  const none = await dkFrames(j.slides, j.deck, pst);
  if (none) j.skipped = { ...j.skipped, 'tables, charts or SmartArt': none };
  const sk = Object.entries(j.skipped || {}).map(([k, v]) => v + ' × ' + k);
  if (sk.length) importNotes.push(f.name + ': not imported: ' + sk.join(', '));
  if ((j.missingFonts || []).length) importNotes.push(f.name + ': fonts not on this Mac: ' + j.missingFonts.join(', ') + ' (install them with Font Book, then open the editor again)');
  const an = j.slides.filter(s => Chords.steps(s)).length;
  importNotes.push(f.name + (an ? ': click animations on ' + an + ' slide(s)' : ': no click animations found in this file. To reveal points one by one, right-click the presentation, choose “Slide order and backgrounds…” and tick “Points on click”'));
  pdraft.add(j.deck);
  return { title: j.title, bg: null, slides: j.slides, deck: j.deck }
}
async function importImages(fs, title) {
  const ids = [];
  for (let i = 0; i < fs.length; i++) {
    pst('Adding picture ' + (i + 1) + ' of ' + fs.length + '…');
    ids.push(await putAsset(fs[i], fs[i].name, 'pres'))
  }
  return { title, bg: null, slides: ids.map(id => ({ text: '', img: id, bg: null })) }
}
// One presentation per PowerPoint or PDF; all the pictures in a selection or folder together make one slideshow
async function importFiles(files, folder) {
  const all = natural(files), pick = r => all.filter(f => r.test(f.name)), decks = [], bad = [];
  pdraft = new Set();
  importNotes = [];
  for (const f of pick(/\.pptx$/i)) try { decks.push(await importPptx(f)) } catch (e) { bad.push(f.name + ': ' + e.message) }
  for (const f of pick(/\.pdf$/i)) try {
    pst('Reading ' + f.name + '…');
    decks.push(await renderPdf(await f.arrayBuffer(), stem(f.name), f.name))
  } catch (e) { bad.push(f.name + ': ' + e.message) }
  const im = pick(/\.(png|jpe?g|gif|webp)$/i);
  if (im.length) try { decks.push(await importImages(im, folder || (im.length === 1 ? stem(im[0].name) : 'Slideshow'))) } catch (e) { bad.push('Pictures: ' + e.message) }
  if (!pick(/\.(pptx|pdf|png|jpe?g|gif|webp)$/i).length) bad.push('Nothing to import. Use a .pptx, a .pdf or pictures.');
  pst(importNotes.join(' · '));
  const ok = decks.filter(Boolean);
  if (bad.length) alert('Could not import:\n' + bad.join('\n'));
  if (ok.length === 1) {
    await loadMedia();
    pe = ok[0];
    openEditor();
    if (importNotes.length) alert(importNotes.join('\n'))
  }   // review it first; Cancel throws it away
    else {
    for (const d of ok) await api('/api/pres', { method: 'POST', body: JSON.stringify(d) });   // several (or none): save straight away, and drop pictures left over from failed ones
    if (pdraft.size) await api('/api/assets/discard', { method: 'POST', body: JSON.stringify({ ids: [...pdraft] }) });
    pdraft.clear();
    await Promise.all([loadPres(), loadMedia()])
  }
}
$('#pimp').onchange = async e => {
  const f = [...e.target.files];
  e.target.value = '';
  await importFiles(f)
};
$('#pdir').onchange = async e => {
  const f = [...e.target.files];
  e.target.value = '';
  await importFiles(f, f[0] && f[0].webkitRelativePath.split('/')[0])
};
// Finds where an animated slide holds still: the first still is the slide before any click, each later one is a click
async function findStops(file) {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  const wait = e => new Promise((ok, no) => { v.addEventListener(e, ok, { once: true }); v.addEventListener('error', no, { once: true }) });
  const loaded = wait('loadeddata');
  v.src = '/media/' + file;
  await loaded;
  const g = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }).getContext('2d', { willReadFrequently: true }),
    end = v.duration - .05,
    stops = [];
  const grab = async t => {
    const p = wait('seeked');
    v.currentTime = t;
    await p;
    g.drawImage(v, 0, 0, 96, 54);
    return g.getImageData(0, 0, 96, 54).data
  };
  const same = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++;
    return n <= 5
  };
  let prev = null, held = null, run = 0, first = null;
  for (let t = 0; t <= end && t < 120; t += .2) {
    const f = await grab(t);
    if (!first) first = f;
    run = prev && same(f, prev) ? run + 1 : 0;
    prev = f;
    if (run === 3 && (!held || !same(f, held))) { stops.push(+(t - .4).toFixed(2)); held = f }
  }
  if (held && !same(await grab(end), held)) stops.push(+end.toFixed(2));
  return stops.length > 1 ? stops.slice(0, 20) : stops.length === 1 && held && same(first, held) ? [0] : []
}   // [0] = a still slide: it never changes, so it needs no click
// fills in click points for animated slides that have none yet (all of them when `again` is a slide)
async function findClicks(slides, again) {
  const todo = again ? [again] : slides.filter(s => s.hold && s.img && (s.stops === undefined || (s.stops.length === 0 && !s.chk)) && (mById(s.img) || {}).type === 'video');
  let n = 0;
  for (const s of todo) {
    toast('Looking for clicks: slide ' + (++n) + ' of ' + todo.length + '…');
    try { s.stops = await findStops(mById(s.img).file); s.chk = 1 } catch (e) { console.warn('Clicks:', e) }
  }
  if (todo.length) toast('Clicks checked. Press Save to keep them.')
}
$('#ppv').onclick = e => { const m = e.target.closest('.mon'); if (m) openDeck($$('#ppv .mon').indexOf(m)) };
const ppv = () => $('#ppv').innerHTML = pe.slides.map(s => slideMon(s, pe)).join('');
function renderPe(focus) {
  $('#psl').innerHTML = pe.slides.map((s, i) => {
    const im = s.img ? mById(s.img) : null;
    return `<div class="sec" data-i="${i}" style="--c:#aab3c5"><div class="sh"><b>Slide ${i+1}</b>${s.els?'<span class="m">Designed slide</span><button data-a="edit" class="on">Edit slide…</button>':`<select class="si"><option value="">Text slide</option><option value="pic"${s.img?' selected':''}>${im&&im.type==='video'?'Animated slide':'Picture slide'}</option></select>`}${s.els?'':s.img?'':`<select class="sb" title="Background for this slide">${bgOpts(s.bg,'slide')}</select>`}<span class="grow"></span><span class="bt"><button data-a="up">↑</button><button data-a="dn">↓</button><button data-a="dup" title="Duplicate">⧉</button><button data-a="rm" title="Delete slide">${TRASH}</button></span></div>${s.els?`<div style="max-width:240px;cursor:pointer" data-a="edit">${slideMon(s,pe)}</div>`:s.img?`<div class="tw" style="max-width:200px">${im?thumb(im):'<span class="m">Picture missing</span>'}</div>`:`<textarea rows="${Math.max(3,(s.text||'').split('\n').length+1)}" placeholder="Slide text">${E(s.text||'')}</textarea>`}<div class="sh trl"><select class="st" title="Transition onto this slide">${trOpts(s.tr,'Transition: as presentation')}</select>${im&&im.type==='video'?`<label class="m"><input type="checkbox" class="sh_hold"${s.hold?' checked':''}> Play on click</label><label class="m"><input type="checkbox" class="sl"${s.loop?' checked':''}> Loop</label>${s.hold?`<label class="m" title="Seconds into the video where it rests: before the first click, then after each click">Clicks at <input class="sh_st" style="width:130px" value="${(s.stops||[]).join(', ')}" placeholder="one click"></label><button data-a="find">Find</button>`:''}`:s.img?'':`<label class="m" title="Next brings in one line at a time"><input type="checkbox" class="sh_rv"${s.rv?' checked':''}> Points on click</label>${!s.rv&&Chords.steps(s)?`<span class="m">${Chords.steps(s)} click(s) from PowerPoint</span>`:''}`}</div></div>`
  }).join('') || '<p class="m">No slides yet. Use the buttons below.</p>';
  ppv();
  if (focus != null) { const t = $(`#psl .sec[data-i="${focus}"] textarea`); t && t.focus() }
}
$('#p_tr').onchange = e => {
  pe.tr = e.target.value;
  pe.slides.forEach(s => { delete s.tr; delete s.trd });
  renderPe()
};   // one choice for the whole presentation
$('#p_bg').onchange = e => { pe.bg = bgVal(e.target.value); ppv() };
$('#p_title').oninput = e => pe.title = e.target.value;
$('#psl').oninput = e => {
  if (e.target.matches('textarea')) { pe.slides[+e.target.closest('.sec').dataset.i].text = e.target.value; ppv() }
};
$('#psl').onchange = e => {
  const sc = e.target.closest('.sec');
  if (!sc) return;
  const i = +sc.dataset.i;
  if (e.target.matches('.si')) {
    if (e.target.value === 'pic') {
      pickIdx = i;
      $('#ppic').click();
      renderPe()
    } else { pe.slides[i].img = null; renderPe() }
  }
    else if (e.target.matches('.st')) {
    const s = pe.slides[i];
    delete s.trd;
    if (e.target.value) s.tr = e.target.value; else delete s.tr
  }
    else if (e.target.matches('.sl')) pe.slides[i].loop = e.target.checked;
  else if (e.target.matches('.sh_hold')) { pe.slides[i].hold = e.target.checked; renderPe() }
    else if (e.target.matches('.sh_st')) {
    const t = [...new Set(e.target.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(x => x >= 0))].sort((a, b) => a - b);
    pe.slides[i].stops = t.length > 1 ? t : [];
    renderPe()
  }
    else if (e.target.matches('.sh_rv')) { pe.slides[i].rv = e.target.checked; renderPe() }
    else if (e.target.matches('.sb')) { pe.slides[i].bg = bgVal(e.target.value); ppv() }
};
$('#ppic').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    pe.slides[pickIdx].img = await putAsset(f, f.name, 'pres');
    await loadMedia();
    renderPe()
  } catch (err) { alert(err.message) }
};
$('#psl').onclick = e => {
  const a = e.target.dataset.a, sc = e.target.closest('.sec');
  if (!a || !sc) return;
  const i = +sc.dataset.i, L = pe.slides;
  if (a === 'edit') return openDeck(i);
  if (a === 'find') return findClicks(pe.slides, L[i]).then(renderPe);
  if (a === 'rm') L.splice(i, 1);
  else if (a === 'dup') L.splice(i + 1, 0, JSON.parse(JSON.stringify(L[i])));
  else if (a === 'up' && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]]; else if (a === 'dn' && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
  renderPe()
};
const toEnd = () => { const l = $('#psl'); l.scrollTop = l.scrollHeight };
$('#padd').onclick = () => {
  pe.slides.push({ text: '', img: null, bg: null });
  renderPe(pe.slides.length - 1);
  toEnd()
};
$('#paddd').onclick = () => {
  pe.slides.push(blankSlide());
  renderPe();
  toEnd();
  openDeck(pe.slides.length - 1)
};
$('#paddi').onclick = () => $('#ppics').click();
$('#ppics').onchange = async e => {
  const f = natural(e.target.files);
  e.target.value = '';
  try {
    for (const x of f) pe.slides.push({ text: '', img: await putAsset(x, x.name, 'pres'), bg: null });
    await loadMedia();
    renderPe();
    toEnd()
  } catch (err) { alert(err.message) }
};
$('#psave').onclick = once(async() => {
  pe.title = $('#p_title').value.trim() || 'Untitled';
  const r = await api('/api/pres', { method: 'POST', body: JSON.stringify(pe) }), id = pe.id || r.id;
  psaved = true;
  pd.close();
  await Promise.all([loadPres(), loadMedia()]);
  if (!pe.id || isK(pv, 'pres', id)) await previewPres(id, itemOf(pv));
  svc.forEach(s => { if (s.t === 'pres' && s.id === id) s.title = pe.title });
  renderSvc()
});
$('#pdel').onclick = async() => {
  const id = pe.id;
  await bulkDelete('pres', [id]);
  if (!pres.some(p => p.id === id)) pd.close()
};
$('#pnew').onclick = e => { e.stopPropagation(); $('#pnmenu').hidden = !$('#pnmenu').hidden };
$('#pnmenu').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#pnmenu').hidden = true; b.dataset.a === 'ai' ? SlideWriter.open() : b.dataset.a === 'fold' ? Folders.make('pres') : editPres(0) };
addEventListener('click', () => { $('#pnmenu').hidden = true });
addEventListener('keydown', e => { if (e.key === 'Escape') $('#pnmenu').hidden = true });
// ---- designed slides (the slide editor itself is in deckhost.js)
const r1 = v => Math.round(v * 10) / 10;
const blankSlide = () => ({ text: '', img: null, bg: null, w: 960, h: 540, bgc: '#000000', els: [newBox(960, 540, '#ffffff')] });
const newBox = (W, H, c) => ({ t: 'box', x: 10, y: 38, w: 80, h: 24, va: 'm', ins: [7.2, 3.6, 7.2, 3.6], paras: [{ al: 'c', runs: [{ t: 'Text', sz: r1(H * .08), c, f: 'Arial' }] }] });
// The app’s window has no prompt(), so renaming uses a small dialog
const ask = (label, val) => new Promise(ok => {
  const d = $('#ask');
  $('#askl').textContent = label;
  $('#askv').value = val || '';
  d.returnValue = '';
  d.onclose = () => ok(d.returnValue === 'ok' ? $('#askv').value : null);
  d.showModal();
  $('#askv').select()
});
// ---- Canva
let cvNext = null, cvBusy = false, cvPoll;
const cvPost = (w, b) => api('/api/canva/' + w, { method: 'POST', body: JSON.stringify(b || {}) }), cvSt = t => $('#cvst').textContent = t || '';
async function cvStatus() {
  const s = await api('/api/canva/status');
  $('#cvredir').textContent = s.redirect;
  $('#cvsetup').hidden = s.configured;
  $('#cvin').hidden = !s.configured || s.connected;
  $('#cvon').hidden = !s.connected;
  return s
}
async function cvList(more) {
  const j = await api('/api/canva/designs?q=' + encodeURIComponent($('#cvq').value.trim()) + (more && cvNext ? '&next=' + encodeURIComponent(cvNext) : ''));
  if (j.error) { cvSt(j.error); return cvStatus() }
  cvNext = j.next;
  $('#cvmore').hidden = !j.next;
  const h = j.items.map(d => `<div class="cvd" data-id="${E(d.id)}" data-t="${E(d.title)}" data-n="${d.pages||''}">${d.thumb?`<img src="${E(d.thumb)}" loading="lazy">`:''}<div>${E(d.title)}${d.pages?` <span class="m">· ${d.pages} page${d.pages===1?'':'s'}</span>`:''}</div><div class="ab"><button data-a="pptx" title="Text, shapes and pictures you can change (Canva presentations only)">Editable slides</button><button data-a="png" title="One still slide per page">Still slides</button><button data-a="anim" title="One slide per page, keeping each page’s animation">Animated slides</button><button data-a="mp4" title="The whole design as one video, in the Media tab">One video</button></div></div>`).join('');
  if (more) $('#cvlist').insertAdjacentHTML('beforeend', h); else $('#cvlist').innerHTML = h || '<p class="m">No designs found.</p>'
}
async function cvOpen() { const s = await cvStatus(); if (s.connected && !$('#cvlist').children.length) cvList() }
$('#cvsave').onclick = async() => {
  if (!$('#cvid').value.trim() || !$('#cvsec').value.trim()) return cvSt('Enter both the Client ID and the Client secret.');
  await cvPost('config', { id: $('#cvid').value, secret: $('#cvsec').value });
  $('#cvsec').value = '';
  cvSt('');
  cvStatus()
};
$('#cvchange').onclick = () => { $('#cvsetup').hidden = false; $('#cvin').hidden = true };
$('#cvlogin').onclick = async() => {
  const j = await cvPost('login');
  if (!j.opened) window.open(j.url);
  cvSt('Finish signing in in your web browser…');
  clearInterval(cvPoll);
  let n = 0;
  cvPoll = setInterval(async() => {
    const s = await cvStatus();
    if (s.connected) {
      clearInterval(cvPoll);
      cvSt('✓ Signed in');
      cvList()
    } else if (++n > 150) clearInterval(cvPoll)
  }, 2000)
};
$('#cvout').onclick = async() => {
  await cvPost('logout');
  $('#cvlist').innerHTML = '';
  $('#cvmore').hidden = true;
  cvSt('');
  cvStatus()
};
$('#cvq').onchange = () => cvList();
$('#cvref').onclick = () => cvList();
$('#cvmore').onclick = () => cvList(true);
$('#cvlist').onclick = async e => {
  const a = e.target.dataset.a, c = e.target.closest('.cvd');
  if (!a || !c || cvBusy) return;
  cvBusy = true;
  cvSt('Exporting “' + c.dataset.t + '” from Canva… this can take a minute.');
  try {
    const j = a === 'pptx' ? await cvEditable(c.dataset.id, c.dataset.t, +c.dataset.n) : a === 'anim' ? await cvAnim(c.dataset.id, c.dataset.t, +c.dataset.n) : await cvPost('import', { id: c.dataset.id, title: c.dataset.t, type: a });
    if (j.error) throw Object.assign(new Error(j.error), { code: j.code });
    await loadMedia();
    if (a === 'mp4') cvSt('✓ Video added to the Media tab.');
    else {
      cvSt('✓ Review the slides, then press Save. It will appear under My presentations.');
      pdraft = new Set([...cvPics(j.slides), j.deck].filter(Boolean));
      if (j.why) cvWhy(c.dataset.id, j);
      pe = { title: j.title, bg: null, slides: j.slides, deck: j.deck };
      openEditor();
      if (a === 'anim') { await findClicks(pe.slides); renderPe() }
    }
  }
    catch (err) { if (err.code) cvWhy(c.dataset.id, { why: err.code, error: err.message }); else cvSt(err.message) }
  cvBusy = false
};
// what Canva would not hand over, and what can be done about it. LAMP never works round a payment or an approval in Canva
function cvWhy(id, { why, error, stills = [], lost = [] }) {
  const p = t => `<p style="margin:0 0 6px">${E(t)}</p>`;
  $('#cvst').innerHTML = (stills.length ? p('Pages that came in as still pictures, which cannot be edited: ' + stills.join(', ')) : '') + (lost.length ? p('Pages missing because Canva would not give them: ' + lost.join(', ')) : '')
    + (why === 'license_required' ? p('This design has Canva Pro parts that your Canva account has not paid for, so Canva will not give them to LAMP. In Canva, replace them or pay for them, then import again.') : why === 'approval_required' ? p('This design needs approval in Canva before it can be downloaded.') : error ? p(error) : '')
    + p('If Canva lets you download the design as a PowerPoint yourself, Import file under My presentations opens it.') + '<button data-cvo>Open in Canva</button>';
  $('#cvst [data-cvo]').onclick = async() => { const r = await cvPost('open', { id }); if (r.error) toast(r.error, 1) }
}
// Animated slides: Canva exports one short video per page, asked for one at a time so that progress shows
// Editable slides: the whole design at once. If Canva refuses (some designs, often ones with Pro elements), ask page
// by page, and take a still picture of any page it will not give as PowerPoint.
async function cvEditable(id, title, n) {
  const whole = await cvPost('import', { id, title, type: 'pptx' });
  if (!whole.error || !whole.code) return whole;
  if (!n) {
    const r = await cvPost('pages', { id });
    if (r.error) throw new Error(whole.error);
    n = r.pages
  }
  const slides = [], stills = [], lost = [];
  let why = whole.code;
  try {
    for (let p = 1; p <= n; p++) {
      cvSt('Canva would not export the whole design. Trying page ' + p + ' of ' + n + '… keep LAMP open.');
      let j = await cvPost('import', { id, title, type: 'pptx', page: p });
      if (j.error) {
        j = await cvPost('import', { id, title, type: 'png', page: p });
        if (j.error && !j.code) throw new Error('Page ' + p + ': ' + j.error);
        if (j.error) {
          lost.push(p);
          why = j.code;
          continue
        }
        stills.push(p)
      }
      slides.push(...j.slides)
    }
    if (!slides.length) return { error: whole.error, code: why }
  }
    catch (e) {
    if (slides.length) await api('/api/assets/discard', { method: 'POST', body: JSON.stringify({ ids: cvPics(slides) }) });
    throw e
  }
  return { title, slides, stills, lost, why }
}
const cvPics = slides => slides.flatMap(s => [s.img, s.bgi, ...(s.els || []).flatMap(e => [e.img, e.fimg])]).filter(Boolean);
async function cvAnim(id, title, n) {
  if (!n) {
    const r = await cvPost('pages', { id });
    if (r.error) throw new Error(r.error);
    n = r.pages
  }
  const slides = [];
  try {
    for (let p = 1; p <= n; p++) {
      cvSt('Exporting animated page ' + p + ' of ' + n + '… keep LAMP open.');
      const j = await cvPost('import', { id, title, type: 'anim', page: p });
      if (j.error) throw new Error('Page ' + p + ': ' + j.error);
      slides.push(...j.slides)
    }
  }
    catch (e) {
    if (slides.length) await api('/api/assets/discard', { method: 'POST', body: JSON.stringify({ ids: slides.map(s => s.img) }) });
    throw e
  }
  return { title, slides }
}
// ---- fonts
$('#lps').value = String(Chords.lps);

