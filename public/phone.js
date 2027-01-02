// What the five phone pages (chords, music director, worship leader, remote, lights) have in common as an app on the Home Screen: LAMP's line, the screen that stays on, how touch feels, and the page to open next time.
window.Phone = (() => {
  const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window, app = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches, root = document.documentElement, T = s => window.I18N ? I18N.t(s) : s;
  const ua = navigator.userAgent, dev = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || /Macintosh/.test(ua) && touch ? 'iPad' : /Android/.test(ua) ? /Mobile/.test(ua) ? 'Android phone' : 'Android tablet' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows computer' : 'Phone';
  if (window !== top) return { line() {}, at() {}, touch, app, dev, wide: () => false };   // the preview in Settings
  if (/[?&]k=\d/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);   // the code is in the browser's own keeping now (server/door.js)
  const css = document.createElement('style'), bar = document.createElement('div'); css.textContent = `html,body{overscroll-behavior:none}body{-webkit-tap-highlight-color:transparent}button,select,label,a{touch-action:manipulation;-webkit-touch-callout:none}button{-webkit-user-select:none;user-select:none}
#phl{position:fixed;z-index:95;left:50%;top:calc(8px + env(safe-area-inset-top,0px));transform:translate(-50%,-160%);width:max-content;max-width:min(340px,calc(100vw - 24px));box-sizing:border-box;display:flex;gap:11px;align-items:center;padding:11px 18px 11px 14px;border-radius:22px;background:#2d3139;color:#f2f3f5;box-shadow:0 0 0 .5px #fff3 inset,0 10px 34px #000a;font:600 16px/1.3 -apple-system,BlinkMacSystemFont,Inter,sans-serif;visibility:hidden;transition:transform .3s ease,visibility 0s .3s}
#phl.up{transform:translate(-50%,0);visibility:visible;transition:transform .35s ease}#phl button{flex:none;font:inherit;border:0;border-radius:16px;min-height:44px;padding:0 16px;background:#ffb02e;color:#14161a}#phl button[hidden]{display:none}#phl small{display:block;font-size:14px;font-weight:400;color:#b6bdc9}#phl small:empty{display:none}#phl i{flex:none;box-sizing:border-box;width:20px;height:20px;border-radius:50%;border:2.5px solid #fff3;border-top-color:#ffb02e;animation:phl 1s linear infinite}@keyframes phl{to{transform:rotate(1turn)}}#phl.ok i{animation:none;border-color:#3fbf6b;background:#3fbf6b}
@media(prefers-reduced-motion:reduce){#phl,#phl.up{transition:none}#phl i{animation-duration:4s}}`; document.head.append(css);
  bar.id = 'phl'; bar.setAttribute('role', 'status'); bar.innerHTML = '<i></i><div><span></span><small></small></div><button hidden></button>'; document.body.append(bar);
  const say = (a, b = '') => { const s = bar.querySelector('span'), m = bar.querySelector('small'); if (s.textContent !== T(a)) s.textContent = T(a); if (m.textContent !== (b && T(b))) m.textContent = b && T(b); };
  // the line: what is on the page stays, so that a band can play on. Each page joins again by itself; this only says so
  let since = Date.now(), lost = false, okT = 0, all = [], asked = 0, found = '', code = '';
  // the other addresses of the same computer, learnt while the line is good. Without a line they are tried in turn; the one where LAMP answers is offered, never opened unasked
  const learn = async () => { try { const j = await (await fetch('/app.json', { cache: 'no-store' })).json(); all = j.all || []; code = j.k || ''; if (j.in === false && !['/app', '/light', '/remote.html'].includes(location.pathname)) location.href = '/app#code'; } catch {} };
  const there = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 2500); try { return await (await fetch(u + '/app.ok', { cache: 'no-store', signal: c.signal })).text() === 'LAMP'; } catch { return false; } finally { clearTimeout(t); } };
  const look = async () => { if (Date.now() - asked < 4000) return; asked = Date.now(); if (await there(location.origin)) return void learn(); const l = all.filter(u => u !== location.origin), on = await Promise.all(l.map(there)), u = l[on.indexOf(true)]; if (u && lost) { found = u; say('LAMP has another address', app && 'Delete this icon, then scan LAMP’s code and add it again.');   // an app on the Home Screen belongs to one address: another one would open inside the browser's own buttons, so it is not offered there
      go.textContent = T('Open'); go.hidden = app; } }, go = bar.querySelector('button');
  go.onclick = () => { location.href = found + location.pathname + (code ? '?k=' + code : '') + location.hash; };
  function line(get) {
    learn();
    setInterval(() => {
      if (document.hidden) { since = Date.now(); return; } const w = get(), up = !!w && w.readyState === 1, now = Date.now();
      if (up) { since = now; if (lost) { lost = false; found = ''; go.hidden = true; learn(); say('Connected'); bar.classList.add('ok'); clearTimeout(okT); okT = setTimeout(() => bar.classList.remove('up'), 1300); } return; }
      if (now - since < 1800) return; clearTimeout(okT); lost = true; if (now - since > 6000) look(); say(found ? 'LAMP has another address' : 'Looking for LAMP…', found ? app && 'Delete this icon, then scan LAMP’s code and add it again.' : now - since > 9000 ? 'Is LAMP open, and is this device on the same Wi-Fi?' : ''); bar.classList.remove('ok'); bar.classList.add('up');
    }, 600);
  }
  // the screen stays on. Browsers have a way of their own only on secure addresses, and LAMP's is not one. An iPhone also stays on while a video with a sound track plays that is not set to repeat (WebKit: HTMLMediaElement::shouldDisableSleep),
  // so a still, silent one plays, and is wound back before its end. It may begin with a touch only. 'ambient': music of another app goes on
  let lock = null, film = null; const awake = async () => {
    if (!touch || document.hidden) return; if (navigator.wakeLock) { if (lock && !lock.released) return; try { lock = await navigator.wakeLock.request('screen'); return; } catch {} }
    if (!film) { film = document.createElement('video'); film.src = '/awake.mp4'; film.playsInline = true; film.disableRemotePlayback = true; film.setAttribute('aria-hidden', 'true'); film.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;pointer-events:none'; film.ontimeupdate = () => { if (film.currentTime > 15) film.currentTime = .1; }; document.body.append(film); }
    if (!film.paused) return; try { if (navigator.audioSession && navigator.audioSession.type === 'auto') navigator.audioSession.type = 'ambient'; } catch {} film.play().catch(() => {});
  };
  for (const e of ['click', 'touchend']) document.addEventListener(e, awake, { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); else if (film) film.pause(); }); if (navigator.wakeLock) awake();
  return { line, there, touch, app, dev, at: p => { try { localStorage.lapp = p; } catch {} }, wide: () => touch && innerWidth >= 900 && innerWidth > innerHeight && innerHeight >= 500, get film() { return film; } };
})();
