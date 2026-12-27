// Slide editor (PowerPoint / Canva style). Works on a copy of all the presentation's slides; Done keeps them, Cancel discards.
// Uses helpers from operator.html: $, E, pe, idFile, slideMon, putAsset, loadMedia, mById, renderPe, newBox, blankSlide, darkBg, hex6, r1.
const sdd = $('#sd'), sd = { slides: [], i: 0, sel: [], edit: -1, undo: [], redo: [], tag: '', at: 0, caret: null, orig: '', fonts: [] };
const copy = o => JSON.parse(JSON.stringify(o));
const slide = () => sd.slides[sd.i], els = () => (slide() && slide().els) || [], one = () => sd.sel.length === 1 ? els()[sd.sel[0]] : null;
const FONTS = ['Inter', 'Plus Jakarta Sans', 'Roboto', 'Geist', 'JetBrains Mono', 'Arial', 'Helvetica Neue', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Avenir Next', 'Futura', 'Gill Sans', 'Impact'];

// ---- undo: call before a change; changes with the same tag in quick succession share one step
function mark(tag) {
  const now = Date.now(); if (tag && tag === sd.tag && now - sd.at < 900) { sd.at = now; return; }
  sd.undo.push(JSON.stringify([sd.slides, sd.i])); if (sd.undo.length > 100) sd.undo.shift(); sd.redo = []; sd.tag = tag || ''; sd.at = now; buttons();
}
function step(from, to) {
  if (!from.length) return; const editing = sd.edit; endEdit();
  to.push(JSON.stringify([sd.slides, sd.i])); [sd.slides, sd.i] = JSON.parse(from.pop()); sd.tag = ''; sd.sel = sd.sel.filter(i => i < els().length); render();
  if (editing >= 0 && els()[editing] && els()[editing].t === 'box') startEdit(editing);
}
const buttons = () => { $('#sdun').disabled = !sd.undo.length; $('#sdre').disabled = !sd.redo.length; };

function openSd(i) {
  return openDeck();   // all slide editing happens in the slide editor (the code below is no longer reached)
  Object.assign(sd, { slides: copy(pe.slides), i, sel: [], edit: -1, undo: [], redo: [], tag: '', caret: null });
  sd.orig = JSON.stringify(sd.slides); $('#sdname').textContent = $('#p_title').value || 'Untitled presentation'; sd.zoom = 1; $('#sdzoom').value = 100; sdd.showModal(); sdTab('home'); render();
  fetch('/api/fonts').then(r => r.json()).then(f => { sd.fonts = f; context(); }).catch(() => {});
}
function done() { endEdit(); sd.slides.forEach(s => { if (s.els) s.text = Chords.richText(s); }); pe.slides = sd.slides; sdd.close(); renderPe(); }
async function cancel() { endEdit(); if (JSON.stringify(sd.slides) !== sd.orig && !await askYesNo('Discard the changes made in the slide editor?')) return; sdd.close(); renderPe(); }

// ---- drawing
function fit() {
  const s = slide(), a = $('#sdarea'); if (!s) return;
  const ar = (s.w || 960) / (s.h || 540), w = Math.max(100, Math.min(a.clientWidth - 60, (a.clientHeight - 70) * ar)) * (sd.zoom || 1);
  $('#sdwrap').style.width = w + 'px'; $('#sdwrap').style.height = w / ar + 'px';
}
new ResizeObserver(() => sdd.open && fit()).observe($('#sdarea'));
function canvas() {
  const s = slide(); sd.edit = -1; stopPlay();
  if (s && s.els) $('#sdc').innerHTML = Chords.richBox(s, idFile(), s.w / s.h, true);
  else $('#sdc').innerHTML = s ? `<div style="position:relative">${slideMon(s, pe)}${(mById(s.img) || {}).type === 'video' ? '' : '<button id="sdconv" class="on" style="position:absolute;left:50%;bottom:16px;transform:translateX(-50%)">Make this slide editable</button>'}</div>` : '<p class="m">No slides. Add one on the left.</p>';
  overlay();
}
function overlay() {
  const L = els();
  $('#sdov').innerHTML = sd.sel.map(i => { const e = L[i]; if (!e) return '';
    const hs = sd.sel.length > 1 || sd.edit >= 0 ? '' : [[-1, -1, 'nwse'], [0, -1, 'ns'], [1, -1, 'nesw'], [-1, 0, 'ew'], [1, 0, 'ew'], [-1, 1, 'nesw'], [0, 1, 'ns'], [1, 1, 'nwse']].map(([x, y, c]) => `<i data-h="${x},${y}" style="left:${(x + 1) * 50}%;top:${(y + 1) * 50}%;cursor:${c}-resize"></i>`).join('') + '<i class="rot" data-h="rot" title="Rotate"></i>';
    return `<div class="sdsel" style="left:${e.x}%;top:${e.y}%;width:${e.w}%;height:${e.h}%;transform:rotate(${e.rot || 0}deg)">${hs}</div>`; }).join('') + (sd.tab === 'an' ? L.map(e => e.an && e.an.length ? `<span class="sdk" style="left:${e.x}%;top:${e.y}%">${[...new Set(e.an.map(a => a.k))].join(' ')}</span>` : '').join('') : '');
}
const thumbHtml = (s, i) => `<b>${i + 1}${s.tr || Chords.steps(s) ? '<br>★' : ''}</b>${slideMon(s, pe)}`;
// only thumbnails that changed are redrawn, so pictures and videos do not flash
function strip() {
  const box = $('#sdstrip'); let add = $('#sdadd');
  if (!add) { box.innerHTML = '<button id="sdadd" style="width:100%">+ New slide</button>'; add = $('#sdadd'); }
  while (box.children.length - 1 > sd.slides.length) add.previousElementSibling.remove();
  while (box.children.length - 1 < sd.slides.length) add.insertAdjacentHTML('beforebegin', '<div class="sdth" draggable="true"></div>');
  sd.slides.forEach((s, i) => { const t = box.children[i]; t.dataset.n = i; t.classList.toggle('on', i === sd.i); setHtml(t, thumbHtml(s, i)); });
}
let thumbDue = 0;
const thumbNow = () => { thumbDue ||= requestAnimationFrame(() => { thumbDue = 0; const t = $(`.sdth[data-n="${sd.i}"]`); if (t && slide()) setHtml(t, thumbHtml(slide(), sd.i)); }); };
function render() {
  const s = slide(); strip(); fit(); canvas(); context(); buttons();
  $('#sdbg').value = hex6(s && !/gradient/.test(s.bgc || '') ? s.bgc : ''); $('#sdbgx').hidden = !(s && s.bgi);
  $('#sdnote').value = (s && s.note) || ''; $('#sdtr').innerHTML = trOpts(s && s.tr, 'Same as presentation'); $('#sdtrd').value = (s && s.trd) || .7;
}
const refresh = () => { const i = sd.edit; canvas(); context(); thumbNow(); if (i >= 0) startEdit(i); };

// ---- contextual toolbar and position bar
const btn = (attr, face, title, on, off) => `<button ${attr} title="${title}"${on ? ' class="on"' : ''}${off ? ' disabled' : ''}>${face}</button>`;
const big = (attr, icon, label, off) => `<button ${attr} class="big"${off ? ' disabled' : ''}><i>${icon}</i>${label}</button>`;
const grp = (label, html) => `<span class="rg"><span>${html}</span><small>${label}</small></span>`;
const rows = (a, b) => `<span class="rows"><span>${a}</span><span>${b}</span></span>`;
const opts = list => list.map(([v, t, on]) => `<option value="${v}"${on ? ' selected' : ''}>${E(t)}</option>`).join('');
// paragraph alignment icons: x = where the short lines start, w = extra length
const bars = (x, w) => `<svg width="14" height="12" stroke="currentColor" stroke-width="1.5"><path d="M0 1h14M${x} 4.5h${9 + w}M0 8h14M${x} 11.5h${9 + w}"/></svg>`;
const SHAPES = [['rect', 'Rectangle'], ['roundRect', 'Rounded'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['rightArrow', 'Arrow'], ['star5', 'Star']];
// the whole Home ribbon is always there, as in PowerPoint; what cannot apply is greyed out
function context() {
  const e = one(), n = sd.sel.length, s = slide(), box = !!e && e.t === 'box', T = !box, none = !n;
  const p = (box && (e.paras || [])[0]) || { al: 'c', runs: [] }, r = p.runs[0] || { sz: r1((s ? s.h : 540) * .08), c: s && darkBg(s.bgc) ? '#ffffff' : '#000000', f: 'Arial' };
  const fonts = [...new Set([r.f, ...FONTS, ...sd.fonts].filter(Boolean))], dis = off => off ? ' disabled' : '';
  const fmtB = (k, face, t) => btn(`data-fmt="${k}"`, face, t, box && r[k], T), al = (v, face, t) => btn(`data-al="${v}"`, face, t, box && p.al === v, T), tx = (k, face, t, on) => btn(`data-tx="${k}"`, face, t, on, T);
  $('#sdctx').innerHTML =
    grp('Clipboard', big('data-act="paste"', '📋', 'Paste', !clip.length) + rows(btn('data-act="cut"', '✂', 'Cut', 0, none) + btn('data-act="copy"', '⧉', 'Copy', 0, none), btn('data-tx="painter"', '🖌', 'Copy this formatting to the next box you click', sd.paint, T))) +
    grp('Slides', big('data-act="new"', '＋', 'New slide') + rows(`<select id="sdlay" title="Layout" style="width:96px">${opts([['', 'Layout'], ['title', 'Title'], ['content', 'Title and content']])}</select>`, btn('data-act="sdup"', 'Duplicate', 'Duplicate slide') + btn('data-act="sdel"', TRASH, 'Delete slide'))) +
    grp('Font', rows(`<select id="sdf" style="width:118px"${dis(T)}>${opts(fonts.map(f => [E(f), f, f === r.f]))}</select><input id="sdsz" type="text" inputmode="decimal" value="${r1(r.sz)}" style="width:46px"${dis(T)}>` + btn('data-size="2"', 'A▲', 'Bigger', 0, T) + btn('data-size="-2"', 'A▼', 'Smaller', 0, T) + tx('clear', 'A⌫', 'Clear formatting'),
      fmtB('b', '<b>B</b>', 'Bold') + fmtB('i', '<i>I</i>', 'Italic') + fmtB('u', '<u>U</u>', 'Underline') + fmtB('st', '<s>ab</s>', 'Strikethrough') + fmtB('sh', 'S', 'Text shadow') + tx('sup', 'x²', 'Superscript', r.vs === 1) + tx('sub', 'x₂', 'Subscript', r.vs === -1) + fmtB('up', 'AA', 'All capitals') +
      `<select id="sdsp" title="Character spacing" style="width:58px"${dis(T)}>${opts([[0, 'AV'], [-1, 'Tight'], [2, 'Loose'], [6, 'Very loose']].map(([v, t]) => [v, t, (r.sp || 0) === v]))}</select><input type="color" id="sdhl" title="Highlight" value="${hex6(r.hl) === '#000000' ? '#ffff00' : hex6(r.hl)}"${dis(T)}><input type="color" id="sdcol" title="Text colour" value="${hex6(r.c)}"${dis(T)}>`)) +
    grp('Paragraph', rows(tx('bul', '• ≡', 'Bullets', p.bu && p.bu !== '#') + tx('num', '1. ≡', 'Numbering', p.bu === '#') + tx('out', '⇤', 'Less indent') + tx('in', '⇥', 'More indent') + `<select id="sdls" title="Line spacing"${dis(T)}>${opts([...new Set([p.ls || 1, .8, .9, 1, 1.15, 1.5, 2])].map(v => [v, '↕ ' + v, (p.ls || 1) === v]))}</select>`,
      al('l', bars(0, 0), 'Align left') + al('c', bars(2.5, 0), 'Centre') + al('r', bars(5, 0), 'Align right') + al('j', bars(0, 5), 'Justify') + `<select id="sdva" title="Vertical alignment"${dis(T)}>${opts([['t', 'Top'], ['m', 'Middle'], ['b', 'Bottom']].map(([v, t]) => [v, t, box && (e.va || 't') === v]))}</select>`)) +
    grp('Drawing', big('data-act="addpic"', '🖼', 'Picture') + big('data-act="addtext"', '🅰', 'Text box') + rows(`<select id="sdshp" style="width:80px">${opts([['', 'Shapes'], ...SHAPES])}</select><select id="sdarr" style="width:86px"${dis(none)}>${opts([['', 'Arrange'], ['front', 'Bring to front'], ['up', 'Bring forward'], ['down', 'Send backward'], ['back', 'Send to back'], ['l', 'Align left'], ['cx', 'Align centre'], ['r', 'Align right'], ['t', 'Align top'], ['cy', 'Align middle'], ['b', 'Align bottom']])}</select>`,
      `Fill <input type="color" id="sdfill" value="${hex6(e && e.fill)}"${dis(T)}>` + btn('data-act="nofill"', '∅', 'No fill', 0, T) + ` Line <input type="color" id="sdln" value="${hex6(e && e.ln && e.ln.c)}"${dis(T)}>` + btn('data-tx="noln"', '∅', 'No outline', 0, T) + btn('data-tx="shd"', 'Shadow', 'Shape shadow', box && e.shd, T))) +
    (e && e.t === 'img' ? grp('Picture', rows(btn('data-act="replace"', 'Replace…', 'Replace picture') + btn('data-act="full"', 'Fill slide', 'Fill the slide') + btn('data-act="asbg"', 'As background', 'Set as background'), `Opacity <input id="sdop" type="range" min="5" max="100" value="${Math.round((e.op == null ? 1 : e.op) * 100)}">`)) : '');
  $('#sdfoot').innerHTML = e ? ['x', 'y', 'w', 'h', 'rot'].map(k => `${({ x: 'X %', y: 'Y %', w: 'Width %', h: 'Height %', rot: 'Angle °' })[k]} <input data-k="${k}" value="${r1(e[k] || 0)}">`).join(' ') : `Slide ${sd.i + 1} of ${sd.slides.length}`;
  if (sd.paint && box && e !== sd.paint.from) { const { run } = sd.paint; sd.paint = null; setTimeout(() => style(x => Object.assign(x, run))); }
}

// ---- in-place text editing (the model stays the source of truth; every keystroke is read back from the page)
const Q = () => Chords.ptq(slide().h || 540);
const styleOf = r => { const { t, ...s } = r; return s; };
const baseStyle = e => styleOf((((e.paras || [])[0] || {}).runs || [])[0] || { sz: r1(slide().h * .08), c: darkBg(e.fill || slide().bgc) ? '#ffffff' : '#000000', f: 'Arial' });
function editHtml(e) {
  const q = Q(), base = baseStyle(e), paras = e.paras && e.paras.length ? e.paras : [{ al: 'c', runs: [{ ...base, t: '' }] }]; let n = 0;
  return paras.map(p => {
    const { runs, ...pp } = p, r0 = runs[0] || base; n = p.bu === '#' ? n + 1 : 0;
    const inner = runs.filter(r => r.t).map(r => `<span data-s="${E(JSON.stringify(styleOf(r)))}" style="${Chords.runCss(r, q)}">${E(r.t)}</span>`).join('') || '<br>';
    return `<div data-p="${E(JSON.stringify(pp))}" data-s="${E(JSON.stringify(styleOf(r0)))}"${p.bu ? ` data-bu="${p.bu === '#' ? n + '.' : E(p.bu)}"` : ''} style="${Chords.runCss(r0, q)}${Chords.paraCss({ ...pp, runs: [r0] }, q, e.nw)}">${inner}</div>`;
  }).join('');
}
const editor = () => $('#sdc .edt');
function startEdit(i, point) {
  endEdit(); const e = els()[i]; if (!e || e.t !== 'box') return;
  const node = $(`#sdc .re[data-i="${i}"]`); sd.sel = [i]; sd.edit = i; sd.caret = null;
  const pic = node.firstElementChild && !node.firstElementChild.style.textAlign && node.firstElementChild.querySelector('img') ? node.firstElementChild.outerHTML : '';
  node.classList.add('editing'); node.innerHTML = pic + `<div class="edt" contenteditable="true" spellcheck="false">${editHtml(e)}</div>`;
  sd.base = baseStyle(e); const ed = editor(); ed.focus();
  const s = getSelection(), at = point && document.caretRangeFromPoint && document.caretRangeFromPoint(point.x, point.y);
  s.removeAllRanges();
  if (at && ed.contains(at.startContainer)) s.addRange(at); else { const r = document.createRange(); r.selectNodeContents(ed.lastElementChild || ed); r.collapse(false); s.addRange(r); }
  ed.oninput = () => { mark('type'); readBack(); thumbNow(); };
  overlay(); context();
}
function readBack() {
  const ed = editor(), e = els()[sd.edit]; if (!ed || !e) return;
  const out = []; let para = null;
  const open = (pp, st) => { para = { ...pp, runs: [], st }; out.push(para); };
  const push = (t, st) => { const last = para.runs[para.runs.length - 1]; if (last && JSON.stringify(styleOf(last)) === JSON.stringify(st)) last.t += t; else para.runs.push({ ...st, t }); };
  const walk = (node, st, pp) => {
    if (node.nodeType === 3) { const t = node.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, ''); if (!t) return; if (!para) open(pp, st); t.split('\n').forEach((x, k) => { if (k) open(pp, st); if (x) push(x, st); }); return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'BR') { if (!para) open(pp, st); else if (node.nextSibling) open(pp, st); return; }
    const s2 = node.dataset.s ? JSON.parse(node.dataset.s) : st, block = /^(DIV|P)$/.test(node.tagName), p2 = block && node.dataset.p ? JSON.parse(node.dataset.p) : pp;
    if (block) open(p2, s2);
    node.childNodes.forEach(c => walk(c, s2, p2));
    if (block) para = null;
  };
  const first = ed.querySelector('[data-p]'), pp0 = first ? JSON.parse(first.dataset.p) : { al: (e.paras && e.paras[0] || {}).al || 'c' };
  ed.childNodes.forEach(c => walk(c, sd.base, pp0));
  if (!out.length) open(pp0, sd.base);
  e.paras = out.map(({ st, ...p }) => ({ ...p, runs: p.runs.length ? p.runs : [{ ...st, t: '' }] }));
  sd.slides[sd.i].text = Chords.richText(slide());
}
function endEdit() {
  if (sd.edit < 0) return; readBack(); const e = els()[sd.edit];
  if (e && !e.fill && !e.fimg && !e.ln && !(e.paras || []).some(p => p.runs.some(r => r.t.trim()))) { els().splice(sd.edit, 1); sd.sel = []; }   // an empty text box disappears
  sd.edit = -1; sd.caret = null; getSelection().removeAllRanges(); canvas(); context(); thumbNow();
}
// selection as [paragraph, character] pairs, so it survives a redraw
function selOffsets() {
  const ed = editor(), s = getSelection(); if (!ed || !s.rangeCount || !ed.contains(s.anchorNode) || !ed.contains(s.focusNode)) return null;
  const r = s.getRangeAt(0), blocks = [...ed.children];
  const pos = (node, off) => { let p = blocks.findIndex(b => b === node || b.contains(node)); if (p < 0) { p = Math.min(off, blocks.length - 1); return [p, off >= blocks.length ? blocks[p].textContent.length : 0]; }
    const x = document.createRange(); x.selectNodeContents(blocks[p]); x.setEnd(node, off); return [p, x.toString().length]; };
  return [pos(r.startContainer, r.startOffset), pos(r.endContainer, r.endOffset)];
}
document.addEventListener('selectionchange', () => { if (sd.edit >= 0) { const o = selOffsets(); if (o) sd.caret = o; } });
function restore(o) {
  const ed = editor(); if (!ed || !o) return;
  const find = ([p, c]) => { const b = ed.children[Math.min(p, ed.children.length - 1)], w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (c <= n.length) return [n, c]; c -= n.length; } return [b, 0]; };
  ed.focus(); const a = find(o[0]), b = find(o[1]); getSelection().setBaseAndExtent(a[0], a[1], b[0], b[1]);
}
// apply a change to the highlighted words, or to the whole box when nothing is highlighted
function style(change, tag) {
  const e = one(); if (!e || e.t !== 'box') return; mark(tag);
  if (sd.edit >= 0) { sd.caret = selOffsets() || sd.caret; readBack(); }
  if (!e.paras) e.paras = [{ al: 'c', runs: [{ ...baseStyle(e), t: '' }] }];
  const o = sd.edit >= 0 ? sd.caret : null, some = o && (o[0][0] !== o[1][0] || o[0][1] !== o[1][1]);
  e.paras.forEach((p, i) => {
    if (!some) return p.runs.forEach(change);
    if (i < o[0][0] || i > o[1][0]) return;
    const from = i === o[0][0] ? o[0][1] : 0, to = i === o[1][0] ? o[1][1] : Infinity, out = []; let at = 0;
    for (const r of p.runs) {
      const end = at + r.t.length, a = Math.max(at, from), b = Math.min(end, to);
      if (a >= b) out.push(r);
      else { if (a > at) out.push({ ...r, t: r.t.slice(0, a - at) }); const mid = { ...r, t: r.t.slice(a - at, b - at) }; change(mid); out.push(mid); if (b < end) out.push({ ...r, t: r.t.slice(b - at) }); }
      at = end;
    }
    p.runs = out;
  });
  const keep = sd.caret;
  if (sd.edit >= 0) { const ed = editor(); ed.innerHTML = editHtml(e); sd.base = baseStyle(e); if (!/INPUT|SELECT/.test(document.activeElement.tagName)) restore(keep); sd.caret = keep; thumbNow(); }
  else refresh();
}
const runsSelected = () => { const e = one(), o = sd.caret; const p = e && e.paras && e.paras[sd.edit >= 0 && o ? o[0][0] : 0]; if (!p) return {}; if (!(sd.edit >= 0 && o)) return p.runs[0] || {}; let c = o[0][1]; for (const r of p.runs) { if (c < r.t.length) return r; c -= r.t.length; } return p.runs[p.runs.length - 1] || {}; };
const toggle = k => { const on = !runsSelected()[k]; style(r => on ? r[k] = 1 : delete r[k]); context(); };
function paraStyle(change) { const e = one(); if (!e || !e.paras) return; mark(); if (sd.edit >= 0) { sd.caret = selOffsets() || sd.caret; readBack(); } const o = sd.edit >= 0 ? sd.caret : null; e.paras.forEach((p, i) => { if (!o || (i >= o[0][0] && i <= o[1][0])) change(p); }); const keep = sd.caret; if (sd.edit >= 0) { editor().innerHTML = editHtml(e); restore(keep); thumbNow(); context(); } else refresh(); }

// ---- element actions
const newColour = () => { const t = els().find(e => e.paras); return t ? t.paras[0].runs[0].c : slide().bgi || darkBg(slide().bgc) ? '#ffffff' : '#000000'; };   // match the slide's text
const add = e => { endEdit(); mark(); const s = slide(); s.els.push(e); sd.sel = [s.els.length - 1]; refresh(); };
function remove() { if (!sd.sel.length) return; mark(); slide().els = els().filter((_, i) => !sd.sel.includes(i)); sd.sel = []; refresh(); }
function duplicate(list) { const items = (list || sd.sel.map(i => els()[i])).map(copy); if (!items.length || !els()) return; mark(); items.forEach(c => { c.x = r1(c.x + 2); c.y = r1(c.y + 2); }); const n = els().length; slide().els.push(...items); sd.sel = items.map((_, i) => n + i); refresh(); }
function order(how) {
  if (!sd.sel.length) return; mark(); const L = els(), picked = sd.sel.map(i => L[i]);
  if (how === 'front' || how === 'back') { const rest = L.filter(x => !picked.includes(x)); slide().els = how === 'front' ? [...rest, ...picked] : [...picked, ...rest]; }
  else { const d = how === 'up' ? 1 : -1; (d > 0 ? [...picked].reverse() : picked).forEach(x => { const i = L.indexOf(x), j = i + d; if (j >= 0 && j < L.length && !picked.includes(L[j])) [L[i], L[j]] = [L[j], L[i]]; }); }
  sd.sel = picked.map(x => els().indexOf(x)); refresh();
}
function alignTo(how) { mark(); sd.sel.map(i => els()[i]).forEach(e => { if (how === 'l') e.x = 0; if (how === 'cx') e.x = r1((100 - e.w) / 2); if (how === 'r') e.x = r1(100 - e.w); if (how === 't') e.y = 0; if (how === 'cy') e.y = r1((100 - e.h) / 2); if (how === 'b') e.y = r1(100 - e.h); }); refresh(); }
const pickFile = cb => { const i = $('#sdpic'); i.onchange = async () => { const f = i.files[0]; i.value = ''; if (f) try { await cb(f); } catch (err) { alert(err.message); } }; i.click(); };
async function addPicture(file, at) {
  if (!slide() || !slide().els) return;
  const id = await putAsset(file, file.name || 'pasted.png', 'pres'); await loadMedia();
  const s = slide(), im = new Image(); im.src = '/media/' + mById(id).file; await im.decode().catch(() => {});
  const ar = (im.naturalWidth || 16) / (im.naturalHeight || 9); let w = 45, h = w * s.w / ar / s.h; if (h > 80) { h = 80; w = h * s.h * ar / s.w; }
  add({ t: 'img', x: r1(at ? at.x - w / 2 : (100 - w) / 2), y: r1(at ? at.y - h / 2 : (100 - h) / 2), w: r1(w), h: r1(h), img: id });
}
async function convert() {
  const s = slide(); mark(); const base = blankSlide();
  if (s.img) { const m = mById(s.img), im = new Image(); if (m) { im.src = '/media/' + m.file; await im.decode().catch(() => {}); }
    const ar = (im.naturalWidth || 16) / (im.naturalHeight || 9), wide = ar >= 16 / 9, w = wide ? 100 : ar / (16 / 9) * 100, h = wide ? (16 / 9) / ar * 100 : 100;
    sd.slides[sd.i] = { ...base, els: [{ t: 'img', x: r1((100 - w) / 2), y: r1((100 - h) / 2), w: r1(w), h: r1(h), img: s.img }] };
  } else { const r = base.els[0].paras[0].runs[0]; base.els[0] = { ...base.els[0], x: 5, y: 10, w: 90, h: 80, paras: (s.text || 'Text').split('\n').map(t => ({ al: 'c', runs: [{ ...r, t }] })) }; sd.slides[sd.i] = base; }
  if (s.tr) Object.assign(sd.slides[sd.i], { tr: s.tr, trd: s.trd });
  sd.sel = []; render();
}

// ---- mouse: select, move (with snapping), resize, rotate, box-select
const slideRect = () => $('#sdwrap').getBoundingClientRect();
const place = i => { const e = els()[i], n = $(`#sdc .re[data-i="${i}"]`); if (n) Object.assign(n.style, { left: e.x + '%', top: e.y + '%', width: e.w + '%', height: e.h + '%', transform: `rotate(${e.rot || 0}deg)` }); };
// at most one move per screen frame, and a cancelled pointer never leaves a drag stuck
function sd_track(move, up) {
  let raf = 0, last; const m = ev => { last = ev; raf ||= requestAnimationFrame(() => { raf = 0; move(last); }); };
  const u = ev => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); if (raf) { cancelAnimationFrame(raf); raf = 0; move(last); } up && up(ev); };
  addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
}
$('#sdarea').onpointerdown = ev => {
  if (ev.button !== 0 || ev.target.id === 'sdconv' || !slide() || !slide().els) return;
  $('#sdm').hidden = true;
  const h = ev.target.dataset.h, node = ev.target.closest('.re'), r = slideRect(), s = slide(), start = { x: ev.clientX, y: ev.clientY };
  if (!h && node && +node.dataset.i === sd.edit) return;   // typing / selecting text
  ev.preventDefault(); if (document.activeElement && document.activeElement !== document.body && !editor()) document.activeElement.blur();
  if (h) return resize(h, ev);
  let i = node ? +node.dataset.i : -1;
  if (sd.edit >= 0) { const box = els()[sd.edit]; endEdit(); if (i >= 0 && !els().includes(box)) i = -1; }
  if (i < 0) {   // empty space: drag a box around several things
    const before = ev.shiftKey ? [...sd.sel] : []; sd.sel = before; overlay(); context();
    return sd_track(m => {
      const x0 = (Math.min(start.x, m.clientX) - r.left) / r.width * 100, x1 = (Math.max(start.x, m.clientX) - r.left) / r.width * 100, y0 = (Math.min(start.y, m.clientY) - r.top) / r.height * 100, y1 = (Math.max(start.y, m.clientY) - r.top) / r.height * 100;
      sd.sel = [...new Set([...before, ...els().map((e, k) => e.x < x1 && e.x + e.w > x0 && e.y < y1 && e.y + e.h > y0 && !(e.w >= 99 && e.h >= 99) ? k : -1).filter(k => k >= 0)])];
      overlay(); $('#sdov').insertAdjacentHTML('beforeend', `<div class="sdmq" style="left:${x0}%;top:${y0}%;width:${x1 - x0}%;height:${y1 - y0}%"></div>`);
    }, () => { overlay(); context(); });
  }
  if (ev.shiftKey) { sd.sel = sd.sel.includes(i) ? sd.sel.filter(k => k !== i) : [...sd.sel, i]; overlay(); context(); return; }
  const again = sd.sel.length === 1 && sd.sel[0] === i;
  if (!sd.sel.includes(i)) { sd.sel = [i]; overlay(); context(); }
  const from = sd.sel.map(k => ({ k, x: els()[k].x, y: els()[k].y })), lead = els()[i], lx = lead.x, ly = lead.y; let moved = false;
  const others = els().filter((_, k) => !sd.sel.includes(k)), targets = (p, size) => [0, 50, 100, ...others.flatMap(o => [o[p], o[p] + o[size] / 2, o[p] + o[size]])];
  const tx = targets('x', 'w'), ty = targets('y', 'h');
  const snap = (v, size, list, px) => { let best = null; for (const t of list) for (const off of [0, size / 2, size]) { const d = t - (v + off); if (Math.abs(d) < 600 / px && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t }; } return best; };
  sd_track(m => {
    let dx = (m.clientX - start.x) / r.width * 100, dy = (m.clientY - start.y) / r.height * 100;
    if (!moved) { if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 4) return; moved = true; mark(); }
    if (m.shiftKey) { if (Math.abs(m.clientX - start.x) > Math.abs(m.clientY - start.y)) dy = 0; else dx = 0; }
    const gx = m.metaKey ? null : snap(lx + dx, lead.w, tx, r.width), gy = m.metaKey ? null : snap(ly + dy, lead.h, ty, r.height);
    if (gx) dx += gx.d; if (gy) dy += gy.d;
    from.forEach(f => { els()[f.k].x = r1(f.x + dx); els()[f.k].y = r1(f.y + dy); place(f.k); });
    overlay(); $('#sdov').insertAdjacentHTML('beforeend', (gx ? `<div class="sdg" style="left:${gx.t}%;top:0;bottom:0;width:1px"></div>` : '') + (gy ? `<div class="sdg" style="top:${gy.t}%;left:0;right:0;height:1px"></div>` : ''));
  }, m => { if (moved) { overlay(); context(); thumbNow(); } else if (again && els()[i].t === 'box') startEdit(i, { x: m.clientX, y: m.clientY }); else { sd.sel = [i]; overlay(); context(); } });
};
function resize(h, ev) {
  const i = sd.sel[0], e = els()[i], s = slide(), r = slideRect(), k = s.w / r.width;   // k: points per screen pixel
  const W = e.w / 100 * s.w, H = e.h / 100 * s.h, cx = e.x / 100 * s.w + W / 2, cy = e.y / 100 * s.h + H / 2, a = (e.rot || 0) * Math.PI / 180, start = { x: ev.clientX, y: ev.clientY };
  mark();
  sd_track(m => {
    if (h === 'rot') { const sx = r.left + cx / k, sy = r.top + cy / k; let deg = Math.atan2(m.clientY - sy, m.clientX - sx) * 180 / Math.PI + 90; if (m.shiftKey) deg = Math.round(deg / 15) * 15; else if (Math.abs(deg - Math.round(deg / 90) * 90) < 3) deg = Math.round(deg / 90) * 90; e.rot = r1((deg + 360) % 360); }
    else {
      const [hx, hy] = h.split(',').map(Number), dx = (m.clientX - start.x) * k, dy = (m.clientY - start.y) * k;
      let w = Math.max(8, W + hx * (dx * Math.cos(a) + dy * Math.sin(a))), hh = Math.max(8, H + hy * (-dx * Math.sin(a) + dy * Math.cos(a)));
      const lock = hx && hy && (e.t === 'img' ? !m.shiftKey : m.shiftKey);   // pictures keep their shape from a corner
      if (lock) { const f = Math.max(w / W, hh / H); w = W * f; hh = H * f; }
      const ox = hx * (w - W) / 2, oy = hy * (hh - H) / 2, ncx = cx + ox * Math.cos(a) - oy * Math.sin(a), ncy = cy + ox * Math.sin(a) + oy * Math.cos(a);
      Object.assign(e, { w: r1(w / s.w * 100), h: r1(hh / s.h * 100), x: r1((ncx - w / 2) / s.w * 100), y: r1((ncy - hh / 2) / s.h * 100) });
    }
    place(i); overlay();
  }, () => { refresh(); });
}
$('#sdarea').ondblclick = ev => { const n = ev.target.closest('.re'); if (n && sd.edit < 0 && els()[+n.dataset.i].t === 'box') startEdit(+n.dataset.i, { x: ev.clientX, y: ev.clientY }); };
$('#sdarea').ondragover = ev => ev.preventDefault();
$('#sdarea').ondrop = async ev => { ev.preventDefault(); const r = slideRect(); for (const f of [...ev.dataTransfer.files].filter(f => f.type.startsWith('image/'))) await addPicture(f, { x: (ev.clientX - r.left) / r.width * 100, y: (ev.clientY - r.top) / r.height * 100 }); };
$('#sdarea').onclick = ev => { if (ev.target.id === 'sdconv') convert(); };

// ---- right-click menu
let clip = [];
$('#sdarea').oncontextmenu = ev => {
  if (!slide() || !slide().els || (ev.target.closest('.re') && +ev.target.closest('.re').dataset.i === sd.edit)) return;
  ev.preventDefault(); const n = ev.target.closest('.re'); if (n) { endEdit(); const i = +n.dataset.i; if (!sd.sel.includes(i)) { sd.sel = [i]; overlay(); context(); } } else { sd.sel = []; overlay(); context(); }
  const items = sd.sel.length ? [['Cut', '⌘X', 'cut'], ['Copy', '⌘C', 'copy'], ['Paste', '⌘V', 'paste'], ['Duplicate', '⌘D', 'dup'], ['Bring to front', '', 'front'], ['Bring forward', '⌘]', 'up'], ['Send backward', '⌘[', 'down'], ['Send to back', '', 'back'], ...(one() && one().t === 'img' ? [['Set as background', '', 'asbg']] : []), ['Delete', '⌫', 'del']] : [['Paste', '⌘V', 'paste'], ['Select all', '⌘A', 'all']];
  const m = $('#sdm'); m.innerHTML = items.map(([t, k, a]) => `<button data-m="${a}"><span>${a === 'del' ? TRASH + ' ' : ''}${t}</span><small>${k}</small></button>`).join(''); m.hidden = false;
  const box = sdd.getBoundingClientRect(); m.style.left = Math.min(ev.clientX, innerWidth - 220) + 'px'; m.style.top = Math.max(box.top, Math.min(ev.clientY, innerHeight - m.offsetHeight - 8)) + 'px';
};
const picked = () => sd.sel.map(i => copy(els()[i]));
function doAct(a) {
  if (a === 'copy' || a === 'cut') { clip = picked(); if (a === 'cut') remove(); }
  else if (a === 'paste') duplicate(clip); else if (a === 'dup') duplicate(); else if (a === 'del') remove();
  else if (['front', 'back', 'up', 'down'].includes(a)) order(a);
  else if (a === 'all') { sd.sel = els().map((_, i) => i); overlay(); context(); }
  else if (a === 'nofill') { mark(); delete one().fill; delete one().fimg; refresh(); }
  else if (a === 'full') { mark(); Object.assign(one(), { x: 0, y: 0, w: 100, h: 100, rot: 0 }); refresh(); }
  else if (a === 'asbg') { const e = one(); mark(); slide().bgi = e.img; delete slide().bgo; slide().els.splice(sd.sel[0], 1); sd.sel = []; render(); }
  else if (a === 'replace') { const e = one(); pickFile(async f => { const id = await putAsset(f, f.name, 'pres'); await loadMedia(); mark(); e.img = id; delete e.crop; refresh(); }); }
}
$('#sdm').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; $('#sdm').hidden = true; doAct(b.dataset.m); };

// ---- toolbars (buttons must not take the cursor away from the text being edited)
$('#sdctx').onmousedown = ev => { if (ev.target.closest('button')) ev.preventDefault(); };
function textAct(a) {
  const e = one(); if (!e || e.t !== 'box') return;
  if (a === 'painter') { sd.paint = { from: e, run: styleOf(runsSelected()) }; return context(); }
  if (a === 'clear') return style(r => ['b', 'i', 'u', 'st', 'vs', 'sp', 'hl', 'sh', 'up'].forEach(k => delete r[k]));
  if (a === 'sup' || a === 'sub') { const v = a === 'sup' ? 1 : -1, on = runsSelected().vs !== v; style(r => on ? r.vs = v : delete r.vs); }
  else if (a === 'bul' || a === 'num') { const v = a === 'num' ? '#' : '•', first = (e.paras || [])[0] || {}, on = first.bu !== v; paraStyle(p => on ? p.bu = v : delete p.bu); }
  else if (a === 'in' || a === 'out') paraStyle(p => p.ml = Math.max(0, (p.ml || 0) + (a === 'in' ? 24 : -24)));
  else { endEdit(); mark(); if (a === 'noln') delete e.ln; else e.shd = e.shd ? undefined : 1; refresh(); }
  context();
}
function addShape(geom) { if (!editable()) return; const s = slide(), w = ['ellipse', 'star5', 'diamond'].includes(geom) ? r1(30 * s.h / s.w) : 30; add({ t: 'box', x: r1((100 - w) / 2), y: 35, w, h: 30, fill: '#f0b429', va: 'm', geom: geom === 'rect' ? undefined : geom }); }
// places the first two text boxes as a title and body, adding any that are missing; no words are lost
function layout(kind) {
  if (!kind || !editable()) return; endEdit(); mark(); const s = slide();
  const spots = kind === 'title' ? [[10, 28, 80, 24, 'b', .1], [15, 56, 70, 14, 't', .05]] : [[7, 7, 86, 16, 'm', .08], [7, 27, 86, 64, 't', .055]];
  const have = s.els.filter(e => e.paras);
  spots.forEach(([x, y, w, h, va, size], i) => { let b = have[i]; if (!b) { b = newBox(s.w, s.h, newColour()); b.paras[0].runs[0].t = i ? 'Text' : 'Title'; s.els.push(b); } Object.assign(b, { x, y, w, h, va, rot: 0 }); b.paras.forEach(p => p.runs.forEach(r => r.sz = r1(s.h * size))); });
  sd.sel = []; refresh();
}
$('#sdctx').onclick = ev => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.fmt) { toggle(d.fmt); context(); } else if (d.size) { style(r => r.sz = Math.max(4, r1(r.sz + +d.size)), 'size'); $('#sdsz').value = r1(runsSelected().sz || 0); }
  else if (d.al) { paraStyle(p => p.al = d.al); context(); } else if (d.tx) textAct(d.tx);
  else if (d.act === 'new') newSlide(); else if (d.act === 'sdup') slideAct('dup'); else if (d.act === 'sdel') slideAct('del');
  else if (d.act === 'addpic') $('#sdi').click(); else if (d.act === 'addtext') $('#sdt').click();
  else if (d.act) { endEdit(); doAct(d.act); context(); }
};
$('#sdctx').oninput = ev => {
  const t = ev.target;
  if (t.id === 'sdcol') style(r => r.c = t.value, 'colour');
  else if (t.id === 'sdhl') style(r => r.hl = t.value, 'hl');
  else if (t.id === 'sdfill' || t.id === 'sdln' || t.id === 'sdop') { const e = one(); if (!e) return; mark(t.id); if (sd.edit >= 0) endEdit(); if (t.id === 'sdfill') e.fill = t.value; else if (t.id === 'sdln') e.ln = { w: (e.ln && e.ln.w) || 3, c: t.value }; else e.op = t.value / 100; canvas(); thumbNow(); }
};
$('#sdctx').onchange = ev => {
  const t = ev.target, v = t.value;
  if (t.id === 'sdf') { style(r => r.f = v); t.blur(); restore(sd.caret); }
  else if (t.id === 'sdsz') { const x = parseFloat(v); if (x > 0) style(r => r.sz = Math.max(4, Math.min(600, x))); }
  else if (t.id === 'sdsp') style(r => +v ? r.sp = +v : delete r.sp);
  else if (t.id === 'sdva') { mark(); one().va = v; refresh(); }
  else if (t.id === 'sdls') paraStyle(p => { p.ls = +v; delete p.lh; });
  else if (t.id === 'sdshp') { if (v) addShape(v); }
  else if (t.id === 'sdlay') layout(v);
  else if (t.id === 'sdarr' && v) { endEdit(); if (['front', 'back', 'up', 'down'].includes(v)) order(v); else alignTo(v); }
};
$('#sdfoot').onchange = ev => { const k = ev.target.dataset.k, e = one(); if (!k || !e) return; mark(); const v = parseFloat(ev.target.value) || 0; e[k] = k === 'w' || k === 'h' ? Math.max(1, v) : v; refresh(); };
$('#sdun').onclick = () => step(sd.undo, sd.redo); $('#sdre').onclick = () => step(sd.redo, sd.undo);
const editable = () => { if (!slide()) return false; if (!slide().els) { alert('Press “Make this slide editable” first.'); return false; } return true; };
$('#sdt').onclick = () => { if (!editable()) return; add(newBox(slide().w, slide().h, newColour())); startEdit(sd.sel[0]); document.execCommand('selectAll'); };
$$('#sd [data-shape]').forEach(b => b.onclick = () => addShape(b.dataset.shape));
$('#sdi').onclick = () => { if (editable()) pickFile(f => addPicture(f)); };
$('#sdbg').oninput = e => { if (!editable()) return; endEdit(); mark('bg'); slide().bgc = e.target.value; canvas(); thumbNow(); };
$('#sdbgx').onclick = () => { endEdit(); mark(); slide().bgi = null; render(); };
$('#sdfont').onclick = () => $('#sdff').click();
$('#sdff').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await addFonts(f); sd.fonts = await api('/api/fonts'); context(); };
$('#sdok').onclick = done; $('#sdno').onclick = cancel;

// ---- slide strip
const go2 = i => { endEdit(); sd.i = Math.max(0, Math.min(i, sd.slides.length - 1)); sd.sel = []; render(); const t = $('.sdth.on'); t && t.scrollIntoView({ block: 'nearest' }); };
function newSlide() { endEdit(); mark(); const s = blankSlide(), p = slide(); if (p && p.els) Object.assign(s, { w: p.w, h: p.h, bgc: p.bgc, bgi: p.bgi, bgo: p.bgo }); s.els = []; sd.slides.splice(sd.i + 1, 0, s); go2(sd.i + 1); }
function slideAct(a) { endEdit(); mark(); if (a === 'dup') { sd.slides.splice(sd.i + 1, 0, copy(slide())); go2(sd.i + 1); } else { sd.slides.splice(sd.i, 1); go2(sd.i); } }
$('#sdstrip').onclick = ev => { if (ev.target.id === 'sdadd') return newSlide(); const t = ev.target.closest('.sdth'); if (t) go2(+t.dataset.n); };
$('#sdstrip').oncontextmenu = ev => { const t = ev.target.closest('.sdth'); if (!t) return; ev.preventDefault(); go2(+t.dataset.n); const m = $('#sdm'); m.innerHTML = `<button data-m="s-new">New slide</button><button data-m="s-dup">Duplicate slide</button><button data-m="s-del"><span>${TRASH} Delete slide</span></button>`; m.hidden = false; m.style.left = ev.clientX + 'px'; m.style.top = Math.min(ev.clientY, innerHeight - 130) + 'px'; };
$('#sdm').addEventListener('click', ev => { const a = ev.target.closest('button') && ev.target.closest('button').dataset.m; if (a === 's-new') newSlide(); else if (a === 's-dup') slideAct('dup'); else if (a === 's-del') slideAct('del'); });
let dragN = null;
$('#sdstrip').ondragstart = ev => { dragN = +ev.target.closest('.sdth').dataset.n; };
$('#sdstrip').ondragover = ev => ev.preventDefault();
$('#sdstrip').ondrop = ev => { ev.preventDefault(); const t = ev.target.closest('.sdth'); if (!t || dragN == null) return; endEdit(); mark(); const to = +t.dataset.n, [s] = sd.slides.splice(dragN, 1); sd.slides.splice(to, 0, s); dragN = null; go2(to); };

// ---- keyboard and clipboard
// only real text fields swallow shortcuts; a menu or slider that was just used must not
const typingInBar = () => { const a = document.activeElement; return a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|number|search)$/.test(a.type)); };
sdd.addEventListener('change', ev => { if (ev.target.matches('select,input[type=range],input[type=checkbox],input[type=color]')) ev.target.blur(); });
let slideClip = null, vTimer = 0;
function pasteOwn() { if (!slideClip) return duplicate(clip); endEdit(); mark(); sd.slides.splice(sd.i + 1, 0, copy(slideClip)); go2(sd.i + 1); }
document.addEventListener('keydown', ev => {   // on document: after a click on the canvas the focus is often on <body>
  if (!sdd.open) return;
  const k = ev.key.toLowerCase(), cmd = ev.metaKey || ev.ctrlKey;
  if (k === 'escape') { ev.preventDefault(); if (!$('#sdm').hidden) $('#sdm').hidden = true; else if (typingInBar()) document.activeElement.blur(); else if (sd.edit >= 0) { endEdit(); overlay(); } else if (sd.sel.length) { sd.sel = []; overlay(); context(); } else cancel(); return; }
  if (typingInBar()) { if (k === 'enter') { ev.preventDefault(); document.activeElement.blur(); } return; }
  if (cmd && k === 'z') { ev.preventDefault(); return ev.shiftKey ? step(sd.redo, sd.undo) : step(sd.undo, sd.redo); }
  if (cmd && k === 'y') { ev.preventDefault(); return step(sd.redo, sd.undo); }
  if (cmd && 'biu'.includes(k) && k.length === 1) { ev.preventDefault(); return toggle(k); }
  if (sd.edit >= 0) return;
  if (cmd && (k === 'c' || k === 'x')) {   // with nothing selected, the whole slide
    ev.preventDefault(); if (!slide()) return;
    if (sd.sel.length) { clip = picked(); slideClip = null; if (k === 'x') remove(); }
    else { slideClip = copy(slide()); if (k === 'x' && sd.slides.length > 1) slideAct('del'); }
    navigator.clipboard && navigator.clipboard.writeText(slideClip ? 'lamp-slide' : 'lamp-els:' + JSON.stringify(clip)).catch(() => {});
    return context();
  }
  if (cmd && k === 'v') { clearTimeout(vTimer); vTimer = setTimeout(pasteOwn, 150); return; }   // a system paste, if one arrives, takes over
  if (cmd && k === 'd') { ev.preventDefault(); duplicate(); }
  else if (cmd && k === 'a') { ev.preventDefault(); doAct('all'); }
  else if (cmd && (k === ']' || k === '[')) { ev.preventDefault(); order(k === ']' ? 'up' : 'down'); }
  else if (k === 'delete' || k === 'backspace') { ev.preventDefault(); remove(); }
  else if (k === 'enter' && one() && one().t === 'box') { ev.preventDefault(); startEdit(sd.sel[0]); }
  else if (k === 'tab' && els().length) { ev.preventDefault(); sd.sel = [((sd.sel[0] == null ? -1 : sd.sel[0]) + (ev.shiftKey ? els().length - 1 : 1)) % els().length]; overlay(); context(); }
  else if (k.startsWith('arrow') && sd.sel.length) { ev.preventDefault(); mark('nudge'); const n = ev.shiftKey ? 2 : .2; sd.sel.forEach(i => { const e = els()[i]; if (k === 'arrowleft') e.x = r1(e.x - n); if (k === 'arrowright') e.x = r1(e.x + n); if (k === 'arrowup') e.y = r1(e.y - n); if (k === 'arrowdown') e.y = r1(e.y + n); place(i); }); overlay(); context(); thumbNow(); }
  else if (k === 'pagedown' || k === 'arrowdown') { ev.preventDefault(); go2(sd.i + 1); }
  else if (k === 'pageup' || k === 'arrowup') { ev.preventDefault(); go2(sd.i - 1); }
});
sdd.addEventListener('cancel', ev => ev.preventDefault());
const copyOut = (ev, cut) => { if (!sdd.open || sd.edit >= 0 || typingInBar() || !sd.sel.length) return; ev.preventDefault(); clip = picked(); ev.clipboardData.setData('text/plain', 'lamp-els:' + JSON.stringify(clip)); if (cut) remove(); };
document.addEventListener('copy', ev => copyOut(ev)); document.addEventListener('cut', ev => copyOut(ev, true));
document.addEventListener('paste', ev => {
  if (!sdd.open || typingInBar()) return;
  const text = ev.clipboardData.getData('text/plain'), file = [...ev.clipboardData.files].find(f => f.type.startsWith('image/'));
  if (!text && !file && sd.edit < 0) return;   // nothing on the system clipboard: our own copy is pasted
  clearTimeout(vTimer);
  if (sd.edit >= 0) { ev.preventDefault(); if (text && !text.startsWith('lamp-els:')) document.execCommand('insertText', false, text); return; }
  if (text === 'lamp-slide' && slideClip) { ev.preventDefault(); return pasteOwn(); }
  if (!slide() || !slide().els) return; ev.preventDefault();
  if (text.startsWith('lamp-els:')) try { duplicate(JSON.parse(text.slice(9))); } catch {}
  else if (file) addPicture(file);
  else if (text.trim()) { const b = newBox(slide().w, slide().h, newColour()), r = b.paras[0].runs[0]; b.paras = text.split(/\r?\n/).map(t => ({ al: 'c', runs: [{ ...r, t }] })); add(b); }
});

// ---- ribbon tabs, zoom, transitions and animations (layout after DeckCraft, MIT; see THIRD-PARTY.md)
let playing = 0;
function stopPlay() { if (!playing) return; playing = 0; $('#sdwrap').classList.remove('play'); $$('#sdwrap > .ghost').forEach(g => g.remove()); }
function sdTab(t) { sd.tab = t; $$('#sdtabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); $$('#sd [data-pane]').forEach(p => p.hidden = p.dataset.pane !== t); if (slide()) overlay(); }
$('#sdtabs').onclick = ev => { const t = ev.target.dataset.tab; if (t) sdTab(t); };
$$('#sd [data-pane="ins"] button:not(#sdfont)').forEach(b => b.addEventListener('click', () => sdTab('home')));
$('#sdzoom').oninput = ev => { sd.zoom = ev.target.value / 100; fit(); };
$('#sdbgall').onclick = () => { if (!editable()) return; endEdit(); mark(); const { bgc, bgi, bgo } = slide(); sd.slides.forEach(s => { if (s.els) Object.assign(s, { bgc, bgi, bgo }); }); render(); };
$('#sdtr').onchange = ev => { if (!slide()) return; mark(); slide().tr = ev.target.value; thumbNow(); };
$('#sdtrd').onchange = ev => { if (!slide()) return; mark(); slide().trd = Math.max(.1, Math.min(5, +ev.target.value || .7)); };
$('#sdtrall').onclick = () => { if (!slide()) return; mark(); const { tr, trd } = slide(); sd.slides.forEach(s => Object.assign(s, { tr, trd })); strip(); };
$('#sdtrplay').onclick = () => {
  if (!slide()) return; endEdit(); canvas(); const layer = $('#sdc'), prev = sd.slides[sd.i - 1];
  layer.innerHTML = prev && prev.els ? Chords.richBox(prev, idFile(), prev.w / prev.h) : '';
  const old = Chords.ghost(layer); canvas(); playing = 1; $('#sdwrap').classList.add('play');
  const sec = slide().trd || .7; Chords.animate(old, layer, Chords.trans(slide(), pe) || 'fade', sec); setTimeout(stopPlay, sec * 1000 + 50);
};
$('#sdfx').innerHTML = [['appear', 'Appear'], ['fade', 'Fade'], ['fly', 'Fly in'], ['wipe', 'Wipe'], ['zoom', 'Zoom'], ['up', 'Float up']].map(([v, t]) => `<button data-fx="${v}">${t}</button> `).join('');
// "Points on click" becomes ordinary animations before they are edited
const unrv = () => { if (!slide().rv) return; sd.slides[sd.i] = copy(Chords.reveal(slide())); delete sd.slides[sd.i].rv; };
function renum() { const all = els().flatMap(e => e.an || []), ks = [...new Set(all.map(a => a.k).filter(k => k > 0))].sort((a, b) => a - b); all.forEach(a => { if (a.k > 0) a.k = ks.indexOf(a.k) + 1; }); }
$('#sdfx').onclick = ev => {
  const fx = ev.target.dataset.fx; if (!fx || !editable()) return; if (!sd.sel.length) return alert('Click a text box, shape or picture first.');
  endEdit(); if (!sd.sel.length) return; mark(); unrv(); let k = Chords.steps(slide());
  const next = () => $('#sdawith').checked ? k : ++k, d = fx === 'appear' ? 0 : .5;
  sd.sel.forEach(i => { const e = els()[i];
    e.an = $('#sdaline').checked && e.paras && e.paras.length > 1 ? e.paras.map((p, n) => p.runs.some(r => r.t.trim()) ? { k: next(), fx, d, p: [n, n] } : null).filter(Boolean) : [{ k: next(), fx, d }]; });
  renum(); canvas(); thumbNow();
};
$('#sdanx').onclick = () => { if (!editable()) return; endEdit(); mark(); unrv(); (sd.sel.length ? sd.sel.map(i => els()[i]) : els()).forEach(e => delete e.an); renum(); canvas(); thumbNow(); };
$('#sdanplay').onclick = () => {
  if (!editable()) return; endEdit(); canvas(); const s = slide(), n = Chords.steps(s), tok = playing = Date.now(); $('#sdwrap').classList.add('play');
  const go = k => { if (playing !== tok) return; if (k > n) return canvas(); Chords.build($('#sdc'), s, k, true); setTimeout(() => go(k + 1), 900); }; go(0);
};
sdd.addEventListener('close', stopPlay);

// ---- themes and the View tab
const THEMES = [['Midnight', '#101828', '#ffffff'], ['Daylight', '#ffffff', '#111111'], ['Wine', '#3b0d18', '#fdf2e9'], ['Forest', '#0f2e22', '#eef7ee'], ['Sunrise', 'linear-gradient(135deg,#ea580c,#6d28d9)', '#ffffff']];
$('#sdthemes').innerHTML = THEMES.map(([n, b, c], i) => `<button data-th="${i}" style="background:${b};color:${c}">${n}</button> `).join('');
$('#sdthemes').onclick = ev => { const th = THEMES[ev.target.dataset.th]; if (!th || !editable()) return; endEdit(); mark(); sd.slides.forEach(s => { if (!s.els) return; s.bgc = th[1]; s.bgi = null; s.els.forEach(e => (e.paras || []).forEach(p => p.runs.forEach(r => r.c = th[2]))); }); render(); };
$('#sdsort').onclick = () => { endEdit(); $('#sdsort').classList.toggle('on', $('#sdmain').classList.toggle('sorter')); };
$('#sdstrip').ondblclick = () => { $('#sdmain').classList.remove('sorter'); $('#sdsort').classList.remove('on'); };
$('#sdgrid').onclick = () => $('#sdgrid').classList.toggle('on', $('#sdwrap').classList.toggle('grid'));
$('#sdnotes').onclick = () => $('#sdnotes').classList.toggle('on', !($('#sdnote').hidden = !$('#sdnote').hidden));
$('#sdnote').oninput = ev => { if (!slide()) return; mark('note'); slide().note = ev.target.value; };
