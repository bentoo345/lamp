// What the band sees on the musicians' page (v3.5): the key that comes next, with "Not ready"; the section that goes round; and the count-in. What people say to each other is in team.js.
window.Band = (() => {
  if (window !== top) return { state() {} };   // the preview in Settings
  const E = Chords.esc, T = t => I18N.t(t);
  let s = null, wasKey = '', wasRise = false, songId = 0, nowT = 0;
  const css = document.createElement('style'); css.textContent = `
#rise,#round{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:8px 14px;font:700 19px/1.25 -apple-system,BlinkMacSystemFont,Inter,sans-serif}#rise{background:#5b3fb5;color:#fff}#rise small{font-weight:500;font-size:16px}#rise button{font:inherit;font-size:16px;min-height:44px;padding:0 16px;border:0;border-radius:22px;background:#fff;color:#33206f}#rise.now{background:#1f7a4d}#round{background:#1d2026;color:var(--md);border-bottom:1px solid #2c313a;font-size:16px;padding:5px 14px}
#cin{position:fixed;inset:0;z-index:70;display:grid;place-items:center;pointer-events:none;background:#14161acc;color:#fff;font:800 min(62vmin,420px)/1 -apple-system,BlinkMacSystemFont,Inter,sans-serif;font-variant-numeric:tabular-nums}#cin.one{color:var(--a)}`;
  document.head.append(css); const add = (tag, i, more = {}) => { const e = document.createElement(tag); e.id = i; e.hidden = true; Object.assign(e, more); document.body.append(e); return e; };
  const rise = add('div', 'rise'), round = add('div', 'round'), cin = add('div', 'cin'); $('over').append(rise, round);
  rise.setAttribute('role', 'status'); cin.setAttribute('aria-hidden', 'true'); cin.dataset.raw = '';
  // ---- what everybody sees
  const mine = k => { if (!P.chords || P.nash) return ''; const n = (P.t || 0) - (P.cp || 0), y = Chords.tr(k, n, Chords.useFlat(k, n)); return y === k ? '' : ' · ' + T('for you {}').replace('{}', y) + (P.cp ? ', ' + T('capo {}').replace('{}', P.cp) : ''); };
  let beat = 0; function count(c) {   // 1 2 3 4, by the clock of the LAMP computer
    clearInterval(beat); beat = 0; cin.hidden = true; if (!c || pr) return; const f = () => { const t = Date.now() + (off_() || 0), n = Math.floor((t - c.t0) * c.bpm / 60000); if (t >= c.end) { clearInterval(beat); beat = 0; cin.hidden = true; return; } if (n < 0) return; cin.hidden = false; if (cin.textContent !== String(n + 1)) { cin.textContent = n + 1; cin.className = n ? '' : 'one'; } }; f(); beat = setInterval(f, 25);
  }
  const off_ = () => Chords.off; let counted = 0;
  function state(m) {
    s = m; if (!s) return; const r = !pr && s.song && s.rise, md = MD.here(), k = s.song ? s.song.key : '';
    if (s.song && s.song.id === songId && wasRise && !s.rise && k !== wasKey) { nowT = Date.now() + 5000; setTimeout(() => state(s), 5050); } if (!s.song || s.song.id !== songId) nowT = 0;
    songId = s.song ? s.song.id : 0; wasKey = k; wasRise = !!r;
    const now = !r && Date.now() < nowT, h = r ? `<span>${T('Next part in {}').replace('{}', `<b data-raw>${E(r.key)}</b>`)}<small>${E(mine(r.key))}</small></span>` + (md ? '' : r.hold ? `<small>${T('Waiting: {} is not ready').replace('{}', E(T(r.hold)))}</small>` : s.asks ? `<button>${T('Not ready')}</button>` : '') : now ? `<span>${T('Now in {}').replace('{}', `<b data-raw>${E(k)}</b>`)}<small>${E(mine(k))}</small></span>` : '';
    rise.hidden = !h; rise.className = now ? 'now' : ''; if (rise.dataset.h !== h) { rise.innerHTML = h; rise.dataset.h = h; }
    const l = !pr && s.loop && !s.cued ? s.loop.name : ''; round.hidden = !l; if (round.dataset.h !== l) { round.dataset.h = l; round.innerHTML = '<span>↻ ' + T('Repeating {}').replace('{}', `<span data-raw>${E(l)}</span>`) + '</span>'; }
    if ((s.count ? s.count.t0 : 0) !== counted) { counted = s.count ? s.count.t0 : 0; count(s.count); metro(); if (s.count) setTimeout(metro, Math.max(0, s.count.end - 60 - Date.now() - (off_() || 0))); }
  }
  rise.onclick = e => { if (e.target.closest('button')) Team.say({ n: 1 }); };
  return { state };
})();
