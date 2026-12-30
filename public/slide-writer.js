// "Write with AI…" under Presentations, + New: notes or a subject become slides, which open in the slide editor as ordinary text boxes. The words come from the AI that is set up (localllm.js, slides); the design is made here, so it costs no space and works offline.
(() => {
  const d = $('#awd'), LOOKS = {   // background, title, text, accent
    night: ['linear-gradient(135deg,#0f172a,#1e3a5f)', '#ffffff', '#dbe7f5', '#f0a93b'], paper: ['#faf7f0', '#2b2118', '#4a3f35', '#b8740d'], dawn: ['linear-gradient(135deg,#3b1d4e,#b4513e)', '#ffffff', '#fdeee4', '#ffd28a'], plain: ['#000000', '#ffffff', '#e8e8e8', '#7aa7ff'] };
  let look = LOOKS[localStorage.gswl] ? localStorage.gswl : 'night';
  const box = (x, y, w, h, va, paras) => ({ t: 'box', x, y, w, h, va, ins: [0, 0, 0, 0], paras }), line = (t, sz, c, o = {}) => ({ al: o.al || 'l', ...(o.bu ? { bu: '•', ml: 26, ind: -26 } : {}), sb: o.sb || 0, runs: [{ t, sz, c, f: 'Arial', ...(o.b ? { b: 1 } : {}) }] });
  const size = (t, big, room) => Math.max(24, Math.min(big, Math.floor(big * Math.sqrt(room / Math.max(room, [...t].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0))))));   // long titles are smaller; Chinese letters are twice as wide
  function design(s, i, k) {
    const [bgc, tc, pc, ac] = LOOKS[k], pts = s.points, first = !i && pts.length < 2, bar = (x, y, w) => ({ ...box(x, y, w, 1.1, 'm', []), fill: ac });
    const els = first || !pts.length ? [box(10, 26, 80, 28, 'b', [line(s.title, size(s.title, 60, 30), tc, { al: 'c', b: 1 })]), bar(44, 58, 12), ...(pts.length ? [box(12, 63, 76, 18, 't', [line(pts[0], 28, pc, { al: 'c' })])] : [])]
      : [box(8, 9, 84, 17, 'b', [line(s.title, size(s.title, 44, 36), tc, { b: 1 })]), bar(8, 28.5, 9), box(8, 35, 84, 55, 't', pts.map((p, j) => line(p, pts.length > 3 ? 29 : pts.length > 2 ? 34 : 38, pc, { bu: pts.length > 1, sb: j ? 14 : 0 })))];
    return { text: [s.title, ...pts].join('\n'), img: null, bg: null, w: 960, h: 540, bgc, els };
  }
  const looks = () => { $('#aw_k').innerHTML = Object.entries(LOOKS).map(([k, [bg, t, , a]]) => `<button data-k="${k}" class="${k === look ? 'on' : ''}" aria-pressed="${k === look}" aria-label="${{ night: 'Night', paper: 'Paper', dawn: 'Dawn', plain: 'Black' }[k]}" style="background:${bg};color:${t}"><b>Aa</b><i style="background:${a}"></i></button>`).join(''); };
  $('#aw_k').onclick = e => { const b = e.target.closest('button'); if (b) { look = localStorage.gswl = b.dataset.k; looks(); } };
  async function open() { looks(); $('#aw_m').textContent = ''; d.showModal(); $('#aw_t').focus(); const l = await api('/api/songs/like?q=x').catch(() => ({})); if (!l.ai) $('#aw_m').textContent = I18N.t('First set up AI in Settings, AI.'); }
  $('#aw_x').onclick = () => d.close();
  $('#aw_go').onclick = once(async () => {
    const notes = $('#aw_t').value.trim(), b = $('#aw_go'); if (!notes) return $('#aw_t').focus(); b.disabled = true; let n = 0; const t = setInterval(() => { $('#aw_m').textContent = I18N.t('Writing…') + ' ' + ++n + ' s'; }, 1000); $('#aw_m').textContent = I18N.t('Writing…');
    try {
      const r = await api('/api/pres/write', { method: 'POST', body: JSON.stringify({ notes, n: +$('#aw_n').value }) }); clearInterval(t); if (!d.open) return; if (r.error) { $('#aw_m').textContent = I18N.t(r.error); return; }
      const title = (r.slides[0].title || notes.split('\n')[0]).slice(0, 80), s = await api('/api/pres', { method: 'POST', body: JSON.stringify({ title, bg: null, slides: r.slides.map((x, i) => design(x, i, look)) }) });
      d.close(); $('#aw_t').value = ''; await loadPres(); await editPres(s.id); toast(I18N.t('Written by AI: check the facts before you use it.'));
    } catch (e) { $('#aw_m').textContent = String(e.message || e); } finally { clearInterval(t); b.disabled = false; }
  });
  window.SlideWriter = { open, design, looks: Object.keys(LOOKS) };
})();
