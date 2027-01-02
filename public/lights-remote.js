// The phone of whoever does the lights (/light, v4.2). It hears and says only what server/lights-remote.js lets through, and has no way to the slides or to the pages of the band.
// Three views: Presets (what to press), Lights (a plan of the room from above: choose lights, then tap where they should shine), Levels (faders).
(() => {
  const $ = id => document.getElementById(id), T = (s, ...v) => { let t = I18N.t(s); for (const x of v) t = t.replace('{}', x); return t; }, E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const COLS = [['#ffd9a8', 'Warm white'], ['#ffffff', 'White'], ['#cfe4ff', 'Cold white'], ['#ff2a1f', 'Red'], ['#ff7a1a', 'Orange'], ['#ffc21f', 'Yellow'], ['#35d04a', 'Green'], ['#19c9b7', 'Teal'], ['#2f9bff', 'Light blue'], ['#2440ff', 'Blue'], ['#7a35ff', 'Violet'], ['#d02bff', 'Purple'], ['#ff2f9a', 'Pink']];
  const BUILT = /^(walk|verse|chorus|bridge|prayer|speak|video|waves|sweep|rainbow|hit)$/, named = l => BUILT.test(l.id) ? T(l.name) : l.name;
  const keep = (k, v) => { try { if (v === undefined) return localStorage[k] || ''; if (v) localStorage[k] = v; else delete localStorage[k]; } catch { return ''; } };
  let held = null, pin = keep('lightpin'), ws = null, S = null, F = null, view = keep('lightview') || 'sets', sel = new Set(), hangs = false, high = true, back = keep('lightback') === '1', trying = false, touched = {}, gone = 0;
  const say = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o)), ask = o => say({ type: 'light', do: o });
  // a slider says a lot: the last word counts, twelve times a second
  const due = {}, soon = (k, o) => { const had = k in due; due[k] = o; if (!had) { ask(o); due[k] = null; setTimeout(() => { const l = due[k]; delete due[k]; if (l) ask(l); }, 80); } };

  // ---- the line, and the PIN
  const box = PinBoxes($('pin'), $('boxes'), $('ok'), () => { $('err').textContent = ''; }, () => connect());
  const signed = on => { $('login').hidden = on; $('app').hidden = !on; };
  const connect = () => { const v = box.boxes(); if (v.length < 6 || trying) return; trying = true; pin = v; if (ws && ws.readyState === 1) say({ type: 'light', pin, dev: Phone.dev }); else open(); };
  function open() {
    clearTimeout(gone); if (ws) { ws.onclose = null; ws.close(); } const w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/?light');
    w.onopen = () => { if (pin) say({ type: 'light', pin, dev: Phone.dev }); };
    w.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type !== 'light') return;
      if (m.denied) { const typed = trying; trying = false; S = null; pin = ''; if (/^(Wrong|This phone)/.test(m.error)) keep('lightpin', ''); signed(false); $('err').textContent = T(m.error); $('pin').value = ''; box.boxes(); if (typed) box.no(); return; }
      if (m.f) { F = m.f; if (view === 'lamps') glow(); return; }
      if (m.pass) { pin = m.pass; keep('lightpin', pin); return; }   // this phone's own pass, in place of the PIN
      if (m.s) { const first = !S; S = m.s; if (trying || first) { trying = false; $('pin').value = ''; box.boxes(); keep('lightpin', pin); signed(true); look(view); } draw(); }
    };
    w.onclose = () => { trying = false; if (S) document.body.classList.add('lost'); gone = setTimeout(open, 1200); };
  }
  // a phone that was in a pocket: its line may be dead without knowing it
  let away = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); let_go(); } else if (Date.now() - away > 4000 || !ws || ws.readyState !== 1) open(); });

  // ---- what every view needs
  const cur = () => S.looks.find(l => l.id === S.now.scene), light = id => S.rig.find(f => f.id === id), lamps = () => S.rig.filter(f => !f.fog), chosen = () => lamps().filter(f => sel.has(f.id)), stem = n => n.replace(/\s+\d+$/, '');
  const groups = () => { const m = new Map(); for (const f of lamps()) { const k = stem(f.name); if (!m.has(k)) m.set(k, []); m.get(k).push(f.id); } return [...m]; };
  const val = f => ({ ...(S.v[f.id] || {}), ...(S.now.hand[f.id] || {}) }), frame = f => F && F.length === S.rig.length ? F[S.rig.indexOf(f)] : null;
  // where a light points: the place it was given, or where its beam meets the floor
  function aimOf(f) { const v = val(f), s = frame(f); if (v.aim && f.can.includes('move')) return v.aim; if (s && (s[4] || s[5] || s[6]) && s[5] < -20) { const k = (f.at[1] - .1) / -s[5]; return [f.at[0] + s[4] * k, .1, f.at[2] + s[6] * k]; } return f.aim; }
  // nothing is drawn again under a finger that holds a button: the phone would forget the finger
  const put = (el, html) => { if (held && el.contains(held.el)) return false; if (el.was !== html) { el.was = html; el.innerHTML = html; return true; } };
  // a fader follows LAMP unless a finger is on it, or has just been
  const fader = (id, v) => { const r = $(id); if (!r || touched[id] > Date.now()) return; r.value = Math.round(v * 100); shade(r); }, shade = r => { r.style.setProperty('--v', r.value + '%'); const o = r.parentElement.querySelector('output'); if (o) o.textContent = r.value + '%'; };
  const slide = (id, name, o = '') => `<label class="fd"><span>${name}</span><output data-raw></output><input type="range" id="${id}" min="0" max="100" ${o}></label>`;

  function draw() {
    document.body.classList.toggle('lost', !S.up); I18N.set(S.live && S.live.lang || ''); if (!S.up && !S.rig) return;
    const l = cur(), n = S.now; $('now').textContent = n.panic ? T('Panic') : n.black ? T('Blackout') : l ? named(l) + (Object.keys(n.hand).length ? ' *' : '') : T('No preset'); $('hd').style.setProperty('--c', n.panic || n.black ? '#e5484d' : l ? l.col : 'var(--b)');
    $('song').textContent = S.live && S.live.title ? [S.live.title, S.live.sec].filter(Boolean).join(' · ') + (S.live.next ? '  →  ' + S.live.next : '') : T('Nothing is live'); const o = $('sends'); o.className = S.trouble ? 'bad' : S.on ? 'ok' : ''; o.textContent = T(S.trouble ? 'A problem: look at the computer' : S.on ? 'Sending to the lights' : 'Only in the picture');
    $('panic').classList.toggle('on', n.panic); $('panic').setAttribute('aria-pressed', n.panic); $('calm').hidden = !n.panic; for (const id of [...sel]) if (!light(id)) sel.delete(id);
    ({ sets, lamps: room, levels })[view]();
  }
  function sets() {
    const n = S.now, btn = l => `<button data-look="${E(l.id)}" data-kind="${l.kind}" class="pad${n.scene === l.id || n.layers.includes(l.id) ? ' on' : ''}" aria-pressed="${n.scene === l.id || n.layers.includes(l.id)}" style="--c:${E(l.col)};--g:${E((l.cols.length > 1 ? l.cols : [l.col, l.col]).join())}"><b data-raw>${E(named(l))}</b><small>${l.kind === 'flash' ? T('While you hold it') : n.scene === l.id || n.layers.includes(l.id) ? T('On now') : ''}</small></button>`, of = k => S.looks.filter(l => l.kind === k).map(btn).join('');
    put($('p_sets'), S.looks.length ? `<div class="pads">${of('scene')}</div>${of('layer') + of('flash') ? `<h4>${T('On top of a preset')}</h4><div class="pads small">${of('layer')}${of('flash')}</div>` : ''}` : `<p class="hint">${T('There are no lights yet. Add them in LAMP, on the computer.')}</p>`);
    for (const k of ['auto', 'black', 'hold']) { $(k).classList.toggle('on', n[k]); $(k).setAttribute('aria-pressed', n[k]); }
  }
  function levels() {
    const g = groups().filter(([, ids]) => !ids.every(id => light(id).house)), haze = S.rig.some(f => f.kind === 'hazer'), fog = S.rig.some(f => f.fog);
    if (put($('v_levels'), slide('f_master', T('Master')) + slide('f_house', T('House lights')) + (haze ? slide('f_haze', T('Haze')) : '') + (fog ? `<button id="fog" class="wide">${T('Fog, while you hold it')}</button>` : '') + (g.length ? `<h4>${T('Lights')}</h4>` : '') + g.map(([n], i) => slide('f_g' + i, `<span data-raw>${E(n)}</span>`, `data-g="${i}"`)).join(''))) for (const k in touched) delete touched[k];
    fader('f_master', S.now.master); fader('f_house', S.house); fader('f_haze', S.now.haze); g.forEach(([, ids], i) => fader('f_g' + i, ids.reduce((a, id) => a + light(id).lv, 0) / ids.length));
  }

  // ---- the plan, from above. Somebody in the room looks at the stage, or from the stage at the seats: the plan turns with them, and so do the arrows
  const SH = { person: 'P', guitar: 'G', electric: 'G', bass: 'B', keys: 'K', organ: 'K', piano: 'K', drums: 'D' };
  let V = null; const X = x => back ? -x : x;
  function room() {
    const r = S.room, l = lamps(), c = chosen(), some = c.length > 0, all = k => some && c.every(f => f.can.includes(k)), turns = all('move'), far = Math.min(r.d, Math.max(5, ...l.map(f => f.at[2] + 1.2))), near = -r.sd - 1; V = { x: -r.w / 2 - .6, y: back ? -far : near, w: r.w + 1.2, h: far - near };
    const g = groups(), here = ids => ids.length && ids.every(id => sel.has(id)) && ids.length === sel.size;
    put($('chips'), `<button data-all="1" class="${here(l.map(f => f.id)) ? 'on' : ''}">${T('All')}</button>` + g.map(([n, ids], i) => `<button data-group="${i}" data-raw class="${here(ids) ? 'on' : ''}">${E(n)}</button>`).join('') + (some ? `<button data-none="1">${T('None')}</button>` : ''));
    const things = r.things.filter(t => !['seats', 'truss', 'screen', 'cross'].includes(t.k)).map(t => `<g class="th"><circle cx="${X(t.at[0])}" cy="${X(t.at[2])}" r=".34"/><text x="${X(t.at[0])}" y="${X(t.at[2]) + .15}" font-size=".42">${SH[t.k] || ''}</text></g>`).join(''), sx = -r.sw / 2, sy = back ? 0 : -r.sd;
    const html = `<rect class="stg" x="${sx}" y="${sy}" width="${r.sw}" height="${r.sd}" rx=".2"/><text class="lab" x="0" y="${X(-r.sd / 2) + .2}" font-size=".6">${E(T('Stage'))}</text><text class="lab" x="0" y="${X(far - .6) + .2}" font-size=".5">${E(T('Seats'))}</text>${things}${l.map(f => `<line class="ray" data-l="${E(f.id)}"/>`).join('')}${l.map(f => `<g class="lamp${sel.has(f.id) ? ' on' : ''}" data-id="${E(f.id)}"><circle class="hit" r=".8"/><circle class="o" r=".36"/></g>`).join('')}<g id="aims"></g>`;
    $('plan').setAttribute('viewBox', [V.x, V.y, V.w, V.h].join(' ')); put($('plan'), html); glow();
    $('hint').textContent = !l.length ? T('There are no lights yet. Add them in LAMP, on the computer.') : !some ? T('Tap a light, or a group above.') : hangs ? T('Arrows move the light itself, in the picture. Nothing in the room moves.') : turns ? T('Tap the plan where the light should fall, such as where you stand.') : T('These lights do not turn by themselves. This changes where they point in the picture.');
    $('tools').hidden = !some; if (!some) { hands(); return; } const f = c[0], v = val(f), s = frame(f);
    put($('who'), `<b data-raw>${E(c.length === 1 ? f.name : T('{} lights', c.length))}</b><button data-do="blink">${T('Blink')}</button>`);
    for (const b of $('face').children) { const on = (b.dataset.b === '1') === back; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } for (const b of $('what').children) { const on = (b.dataset.h === '1') === hangs; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } for (const b of $('tall').children) { const on = (b.dataset.t === '1') === high; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } $('tall').hidden = hangs; $('updown').hidden = !hangs;
    fader('f_bright', v.i ?? (s ? s[0] / 255 : 0)); $('cols').hidden = !all('colour'); put($('cols'), COLS.map(([h, n]) => `<button data-c="${h}" style="--c:${h}" aria-label="${E(T(n))}" class="${v.c === h ? 'on' : ''}"></button>`).join('')); hands();
  }
  const hands = () => { const l = cur(), on = Object.keys(S.now.hand).length > 0; $('keepbar').hidden = !on; if (on) { $('save').hidden = !l; $('save').textContent = l ? T('Save in {}', named(l)) : ''; } };
  // the colours and beams of this moment, without drawing the plan again
  function glow() {
    if (!S || !S.rig || view !== 'lamps') return; const P = $('plan'), dots = [];
    for (const f of lamps()) { const g = P.querySelector(`.lamp[data-id="${CSS.escape(f.id)}"]`), ray = P.querySelector(`.ray[data-l="${CSS.escape(f.id)}"]`); if (!g) continue; const s = frame(f), k = s ? s[0] / 255 : 0, c = s ? `rgb(${s[1]},${s[2]},${s[3]})` : '#888', a = aimOf(f), x = X(f.at[0]), y = X(f.at[2]), on = sel.has(f.id); g.setAttribute('transform', `translate(${x} ${y})`); g.style.setProperty('--c', c); g.style.setProperty('--k', k); ray.setAttribute('x1', x); ray.setAttribute('y1', y); ray.setAttribute('x2', X(a[0])); ray.setAttribute('y2', X(a[2])); ray.style.stroke = c; ray.style.opacity = on ? .95 : k * .45; if (on) dots.push(`<circle class="aim" cx="${X(a[0]).toFixed(2)}" cy="${X(a[2]).toFixed(2)}" r=".28"/>`); }
    put(P.querySelector('#aims'), dots.join(''));
  }
  const ids = () => chosen().map(f => f.id), on_stage = (x, z) => Math.abs(x) <= S.room.sw / 2 && z <= 0 && z >= -S.room.sd, tallAt = (x, z) => +((on_stage(x, z) ? S.room.sh : 0) + (high ? 1.5 : 0.02)).toFixed(2);
  // a light that turns is pointed by hand, and the preset can keep it; one that does not keeps its place in the picture
  function shine(list, at) { const m = list.filter(f => f.can.includes('move')).map(f => f.id), still = list.filter(f => !f.can.includes('move')).map(f => f.id); if (m.length) ask({ hand: { ids: m, v: { aim: at, ...(list.every(f => (val(f).i ?? 0) < .05) ? { i: 1 } : {}) } } }); if (still.length) ask({ fix: { ids: still, aim: at } }); }
  let pressed = 0; function nudge(x, y, up = 0) {
    const c = chosen(); if (!c.length) return; const d = [back ? -x : x, 0, back ? -y : y]; if (hangs) return ask({ fix: { ids: ids(), move: [d[0] * .25, up * .25, d[2] * .25] } });
    // pressed again and again, faster than LAMP answers: from where the last press went
    const now = Date.now(), k = ids().join(); if (k !== pressed.k || now - pressed.t > 900) pressed = { k, at: Object.fromEntries(c.map(f => [f.id, aimOf(f)])) }; pressed.t = now;
    const same = new Map(); for (const f of c) { const a = pressed.at[f.id], x = +Math.max(-S.room.w / 2, Math.min(S.room.w / 2, a[0] + d[0] * .25)).toFixed(2), z = +Math.max(-S.room.sd - .5, Math.min(S.room.d, a[2] + d[2] * .25)).toFixed(2), to = [x, tallAt(x, z), z]; pressed.at[f.id] = to; const k = to.join(); if (!same.has(k)) same.set(k, [to, []]); same.get(k)[1].push(f); }
    for (const [to, l] of same.values()) shine(l, to);
  }

  // ---- fingers
  const let_go = () => { if (!held) return; clearInterval(held.t); held.el.classList.remove('down'); ask(held.off); held = null; };
  const hold = (el, on, off) => { let_go(); el.classList.add('down'); ask(on); held = { el, off, t: setInterval(() => ask(on), 350) }; };   // LAMP lets go by itself when it stops hearing this
  document.addEventListener('pointerdown', e => { const p = e.target.closest('.pad[data-kind=flash]'), f = e.target.closest('#fog'); if (p) hold(p, { flash: { id: p.dataset.look, on: true } }, { flash: { id: p.dataset.look, on: false } }); else if (f) hold(f, { fog: true }, { fog: false }); });
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, let_go); document.addEventListener('contextmenu', e => { if (e.target.closest('.pad,#fog,#pads')) e.preventDefault(); });
  document.addEventListener('keydown', e => { if (e.repeat || ![' ', 'Enter'].includes(e.key)) return; const p = e.target.closest('.pad[data-kind=flash]'), f = e.target.closest('#fog'); if (p) hold(p, { flash: { id: p.dataset.look, on: true } }, { flash: { id: p.dataset.look, on: false } }); else if (f) hold(f, { fog: true }, { fog: false }); }); document.addEventListener('keyup', let_go);
  function look(v) { view = v; keep('lightview', v); for (const k of ['sets', 'lamps', 'levels']) $('v_' + k).hidden = k !== v; for (const b of $('tabs').children) { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } $('main').scrollTop = 0; say({ type: 'light', watch: v === 'lamps' }); if (S) draw(); }
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) look(b.dataset.v); };
  $('p_sets').onclick = e => { const b = e.target.closest('.pad'); if (b && b.dataset.kind !== 'flash') ask({ play: b.dataset.look }); };
  for (const k of ['auto', 'black', 'hold']) $(k).onclick = () => ask({ [k]: !S.now[k] }); $('panic').onclick = () => ask({ panic: !S.now.panic }); $('calm').querySelector('button').onclick = () => ask({ panic: false });
  document.addEventListener('input', e => { const r = e.target; if (r.type !== 'range') return; shade(r); touched[r.id] = Date.now() + 700; const v = r.value / 100; if (r.id === 'f_bright') soon(r.id, { hand: { ids: ids(), v: { i: v } } }); else if (r.dataset.g) { const g = groups().filter(([, l]) => !l.every(id => light(id).house))[+r.dataset.g]; if (g) soon(r.id, { level: { ids: g[1], v } }); } else soon(r.id, { [r.id.slice(2)]: v }); });
  $('chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; const l = b.dataset.all ? lamps().map(f => f.id) : b.dataset.none ? [] : groups()[+b.dataset.group][1]; sel = new Set(l.length === sel.size && l.every(id => sel.has(id)) ? [] : l); touched.f_bright = 0; draw(); };
  $('plan').onclick = e => { const g = e.target.closest('.lamp'); if (g) { const id = g.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); touched.f_bright = 0; return draw(); } const c = chosen(); if (!c.length || hangs) return; const m = $('plan').getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m), x = +X(p.x).toFixed(2), z = +X(p.y).toFixed(2); if (Math.abs(x) > S.room.w / 2 || z < -S.room.sd - .5 || z > S.room.d) return; pressed = 0; shine(c, [x, tallAt(x, z), z]); };
  $('pads').onclick = e => { const b = e.target.closest('button'); if (b) { const [x, y, u] = b.dataset.m.split(',').map(Number); nudge(x, y, u); } };
  $('face').onclick = e => { const b = e.target.closest('button'); if (b) { back = b.dataset.b === '1'; keep('lightback', back ? '1' : ''); draw(); } }; $('what').onclick = e => { const b = e.target.closest('button'); if (b) { hangs = b.dataset.h === '1'; draw(); } }; $('tall').onclick = e => { const b = e.target.closest('button'); if (b) { high = b.dataset.t === '1'; draw(); } };
  $('cols').onclick = e => { const b = e.target.closest('button'); if (b) ask({ hand: { ids: ids(), v: { c: b.dataset.c, ...(+$('f_bright').value < 1 ? { i: 1 } : {}) } } }); }; let n = 0; $('who').onclick = e => { if (!e.target.closest('[data-do=blink]')) return; const l = ids(); ask({ which: l[n++ % l.length] }); };
  $('save').onclick = () => ask({ save: { id: S.now.scene } }); $('drop').onclick = () => ask({ drop: 1 }); $('undo').onclick = () => { ask({ undo: 1 }); $('more').close(); };

  // ---- the small menu of this phone
  const zoom = z => { keep('lightsize', z === 1 ? '' : String(z)); document.documentElement.style.setProperty('--tz', z); for (const b of $('size').children) { const on = +b.dataset.z === z; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }, tone = l => { keep('lighttone', l ? 'light' : ''); document.documentElement.classList.toggle('light', l); for (const b of $('tone').children) { const on = (b.dataset.l === '1') === l; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
  zoom(+keep('lightsize') || 1); tone(keep('lighttone') === 'light'); $('size').onclick = e => { const b = e.target.closest('button'); if (b) zoom(+b.dataset.z); }; $('tone').onclick = e => { const b = e.target.closest('button'); if (b) tone(b.dataset.l === '1'); };
  $('dots').onclick = () => { $('undo').disabled = !(S && S.undo); $('more').showModal(); }; $('more').onclick = e => { if (e.target === $('more')) $('more').close(); }; $('out').onclick = () => { say({ type: 'light', leave: true }); keep('lightpin', ''); location.reload(); };
  open(); if (!pin) $('pin').focus();
  Phone.line(() => ws); Phone.at('light'); const h = $('tohome'); h.textContent = T('Home'); h.hidden = !Phone.touch; h.onclick = () => { location.href = '/app#home'; };
})();
