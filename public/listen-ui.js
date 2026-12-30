// The AI control and Subtitles buttons over Live. LAMP hears the words through the microphone (listen.js). AI control does what somebody asks for (spoken.js: "can we do Still Waters", "add this song") and works out where the service is (follow.js) and goes there, or suggests it here;
// subtitles are sent to the screens by the server (server/subs.js). It acts by itself only within what is live and on a plain request, unless "Act by itself" is not ticked. Whatever the operator presses always wins: it then waits five seconds, except for "next slide".
window.Listen = (() => {
  const btn = $('#lis'), subB = $('#lic'), other = $('#lis_2'), box = $('#lisb'), said = $('#lis_t'), sug = $('#lis_s'), dot = $('#lis_d'), auto = $('#lis_a'), f = Follow.make(), memo = new WeakMap();
  let st = { can: false, on: false }, tip = null, tipAt = 0, key = '', mine = '', hold = 0, passed = '', shows = [], loud = 0, readyAt = 0, words = '', busy = false, half = '', halfAt = 0, wait = '', waitAt = 0, askedAt = 0, askedDir = 0, seen = {}, seenOf = null, left = 0, wish = {}, lib = null, libAt = 0, did = '', didAt = 0, undo = null, undoAt = 0, sayT = 0, talkAt = 0, thinking = false, noAI = false, agreed = '';
  const post = b => api('/api/listen', { method: 'POST', body: JSON.stringify(b) });
  // the words of every slide of a song or presentation
  const textOf = x => { if (!memo.has(x) || memo.get(x).n !== Chords.lps) memo.set(x, { n: Chords.lps, t: SL(x).map(s => kind(x) === 'song' ? s.only ? Chords.said(s).map(l => l.t).join('\n') : s.lines.map(Chords.plain).join('\n') : (s.text || (s.els && Chords.richText(s)) || '').replace(/\d+/g, ' ')).map((t, i) => [t, kind(x) === 'pres' && !x.bible && (seen[x.id] || [])[i]].filter(Boolean).join('\n')) }); return memo.get(x).t; };
  const live = () => cur && !cur.timer && ['song', 'pres'].includes(kind(cur)) ? textOf(cur) : [];
  const others = () => svc.map((s, n) => { const x = svcT(s) === 'song' && n !== svcIdx() && itemX(s); return x && !(cur && kind(cur) === 'song' && cur.id === x.id) ? { n, title: s.title, slides: textOf(x) } : null; }).filter(Boolean);
  const where = () => (cur ? kind(cur) + cur.id + (cur.part || '') : '') + ':' + idx + ':' + Chords.lps;
  const WHY = { mic: 'LAMP may not use the microphone. Allow it in System Settings › Privacy & Security › Microphone, then press Listen again.', device: 'Listening stopped: no microphone was found, or it was unplugged.', old: 'This Mac cannot recognise speech by itself. It needs macOS 26 and an Apple chip.', language: 'This Mac cannot recognise that language.' };
  // slides that are pictures (a PDF, Canva, photos): their words are read once by this Mac
  async function readPics() {
    const x = cur; if (!st.follow || !x || kind(x) !== 'pres' || x.bible || x.timer || seenOf === x.id) return; const id = seenOf = x.id;
    for (let k = 0, was = -1; k < 400 && seenOf === id && st.follow; k++) {   // the words come in while the pictures are read
      const r = await api('/api/listen/read?pres=' + id + '&at=' + idx).catch(() => null); if (!r || seenOf !== id) return; left = r.left; if (r.l.some(Boolean)) seen[id] = r.l; if (r.left !== was && cur && cur.id === id) { was = r.left; memo.delete(cur); expect(); draw(); } if (!r.left) return; await new Promise(ok => setTimeout(ok, 1500));
    }
  }

  function draw() {
    const on = st.can && st.on, sl = tip && (tip.kind === 'slide' ? SL(cur)[tip.i] : null); box.hidden = !on; for (const [b, v] of [[btn, on && st.follow], [subB, on && st.subs]]) { b.hidden = !st.can; b.classList.toggle('on', !!v); b.setAttribute('aria-pressed', !!v); } $('#lis_u').hidden = sug.hidden = !st.follow; const second = tip && (tip.alt || tip.some && tip.some[1] && tip.some[1].title); other.hidden = !(st.follow && second); other.textContent = second || '';
    if (!on) return;
    said.textContent = st.why === 'slow' ? I18N.t('This computer cannot keep up. In Settings, AI, use Small instead of Best.') : words || I18N.t(st.why === 'getting' ? 'Fetching Apple’s speech file…' : !st.ready ? 'Starting…' : Date.now() - Math.max(loud, readyAt) > 8000 ? 'No sound from the microphone' : 'Listening for words…');
    const back = !tip && undo && Date.now() - undoAt < 12000; sug.disabled = !tip && !back; sug.classList.toggle('on', !!tip);
    sug.textContent = back ? I18N.t('Undo') + ': ' + undo.t : !tip ? left ? I18N.t('Reading the words on the slides… {}').replace('{}', left) : I18N.t(auto.checked ? 'Follows what is said. Suggestions appear here' : 'Suggestions appear here') : tip.kind === 'ref' ? I18N.t('Show') + ' ' + tip.ref : tip.kind === 'wish' ? I18N.t(tip.do === 'add' ? 'Add “{}”' : 'Show “{}”').replace('{}', () => tip.x.title) : tip.kind === 'item' ? tip.title : ((sl && sl.name ? sl.name + ' · ' : '') + (live()[tip.i] || '').split('\n')[0]).slice(0, 80);
  }
  let heardRaw = '', lastRaw = ''; const heardAs = ref => new RegExp('\\b' + ref.replace(/^.* (\d+):(\d+).*$/, '$1$2') + '\\b').test(heardRaw);   // was it one number, such as 118?
  const drop = () => { tip = null; };
  function slide(i) { mine = (cur ? kind(cur) + cur.id + (cur.part || '') : '') + ':' + i + ':' + Chords.lps; go({ slide: i, step: 0, blank: false }); }
  // "next slide" does what the Next button does, animation clicks first; at the end of the slides it does nothing
  const more = d => d > 0 ? idx < SL(cur).length - 1 || lvStep < clicks(cur, idx) : idx > 0 || lvStep > 0;
  function step(d) { askedAt = Date.now(); askedDir = d; drop(); f.moved(); if (!more(d)) return; const to = d > 0 ? lvStep < clicks(cur, idx) ? idx : idx + 1 : lvStep > 0 && clicks(cur, idx) ? idx : idx - 1; mine = (cur ? kind(cur) + cur.id + (cur.part || '') : '') + ':' + to + ':' + Chords.lps; d > 0 ? next() : prev(); }
  // ---- what is asked for aloud: a song by its name, "this song" (the one in the preview), the next song, a black screen
  const listed = async () => { if (!lib || Date.now() - libAt > 20000) { lib = await Doer.library(); libAt = Date.now(); } const inSvc = new Set(svc.filter(s => svcT(s) === 'song').map(s => s.id)); return [...lib.songs.map(x => ({ title: x.title, id: x.id, k: 'song', here: inSvc.has(x.id) })).sort((a, b) => b.here - a.here), ...lib.pres.filter(x => !x.bible).map(x => ({ title: x.title, id: x.id, k: 'pres' }))]; };
  async function doWish(w, x) {
    did = w.do + (x ? x.k + x.id : ''); didAt = Date.now(); clearTimeout(sayT); drop(); f.clear(); said1 = ''; busy = true;
    try {
      if (w.do === 'next' || w.do === 'back') { const songsAt = svc.map((s, i) => svcT(s) === 'song' ? i : -1).filter(i => i >= 0), at = svcIdx(), i = w.do === 'next' ? songsAt.find(i => i > at) : songsAt.filter(i => i < at).pop(); if (i === undefined) return toast(I18N.t(w.do === 'next' ? 'There is no song after this in the service.' : 'There is no song before this in the service.')); const s = svc[i]; w = { do: 'show' }; x = { title: s.title, n: i }; }
      const was = { cur, idx, at: svcAt, n: svc.length }, r = w.do === 'add' ? await Doer.run([{ do: 'add', items: [{ name: x.title, id: x.id, kind: x.k }], ...(w.later && svcIdx() >= 0 ? { after: { name: svc[svcIdx()].title } } : {}) }]) : null;
      if (w.do === 'add') { const l = r.lines[0]; toast(Doer.say(l), l.ok === false); if (l.ok && r.undo) { undo = { t: x.title, f: r.undo }; undoAt = Date.now(); } return; }
      const n = x.n !== undefined ? x.n : svc.findIndex(s => svcT(s) === x.k && s.id === x.id); hold = 0; if (n >= 0) goItem(n, 0); else go({ [x.k === 'pres' ? 'presId' : 'songId']: x.id, blank: false });
      toast(I18N.t('“{}” is live.').replace('{}', () => x.title)); if (was.cur) { undo = { t: x.title, f: async () => { if (was.at >= 0 && svc.length === was.n) goItem(was.at, was.idx); else go({ [kind(was.cur) === 'song' ? 'songId' : kind(was.cur) === 'pres' ? 'presId' : 'mediaId']: was.cur.id, slide: was.idx, blank: false }); } }; undoAt = Date.now(); }
    } finally { busy = false; draw(); }
  }
  let said1 = '';
  // a sentence is over (or the speaker paused). While a song is being sung, words that are in it are not a request
  async function request(t) {
    t = String(t || '').trim(); if (!st.follow || busy || !t || blankAsked(t)) return; const r = Spoken.read(t); if (!r || !r.verb && !r.it && r.do !== 'next' && r.do !== 'back') return;
    if (cur && kind(cur) === 'song') { const T = Follow.split(t), g = Follow.fit(T, Follow.split(live().join(' '))); if (T.length > 2 && g.n >= T.length * .8) return; }
    const w = Spoken.wish(t, r.q ? await listed() : []); if (!w) return; let x = w.hit;
    if (w.it) { x = pv && ['song', 'pres'].includes(kind(pv)) && !pv.bible ? { title: ttl(pv), id: pv.id, k: kind(pv) } : null; if (!x) return void (w.sure && toast(I18N.t('Click a song first, so that LAMP knows which one you mean.'))); }
    if (w.do === 'show' && x && cur && kind(cur) === x.k && cur.id === x.id && !blank) return; if (x && did === w.do + x.k + x.id && Date.now() - didAt < 6000 || !x && !w.some && Date.now() - didAt < 3000 && did === w.do) return;
    if (w.sure && auto.checked) return doWish(w, x); if (!x && !w.some) return; tip = { kind: 'wish', do: w.do, later: w.later, x: x || w.some[0], some: x ? null : w.some }; tipAt = Date.now(); draw();
  }
  // "black screen", "clear the screen", "show the words": short and said on their own
  function blankAsked(t) {
    const s = Spoken.tidy(t).replace(/^(?:(?:can|could|you|we|please|lets|let us|lamp) )+/, '').replace(/ (?:please|now|can)$/, ''), to = /^(?:go )?(?:black ?(?:out)?(?: the)?(?: screens?)?|blackout|screens? (?:to )?black|make it black)$/.test(s) ? 'black' : /^(?:clear|hide|remove)(?: the)? (?:screens?|words|lyrics)$/.test(s) ? 'clear' : /^(?:show|bring back|put back)(?: the)? (?:words|lyrics|slides?|screens?)(?: again)?$/.test(s) ? 'show' : '';
    if (!to || !auto.checked || did === to && Date.now() - didAt < 4000) return !!to; did = to; didAt = Date.now(); setMode(to); return true;
  }
  // somebody speaks about the next slide without its words: this Mac's own AI is asked, one question at a time
  async function ahead() {
    if (thinking || noAI || !auto.checked || blank || clr || !cur || kind(cur) !== 'pres' || cur.bible || cur.timer || idx >= SL(cur).length - 1 || Date.now() < hold || Date.now() - talkAt < 2500) return; const said = f.since(agreed === where() ? 24 : 45), l = live(); if (said.split(/\s+/).length < 9 || !l[idx + 1]) return;
    thinking = true; talkAt = Date.now(); const k = where(); const r = await api('/api/listen/ahead', { method: 'POST', body: JSON.stringify({ now: l[idx], next: l[idx + 1], said }) }).catch(() => null); thinking = false; if (!r) return; if (r.no) { noAI = true; return; }
    if (k !== where() || !st.follow) return; if (!r.next) { agreed = ''; return; }
    if (agreed === k && Date.now() > hold && auto.checked && !blank && !clr) { agreed = ''; drop(); f.moved(); slide(idx + 1); } else if (!tip) { agreed = k; tip = { kind: 'slide', i: idx + 1 }; tipAt = Date.now() + 6000; }   // one sentence suggests it, a second one moves
    draw();
  }
  async function press(alt) {
    if (!tip && undo && Date.now() - undoAt < 12000 && !busy) { const u = undo; undo = null; await u.f(); did = ''; return draw(); }
    const t = tip && alt === true ? { ...tip, ref: tip.alt } : tip; if (!t || busy) return; if (t.kind === 'wish') return doWish(t, alt === true ? t.some[1] : t.x); busy = true; drop();
    try {
      if (t.dir) step(t.dir); else if (t.kind === 'slide') slide(t.i); else if (t.kind === 'item') { f.clear(); if (svc[t.n] && svc[t.n].title === t.title) goItem(t.n, t.i); }
      else { passed = t.ref; f.clear(); const p = await Doer.passage(t.ref); if (p.bad) { const n = [...p.bad.names]; toast(I18N.t(p.bad.text).replace(/\{\}/g, () => n.shift()), 1); } else go({ presId: p.item.id, blank: false }); }
    } finally { busy = false; draw(); }
  }
  // the passage that is live: "John 3:16–18 (KJV)" -> "John 3". Its slides have small numbers before the verses, so a verse of this passage is a slide, not a new passage
  const place = () => { const m = cur && cur.bible && bb.vers.length && /^(.+? \d+)(?::|[^\d:].*$|$)/.exec(ttl(cur)); return m ? { ref: m[1], digits: Commands.digits } : null; };
  const slideOf = v => SL(cur).findIndex(s => new RegExp('(?:^|[^⁰¹²³⁴⁵⁶⁷⁸⁹])' + String(v).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]) + ' ').test(s.text || ''));
  const shown = ref => { const t = cur ? ttl(cur) : ''; return t.startsWith(ref) && !/\d/.test(t[ref.length] || ''); };   // John 3:1 is not John 3:16
  let piece = ''; const ALONE = /(?:^|[.?!] )(?:ok(?:ay)?,? )?(?:next|previous) slides?,?(?: please| pls)?[.?!]*$/i;   // in a song only when it is said on its own: "next slide, please"
  function look() {
    if (busy || !st.follow) return; const deck = !!cur && kind(cur) === 'pres' && !cur.timer; let r = f.look({ slides: live(), at: idx, others: others(), refs: bb.vers.length ? Commands.refs : null, place: place(), asks: deck || ALONE.test(piece), talk: deck && !cur.bible });
    if (r && r.kind === 'ref' && !r.v) { const l = Commands.both(r.ref.replace(/(\d+):(\d+)$/, '$1$2')); if (heardAs(r.ref) && l.length > 1) r.alt = l.find(x => x !== r.ref); }
    if (r && r.dir && (r.dir === askedDir && Date.now() - askedAt < 1200 || !more(r.dir))) r = null;
    if (r && r.v) { const i = slideOf(r.v); if (i === idx) { if (tip) drop(); return; } if (i >= 0) r = { kind: 'slide', i, asked: true, sure: true, ref: r.ref }; }
    if (r && r.kind === 'ref' && (r.ref === passed || shown(r.ref))) { if (tip && tip.kind === 'ref') drop(); return; }
    if (r && r.ref && !(tip && tip.ref === r.ref)) {   // "8:2" may still become "8:28"
      if (r.ref !== half) { half = r.ref; halfAt = Date.now(); setTimeout(() => { if (st.on) { look(); draw(); } }, 720); }
      if (Date.now() - halfAt < 700) return;
    }
    // "next slide" in the middle of a sentence counts once the speaker pauses there
    if (r && r.dir && !r.sure) { const k = r.dir + f.tail(6); if (k !== wait) { wait = k; waitAt = Date.now(); setTimeout(() => { if (st.on) { look(); draw(); } }, 820); } else if (Date.now() - waitAt >= 800) r.sure = true; } else wait = '';
    if (r && r.kind === 'slide' && r.sure && auto.checked && !blank && !clr && (r.asked || Date.now() > hold)) { if (r.dir) return step(r.dir); drop(); f.moved(); return slide(r.i); }
    if (r) { tip = r; tipAt = Date.now(); } else if (tip && Date.now() - tipAt > (tip.kind === 'slide' ? 5000 : 25000)) drop();
  }
  // names and lines to expect, so that they are heard better
  let told = ''; const expect = () => { if (!st.ready) return; const l = ['next slide', 'next slide please', 'previous slide', 'next song', 'can we do', 'add this song', 'put this song up', ...svc.map(s => s.title), ...live().slice(idx, idx + 4).flatMap(t => t.split('\n')), ...(lib ? lib.songs.slice(0, 70).map(x => x.title) : [])].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 100), k = l.join('|'); if (k !== told) { told = k; post({ words: l }); } };
  // subtitles: ticked anew each time, and the language that is spoken
  const tongue = $('#lis_l'), nameOf = l => { try { return new Intl.DisplayNames([I18N.lang || 'en-GB'], { type: 'language' }).of(l); } catch { return l; } };
  let spoken = localStorage.glisl || 'en', asked = false;
  const ask = async b => { wish = { follow: !!st.follow, subs: !!st.subs, ...b }; const s = await post({ ...b, lang: spoken }); set(s); return s; };
  subB.onclick = once(async () => {
    if (!st.subs && !shows.some(s => s.subs)) return toast('No screen shows subtitles yet. Under Screens, add a Lower third, or tick Live subtitles in a screen’s Edit.');
    await ask({ subs: !st.subs });
  });
  async function tongues() {
    if (asked) return; asked = true; const l = await api('/api/listen/langs').catch(() => []); if (!l.length) { asked = false; return; }
    const one = [...new Set(l.flatMap(x => /^(zh|yue|mul)/.test(x) ? [x] : /^en-/.test(x) ? ['en', x] : [x.split('-')[0]]))].filter(x => !x.startsWith('mul')).map(x => [x, nameOf(x)]).sort((a, b) => (b[0] === 'en') - (a[0] === 'en') || /^en-/.test(b[0]) - /^en-/.test(a[0]) || a[1].localeCompare(b[1]));
    tongue.innerHTML = one.map(([v, n]) => `<option value="${v}" data-raw>${E(n)}</option>`).join(''); if (!one.some(x => x[0] === spoken)) spoken = 'en'; tongue.value = spoken; tongue.hidden = one.length < 2;
  }
  tongue.onchange = async () => { spoken = localStorage.glisl = tongue.value; words = ''; f.clear(); drop(); if (st.on) await ask({}); };
  function set(s) { const was = st; st = s; if (s.own !== was.own || s.can !== was.can) asked = false; if (s.on) tongues(); if (!s.follow) drop(); if (s.follow && !was.follow) { seenOf = null; f.moved(); readPics(); } if (s.ready && !was.ready) { readyAt = Date.now(); told = ''; expect(); if (!lib) listed().then(expect); } if (!s.on) { words = ''; drop(); f.clear(); } if (was.on && !s.on && s.why) stopped(s.why); draw(); }
  async function stopped(why) {
    if (why === 'language:get') { if (await askYesNo('Get Apple’s speech file for ' + nameOf(spoken) + '?\n\nmacOS downloads it from Apple, once. After that, listening works without the internet.')) set(await post({ ...wish, get: true, lang: spoken })); return; }
    toast(WHY[why.split(':')[0]] || WHY.device, 1);
  }
  btn.onclick = once(async () => { if (!bb.vers.length) await bStatus(); await ask({ follow: !st.follow }); });
  // pressed as the finger goes down: a suggestion may change before it comes up again
  for (const [b, alt] of [[sug, false], [other, true]]) { b.onpointerdown = e => { if (!e.button) press(alt); }; b.onclick = e => { if (!e.detail) press(alt); }; }
  auto.checked = localStorage.glism !== '0'; auto.onchange = () => { localStorage.glism = auto.checked ? '1' : '0'; draw(); };
  setInterval(() => { if (!st.on) return; if (document.documentElement.dataset.view === 'simple') return post({ follow: false, subs: false }).then(set); if (tip && Date.now() - tipAt > (tip.kind === 'slide' ? 5000 : 25000)) drop(); draw(); }, 1000);   // Simple has no place to show it, so it does not listen unseen
  api('/api/listen').then(s => { st = s; if (s.on) tongues(); readPics(); if (s.ready) { readyAt = Date.now(); expect(); } draw(); }).catch(() => {});
  return {
    heard(m) {
      if (m.state) return set(m.state); if (!st.on) return;
      if (m.level !== undefined) { if (m.level > .002) loud = Date.now(); dot.style.opacity = Math.min(1, .25 + m.level * 12); return; }
      piece = m.t.trim(); f.hear(m.t, m.f); if (m.t.trim()) heardRaw = (m.f ? lastRaw : '') + ' ' + m.t; if (m.f) lastRaw = m.t; words = Commands.written(f.tail(7)); look(); draw();
      clearTimeout(sayT); const t = m.t.trim(); if (m.f) { for (const s of t.split(/[.?!]+\s+|[.?!]+$/)) if (s && s !== said1) request(s); said1 = ''; ahead(); } else if (t) sayT = setTimeout(() => { said1 = t.split(/[.?!]+\s+/).pop().replace(/[.?!]+$/, ''); request(said1); ahead(); }, 900);
    },
    state() {   // something is live, or another slide is
      const k = where(); readPics(); if (k === key) return; key = k; f.moved(); if (tip && tip.kind !== 'ref') drop(); if (k !== mine) hold = Date.now() + 5000; mine = ''; if (st.on) { expect(); draw(); }
    },
    screens(l) { shows = l; },
    async subs(on) { if (on && !shows.some(s => s.subs)) return 'none'; await ask({ subs: on }); return !!st.subs || !on; },
    turn: on => ask({ follow: on }), get can() { return st.can; },
  };
})();
