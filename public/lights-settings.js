// What Lights adds to Settings (v4.1.2). There is one Settings window for all of LAMP: with Lights in front, the main window shows these cards on top and leaves out what is only for songs (parts.js).
// A Lights window of its own, or one on a computer that joined, has no main window under it and shows the same cards in a window of its own (lights.js).
window.LightSet = (() => {
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), T = (s, ...a) => { let i = 0; return I18N.t(s).replace(/\{\}/g, () => a[i++]); }, MAC = /Mac/.test(navigator.platform);
  const BUILT = /^(walk|verse|chorus|bridge|prayer|speak|video|waves|sweep|rainbow|hit)$/, named = l => BUILT.test(l.id) ? T(l.name) : l.name;   // LAMP's own presets keep a translated name
  const opts = (l, v) => l.map(([k, n, raw]) => `<option value="${E(k)}"${k === v ? ' selected' : ''}${raw ? ' data-raw' : ''}>${E(n)}</option>`).join('');
  const card = (t, x) => `<div class="stc"><h4>${T(t)}</h4>${x}</div>`;

  // ---- keys. The show keeps only what somebody has chosen: { key: 'look:<id>' | 'do:<what>' | '' }. The rest: 1 to 9 for the presets in their order, and B for blackout
  const WHAT = [['do:black', 'Blackout'], ['do:hold', 'Freeze'], ['do:off', 'Effects off'], ['do:panic', 'Panic'], ['do:prev', 'Previous slide'], ['do:next', 'Next slide']];
  function keys(show) {
    const mine = show.keys || {}, used = new Set(Object.values(mine)), m = {}, free = (k, to) => { if (!Object.hasOwn(mine, k) && !used.has(to)) m[k] = to; };
    show.looks.filter(l => l.kind === 'scene').slice(0, 9).forEach((l, i) => free(String(i + 1), 'look:' + l.id)); free('b', 'do:black');
    for (const k in mine) if (mine[k] && (!mine[k].startsWith('look:') || show.looks.some(l => 'look:' + l.id === mine[k]))) m[k] = mine[k]; return m;
  }
  const keyOf = (show, to) => { const m = keys(show); return Object.keys(m).find(k => m[k] === to) || ''; }, cap = k => k === 'ß' ? k : k.toUpperCase();
  const good = e => { if (e.metaKey || e.ctrlKey || e.altKey) return ''; const k = e.key.toLowerCase(); return /^\S$/u.test(k) || /^f([1-9]|1[0-2])$/.test(k) ? k : ''; };
  const GUIDES = [
    ['Light a song', ['Open Show and keep “Follow the slides” ticked.', 'Show a song in Presentation. Verse, chorus and bridge each bring their preset.', 'For one song only: choose another preset beside a part, under This service.']],
    ['Make a preset', ['Open Presets and press one to start from it.', 'Choose lights, then their brightness and colour.', 'Press Update, or Save as new.']],
    ['Connect real lights', ['Plug in the light box. In Settings, Connections, choose how it is reached.', 'In Set up, add your lights. Set on each light the address LAMP shows.', 'Press Send to lights. Then press Match the lights to check them one by one.']],
    ['Side screens', ['In Presentation, under Screens, add a screen and choose what it shows.', 'In Virtual room, choose 2 or 3 screens.', 'Under each one, choose what it shows.']],
    ['Lights on another computer', ['On the main computer: Settings, Connections, Computer. Tick Allow another computer, and Lights.', 'In LAMP on the other computer, choose Work with another computer.', 'Pick the main computer and type the PIN.']],
  ];
  const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  return { keys, keyOf, cap, good, named, make(env) {   // env: state() = what the lights program last told, ask(o), run(what) = something in the Lights page itself, here = the main computer, slides = may move the slides, box(tab) = the element
    let chosen = '', tab = '';
    const html = { ge() {
      const s = env.state().show; return card('Lights', `<div class="lf"><span>${T('The song’s tempo moves the lights')}</span><select data-ls="dyn">${opts([['off', T('Not at all')], ['gentle', T('Gently')], ['full', T('Fully')]], s.dyn)}</select><span>${T('Beats per minute without a song')}</span><input type="number" data-ls="tempo" value="${s.tempo}" min="30" max="240"><span>${T('Quality of the 3D picture')}</span><select data-ls="qual">${opts([['auto', T('Normal')], ['low', T('Light, for older computers')], ['high', T('Sharp')]], localStorage.lightsQuality || 'auto')}</select></div>
        <label class="tgl"><input type="checkbox" data-ls="strobe"${s.strobe ? ' checked' : ''}><span><b>${T('Allow strobe')}</b><em>${T('Fast flashing can cause a seizure in some people. Warn everybody first.')}</em></span></label><p style="margin:12px 0 0"><button data-lb="starters">${T('Make the first presets again…')}</button></p>`);
    }, si: () => `<p class="m lsn">${T('Your lights, presets, keys and virtual room are synced with this account, together with your songs. The light box and a scan of your room stay on each computer.')}</p>`,
    hk() {
      const s = env.state().show, m = keys(s), look = to => s.looks.find(l => 'look:' + l.id === to), name = to => { const l = look(to); return l ? named(l) : T((WHAT.find(w => w[0] === to) || ['', ''])[1]); }, more = Object.keys(m).filter(k => !ROWS.join('').includes(k));
      const key = k => { const to = m[k], l = to && look(to); return `<button data-key="${E(k)}" data-raw class="${chosen === k ? 'pick' : ''}${to ? ' set' : ''}" style="--c:${l ? E(l.col) : 'var(--m)'}" aria-pressed="${chosen === k}" aria-label="${E(cap(k) + (to ? ': ' + name(to) : ''))}"><b>${E(cap(k))}</b><span>${to ? E(name(to)) : ''}</span></button>`; };
      const chip = (to, n, col) => { const k = Object.keys(m).find(k => m[k] === to); return `<button data-to="${E(to)}" data-raw style="--c:${E(col)}" class="${to && m[chosen] === to ? 'on' : ''}"><i></i><span>${E(n)}</span>${k ? `<kbd>${E(cap(k))}</kbd>` : ''}</button>`; }, kinds = k => s.looks.filter(l => l.kind === k).map(l => chip('look:' + l.id, named(l), l.col)).join('');
      return card('Hotkeys for the lights', `<p class="m" style="margin:0 0 10px">${T('Press a key, or click one here. Then choose what it does.')}</p><div class="kb">${ROWS.map((r, i) => `<div style="--i:${i}">${[...r].map(key).join('')}</div>`).join('')}${more.length || chosen && !ROWS.join('').includes(chosen) ? `<div>${[...new Set([...more, chosen && !ROWS.join('').includes(chosen) ? chosen : ''].filter(Boolean))].map(key).join('')}</div>` : ''}</div>
        <div class="kp${chosen ? '' : ' idle'}"><p><b data-raw>${chosen ? E(T('What should {} do?', cap(chosen))) : E(T('What the keys do now'))}</b></p>${kinds('scene') ? `<h5>${T('Presets')}</h5><div>${kinds('scene')}</div>` : ''}${s.looks.some(l => l.kind !== 'scene') ? `<h5>${T('On top of a preset')}</h5><div>${kinds('layer')}${kinds('flash')}</div>` : ''}<h5>${T('Buttons')}</h5><div>${WHAT.filter(w => env.slides || !/prev|next/.test(w[0])).map(([to, n]) => chip(to, T(n), '#8a93a0')).join('')}</div>${chosen && m[chosen] ? `<p style="margin:12px 0 0"><button data-clear="1">${T('This key does nothing')}</button></p>` : ''}</div>
        <div class="hkf" style="display:flex;align-items:center;gap:12px"><button data-lb="nokeys">${T('Reset to default')}</button><span class="m">${T('They work while Lights is in front and you are not typing. They are synced with your presets.')}</span></div>`)
        + card('Other keys', `<div class="kl">${[...(env.slides ? [['← →', 'Previous and next slide, in Show'], [MAC ? '⌘ ⇧ L' : 'Ctrl ⇧ L', 'Presentation or Lights']] : []), [MAC ? '⌘ Z' : 'Ctrl Z', 'Undo'], [MAC ? '⌘ R' : 'Ctrl R', 'Start this window again, if it looks wrong or stops answering'], ['← ↑ → ↓', 'Move the chosen thing in the virtual room'], ['R', 'Turn it'], [MAC ? '⌘ D' : 'Ctrl D', 'Another one like it'], [MAC ? '⌫' : 'Del', 'Remove it']].map(([k, t]) => `<kbd data-raw>${k}</kbd><span>${T(t)}</span>`).join('')}</div>`);
    }, nw() {
      const st = env.state().out, o = env.state().show.out, say = st.on ? st.why ? ['bad', T('There is a problem: see the top of the Lights window.')] : ['ok', T('Sending to the lights')] : ['', T('Not sending. Press Send to lights, at the top of Lights.')];
      return card('Light box', `<p class="lst ${say[0]}"><i></i>${say[1]}</p><div class="lf"><span>${T('LAMP reaches the lights through')}</span><select data-ls="o.kind">${opts([['artnet', T('Network box (Art-Net)')], ['sacn', T('Network box (sACN)')], ['usb', T('USB box')]], o.kind)}</select>${o.kind === 'usb' ? `<span>${T('USB box')}</span><select data-ls="o.port"><option value="">${T('The first one found')}</option>${opts([...new Set([...st.boxes, o.port].filter(Boolean))].map(b => [b, b.replace('/dev/cu.', ''), 1]), o.port)}</select>` : `<span>${T('Its address')}</span><input type="text" data-ls="o.ip" value="${E(o.ip)}" placeholder="${E(T('Everybody on the network'))}" inputmode="decimal" autocomplete="off">`}</div>
        ${o.kind === 'usb' ? `<p class="m">${T('LAMP speaks to boxes that work like the ENTTEC DMX USB Pro. A cable without its own box inside does not work.')}</p>` : ''}<div class="lch"><button data-lb="scan">${T('Look for boxes')}</button>${o.kind === 'artnet' ? st.found.map(x => `<button data-box="${E(x.ip)}" data-raw class="${o.ip === x.ip ? 'on' : ''}">${E(x.name)} · ${E(x.ip)}</button>`).join('') : ''}</div>
        <p class="m" style="margin:10px 0 0">${T('Is another desk working the same lights? Stop it first, or let LAMP go through it. Two at once make lights flicker.')}</p>`);
    }, ai: () => `<p class="m lsn">${T('The assistant works with songs, slides and the Bible. It does not touch the lights yet.')}</p>`,
    hp: () => card('Learn Lights', `<div style="display:flex;gap:14px;align-items:center;margin-bottom:8px"><span class="m" style="flex:1">${T('A short tour, one step at a time. Nothing reaches the real lights.')}</span><button class="on" data-run="tour">${T('Start the tutorial')}</button></div>${GUIDES.map(([t, l]) => `<details style="margin:6px 0"><summary>${T(t)}</summary><ol class="ows">${l.map(x => `<li>${T(x)}</li>`).join('')}</ol></details>`).join('')}<div class="lch"><button data-run="how">${T('How does this work?')}</button><button data-run="levels">${T('Show the channels')}</button></div>`) };
    // only what changed, and never under somebody's finger
    function draw(t = tab) { tab = t; const el = env.box(t); if (!el) return; const s = env.state(); if (!s || !s.show) { el.innerHTML = ''; el.was = ''; return; } const x = html[t](); if (el.was === x) return; const a = document.activeElement; if (el.contains(a) && /^(SELECT|INPUT)$/.test(a.tagName) && a.type !== 'checkbox') return;
      const open = [...el.querySelectorAll('details')].map(d => d.open), f = el.contains(a) && (a.dataset.key ? `[data-key="${CSS.escape(a.dataset.key)}"]` : a.dataset.to ? `[data-to="${CSS.escape(a.dataset.to)}"]` : a.dataset.lb ? `[data-lb=${a.dataset.lb}]` : ''); el.was = x; el.innerHTML = x; el.querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; }); if (f) { const b = el.querySelector(f); if (b) b.focus({ preventScroll: true }); } }
    const give = to => { if (!chosen) return; env.ask({ key: { k: chosen, to } }); };
    async function click(e) {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.key) { chosen = chosen === d.key ? '' : d.key; return draw(); }
      if (d.to) { const s = env.state().show; if (!chosen) { chosen = keyOf(s, d.to); return draw(); } return give(d.to); }
      if (d.clear) return give(''); if (d.box) return env.ask({ out: { ip: env.state().show.out.ip === d.box ? '' : d.box } }); if (d.run) return env.run(d.run);
      if (d.lb === 'scan') env.ask({ scan: 1 }); if (d.lb === 'nokeys') { chosen = ''; env.ask({ key: { reset: 1 } }); draw(); } if (d.lb === 'starters' && await env.sure(T('Make the first presets again? What you changed in them is lost. Presets you made yourself stay.'), T('Make them'))) env.ask({ starters: 1 });
    }
    function change(e) { const t = e.target, k = t.dataset.ls; if (!k) return; e.stopPropagation(); const v = t.value; if (k === 'dyn') env.ask({ dyn: v }); if (k === 'tempo') env.ask({ tempo: +v }); if (k === 'strobe') env.ask({ strobe: t.checked }); if (k === 'qual') { localStorage.lightsQuality = v; env.run('quality'); } if (k.startsWith('o.')) env.ask({ out: { [k.slice(2)]: v.trim() } }); if (t.tagName === 'SELECT') t.blur(); }
    // while the tab with the keys is open: a key chooses itself
    addEventListener('keydown', e => { if (tab !== 'hk' || !env.shown() || /^(SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return; const k = good(e); if (!k) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { chosen = k; draw(); } }, true);
    return { draw, bind(el) { el.addEventListener('click', click); el.addEventListener('change', change); }, rest() { chosen = ''; tab = ''; } };
  } };
})();
