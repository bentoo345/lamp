// Before and during the service (v3.4): the check of a service, the volunteer's notes above Live, and practice.
// ---- the check: what server/check.js finds, and this computer itself. Each line says what is wrong and has a button that goes there
window.Sunday = (() => {
  const d = document.createElement('dialog'); d.id = 'chk'; d.className = 'xf'; d.style.width = 'min(620px,96vw)'; d.setAttribute('aria-labelledby', 'chk_t');
  d.innerHTML = '<h3 class="dh" id="chk_t"></h3><div id="chk_l" role="status"></div><div class="foot"><button id="chk_a">Check again</button><span class="grow"></span><button data-shut="chk" class="on">Done</button></div>'; document.body.append(d);
  const line = (text, names = [], t, act, bad = true) => ({ text, names, t, act, bad }), song = x => () => { d.close(); edit(x.id); }, slides = x => () => { d.close(); editPres(x.id, x.slides ? x.slides[0] - 1 : 0); };
  const away = x => () => { svcKeep(y => y.k !== x.k); renderLive(); return true; };
  const SAY = {
    gone: x => line('“{}” is in the service but no longer in your library.', [x.title], 'Take it out', away(x)), empty: x => line('“{}” has no words in it.', [x.title], 'Edit the song', song(x)),
    noslides: x => line('“{}” has no slides in it.', [x.title], 'Edit the slides', slides(x)), nokey: x => line('“{}” has chords but no key, so musicians cannot change its key.', [x.title], 'Edit the song', song(x)),
    long: x => line('“{}” has a slide with more than 12 lines, so its words are small. Split it into two slides.', [x.title], 'Edit the song', song(x)),
    small: x => line('The words may be too small to read in “{}”, slide {}.', [x.title, x.slides.join(', ')], 'Edit the slides', slides(x)),
    font: x => line('“{}” uses a font that is not on this computer: {}. Another one is shown instead.', [x.title, x.fonts.join(', ')], x.t === 'song' ? 'Edit the song' : 'Edit the slides', x.t === 'song' ? song(x) : slides(x)),
    pictures: x => line('A picture is missing in “{}”.', [x.title], 'Edit the slides', slides(x)), nofile: x => line('The file of “{}” is missing. Add it again under Media.', [x.title]), background: x => line('The background of “{}” is missing. Choose another one.', [x.title])
  };
  async function find() {
    await Services.flush(); if (!Services.open) return null; const l = [], r = await api('/api/services/check?uid=' + encodeURIComponent(Services.open.uid)), online = (r.list || []).filter(x => x.what === 'online');
    if (!svc.some(s => svcT(s) !== 'head')) l.push(line('The service is empty.'));
    for (const x of r.list || []) if (SAY[x.what]) l.push(SAY[x.what](x));
    if (!AWAY) {
      if (window.lamp && !$('#out').classList.contains('on')) l.push(line('The main screen is closed, so nothing goes to the projector.', [], 'Open the main screen', async () => { $('#out').click(); await new Promise(o => setTimeout(o, 700)); return true; }));
      const b = await fetch('/api/battery').then(r => r.json()).catch(() => null); if (b && !b.charging) l.push(line('This computer is running on its battery ({}%). Plug it in.', [Math.round(b.level * 100)]));
      if (online.length && !((await api('/api/net').catch(() => ({}))).internet || {}).online) l.push(line('“{}” needs the internet, and this computer is not online.', [online[0].title], 'Open Connections', () => { d.close(); openSettings(); $('#st_tabs [data-t=nw]').click(); }));
    }
    return l;
  }
  const says = l => { let i = 0; return I18N.t(l.text).replace(/\{\}/g, () => l.names[i++]); };
  let found = [], n = 0;
  async function draw() {
    const me = ++n; $('#chk_l').innerHTML = '<p class="m">Checking…</p>'; let l; try { l = await find(); } catch (e) { l = [line('LAMP could not finish the check. Try again.')]; } if (me !== n) return; found = l || [];
    $('#chk_l').innerHTML = !l ? '<p class="m">Open a service first.</p>' : l.map((x, i) => `<div class="ckr"><span aria-hidden="true">!</span><p data-raw>${E(says(x))}</p>${x.t ? `<button data-i="${i}">${E(x.t)}</button>` : ''}</div>`).join('') || `<div class="ckr ok"><span aria-hidden="true">✓</span><p>Everything in this service is ready.</p></div><p class="m">Sound, and what the projector really shows, are for you to look at.</p>`;
  }
  $('#chk_l').onclick = async e => { const b = e.target.closest('button'), x = b && found[+b.dataset.i]; if (!x) return; b.disabled = true; if (await x.act()) draw(); };
  $('#chk_a').onclick = draw;
  const open = () => { $('#chk_t').textContent = I18N.t('Check this service'); if (!d.open) d.showModal(); draw(); };

  // ---- the volunteer's notes: what is written with the live item, and with the next one and the headings before it. Only in this window
  const cue = document.createElement('div'); cue.id = 'cue'; cue.hidden = true; cue.setAttribute('role', 'status'); cue.setAttribute('aria-label', 'Notes'); $('#lvgrid').before(cue);
  function notes() {
    const on = matches(svc[svcAt], cur), l = []; if (on && svc[svcAt].note) l.push(['Now', '', svc[svcAt].note]);
    if (on || !cur) for (let i = on ? svcAt + 1 : 0; i < svc.length; i++) { const s = svc[i], head = svcT(s) === 'head'; if (s.note) l.push(['Next', s.title || I18N.t('Countdown'), s.note]); if (!talks(s) && !gone(s)) break; }
    cue.hidden = !l.length; setHtml(cue, l.map(([a, t, x]) => `<div class="${a === 'Now' ? 'nw' : 'nx'}"><b>${a}</b><p data-raw>${t ? `<i>${E(t)}</i> ` : ''}${E(x)}</p></div>`).join(''));
  }

  // ---- practice: this window's presses go to a stage of its own (server/practice.js)
  const bar = document.createElement('div'); bar.id = 'prac'; bar.hidden = true; bar.setAttribute('role', 'status'); bar.innerHTML = '<b>Practice</b><span>Nothing you do here reaches the screens or phones.</span><button>End practice</button>'; $('header').after(bar);
  let on = false; const tell = () => ws && ws.readyState === 1 && ws.send(JSON.stringify({ type: 'practice', on }));
  const set = v => { on = v; bar.hidden = !on; document.documentElement.toggleAttribute('data-practice', on); svcAt = -1; tell(); renderMode(); };
  async function practise() {
    if (on) return set(false); if (!ws || ws.readyState !== 1) return go({});
    if (cur && !await askYesNo(I18N.t('“{}” is live now, and stays on the screens while you practise. Start practising?').replace('{}', () => ttl(cur) || I18N.t('Countdown')))) return; set(true);
  }
  bar.querySelector('button').onclick = () => set(false);
  // what would be heard or seen by others is only said here. true = we are practising
  const only = what => { if (on) toast(I18N.t(what), 1); return on; };
  return { open, find, notes, practise, tell: () => on && tell(), only, get practising() { return on; } };
})();
