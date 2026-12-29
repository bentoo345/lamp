// The Listen button over Live. LAMP hears the words through the microphone (listen.js), works out where the service is (follow.js) and suggests it here.
// It moves by itself only within what is live, and only if "Move slides by itself" is ticked. Whatever the operator presses always wins: it then waits five seconds.
window.Listen = (() => {
  const btn = $('#lis'), box = $('#lisb'), said = $('#lis_t'), sug = $('#lis_s'), dot = $('#lis_d'), auto = $('#lis_a'), f = Follow.make(), memo = new WeakMap();
  let st = { can: false, on: false }, tip = null, tipAt = 0, key = '', mine = '', hold = 0, passed = '', loud = 0, readyAt = 0, words = '', busy = false, half = '', halfAt = 0;
  const post = b => api('/api/listen', { method: 'POST', body: JSON.stringify(b) });
  // the words of every slide of a song or presentation
  const textOf = x => { if (!memo.has(x) || memo.get(x).n !== Chords.lps) memo.set(x, { n: Chords.lps, t: SL(x).map(s => kind(x) === 'song' ? s.only ? Chords.said(s).map(l => l.t).join('\n') : s.lines.map(Chords.plain).join('\n') : (s.text || (s.els && Chords.richText(s)) || '').replace(/\d+/g, ' ')) }); return memo.get(x).t; };
  const live = () => cur && !cur.timer && ['song', 'pres'].includes(kind(cur)) ? textOf(cur) : [];
  const others = () => svc.map((s, n) => { const x = svcT(s) === 'song' && n !== svcIdx() && itemX(s); return x && !(cur && kind(cur) === 'song' && cur.id === x.id) ? { n, title: s.title, slides: textOf(x) } : null; }).filter(Boolean);
  const where = () => (cur ? kind(cur) + cur.id + (cur.part || '') : '') + ':' + idx + ':' + Chords.lps;
  const WHY = { mic: 'LAMP may not use the microphone. Allow it in System Settings › Privacy & Security › Microphone, then press Listen again.', device: 'Listening stopped: no microphone was found, or it was unplugged.', old: 'This Mac cannot recognise speech by itself. It needs macOS 26 and an Apple chip.', language: 'This Mac has no English speech recognition.' };

  function draw() {
    const on = st.can && st.on, sl = tip && (tip.kind === 'slide' ? SL(cur)[tip.i] : null); btn.hidden = !st.can; box.hidden = !on; btn.classList.toggle('on', !!on); btn.setAttribute('aria-pressed', !!on); btn.textContent = I18N.t(on ? 'Listening' : 'Listen');
    if (!on) return;
    said.textContent = words || I18N.t(st.why === 'getting' ? 'Fetching Apple’s speech file…' : !st.ready ? 'Starting…' : Date.now() - Math.max(loud, readyAt) > 8000 ? 'No sound from the microphone' : 'Listening for words…');
    sug.disabled = !tip; sug.classList.toggle('on', !!tip);
    sug.textContent = !tip ? I18N.t('Suggestions appear here') : tip.kind === 'ref' ? tip.ref : tip.kind === 'item' ? tip.title : ((sl && sl.name ? sl.name + ' · ' : '') + (live()[tip.i] || '').split('\n')[0]).slice(0, 80);
  }
  const drop = () => { tip = null; };
  function slide(i) { mine = (cur ? kind(cur) + cur.id + (cur.part || '') : '') + ':' + i + ':' + Chords.lps; go({ slide: i, step: 0, blank: false }); }
  async function press() {
    const t = tip; if (!t || busy) return; busy = true; drop();
    try {
      if (t.kind === 'slide') slide(t.i); else if (t.kind === 'item') { f.clear(); if (svc[t.n] && svc[t.n].title === t.title) goItem(t.n, t.i); }
      else { passed = t.ref; f.clear(); const p = await Doer.passage(t.ref); if (p.bad) { const n = [...p.bad.names]; toast(I18N.t(p.bad.text).replace(/\{\}/g, () => n.shift()), 1); } else go({ presId: p.item.id, blank: false }); }
    } finally { busy = false; draw(); }
  }
  function look() {
    if (busy) return; const r = f.look({ slides: live(), at: idx, others: others(), refs: bb.vers.length ? Commands.refs : null });
    if (r && r.kind === 'ref' && (r.ref === passed || cur && ttl(cur).startsWith(r.ref))) { if (tip && tip.kind === 'ref') drop(); return; }
    if (r && r.kind === 'ref' && !(tip && tip.ref === r.ref)) {   // "8:2" may still become "8:28"
      if (r.ref !== half) { half = r.ref; halfAt = Date.now(); setTimeout(() => { if (st.on) { look(); draw(); } }, 720); }
      if (Date.now() - halfAt < 700) return;
    }
    if (r && r.kind === 'slide' && r.sure && auto.checked && !blank && !clr && Date.now() > hold && (kind(cur) === 'song' || cur.bible)) { drop(); f.moved(); return slide(r.i); }
    if (r) { tip = r; tipAt = Date.now(); } else if (tip && Date.now() - tipAt > (tip.kind === 'slide' ? 5000 : 25000)) drop();
  }
  // names and lines to expect, so that they are heard better
  let told = ''; const expect = () => { if (!st.ready) return; const l = [...svc.map(s => s.title), ...live().flatMap(t => t.split('\n'))].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 100), k = l.join('|'); if (k !== told) { told = k; post({ words: l }); } };
  function set(s) { const was = st; st = s; if (s.ready && !was.ready) { readyAt = Date.now(); told = ''; expect(); } if (!s.on) { words = ''; drop(); f.clear(); } if (was.on && !s.on && s.why) stopped(s.why); draw(); }
  async function stopped(why) {
    if (why === 'language:get') { if (await askYesNo('Get Apple’s speech file for English?\n\nmacOS downloads it from Apple, once. After that, listening works without the internet.')) set(await post({ on: true, get: true })); return; }
    toast(WHY[why.split(':')[0]] || WHY.device, 1);
  }
  btn.onclick = once(async () => { if (!bb.vers.length) await bStatus(); set(await post({ on: !st.on })); });
  sug.onclick = press; auto.checked = localStorage.glisa === '1'; auto.onchange = () => { localStorage.glisa = auto.checked ? '1' : '0'; };
  setInterval(() => { if (!st.on) return; if (document.documentElement.dataset.view === 'simple') return post({ on: false }).then(set); if (tip && Date.now() - tipAt > (tip.kind === 'slide' ? 5000 : 25000)) drop(); draw(); }, 1000);   // Simple has no place to show it, so it does not listen unseen
  api('/api/listen').then(s => { st = s; if (s.ready) { readyAt = Date.now(); expect(); } draw(); }).catch(() => {});
  return {
    heard(m) {
      if (m.state) return set(m.state); if (!st.on) return;
      if (m.level !== undefined) { if (m.level > .002) loud = Date.now(); dot.style.opacity = Math.min(1, .25 + m.level * 12); return; }
      f.hear(m.t, m.f); words = f.tail(5); look(); draw();
    },
    state() {   // something is live, or another slide is
      const k = where(); if (k === key) return; key = k; f.moved(); if (tip && tip.kind !== 'ref') drop(); if (k !== mine) hold = Date.now() + 5000; mine = ''; if (st.on) { expect(); draw(); }
    },
    turn: on => post({ on }).then(s => { set(s); return s; }), get can() { return st.can; },
  };
})();
