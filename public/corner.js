// The one button in the corner of the musicians' page and the phone remote. It opens a small menu: setlist, music director, remote, light or dark; while the MD's panel is open, what belongs to that (public/md.js).
window.Corner = (() => {
  if (window !== top) return { items() {}, close() {} };   // the preview in Settings
  const css = document.createElement('style'), box = document.createElement('div'), T = t => window.I18N ? I18N.t(t) : t; let open = false, extra = () => null, timer = 0;
  // a spring, as on an iPhone: a little past the mark and back
  css.textContent = `:root{--spr:linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017 19.4%,1.067 22.4%,1.089 26.2%,1.077 31.3%,1.014 45.4%,.995 54.8%,1.001 74%,1)}
#cn{position:fixed;inset:0;z-index:80;pointer-events:none;font:17px -apple-system,BlinkMacSystemFont,Inter,sans-serif}#cn button{font:inherit;color:#f2f3f5;border:0;background:none;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#cnv{position:absolute;inset:0;background:#0006;opacity:0;transition:opacity .25s}#cn.on #cnv{opacity:1;pointer-events:auto}
#cnb{position:absolute;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(10px + var(--cnup,0px) + env(safe-area-inset-bottom,0px));width:50px;height:50px;border-radius:25px;pointer-events:auto;padding:0}
#cn :is(#cnb,#cnm){background:#2d3139e8;-webkit-backdrop-filter:blur(22px) saturate(1.7);backdrop-filter:blur(22px) saturate(1.7);box-shadow:0 0 0 .5px #fff3 inset,0 8px 30px #0007}
#cnb{transition:transform .5s var(--spr),background .2s}#cnb:active{transform:scale(.86);transition-duration:.12s}#cnb i{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:3px;background:#f2f3f5;transition:transform .45s var(--spr),width .25s,height .25s,margin .25s,opacity .15s}#cnb i:nth-child(1){transform:translateX(-9px)}#cnb i:nth-child(3){transform:translateX(9px)}
#cn.on #cnb i:nth-child(1),#cn.on #cnb i:nth-child(3){width:20px;height:2.5px;margin:-1.25px -10px}#cn.on #cnb i:nth-child(1){transform:rotate(45deg)}#cn.on #cnb i:nth-child(3){transform:rotate(-45deg)}#cn.on #cnb i:nth-child(2){opacity:0}
#cnm{position:absolute;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(70px + var(--cnup,0px) + env(safe-area-inset-bottom,0px));width:min(270px,calc(100vw - 20px));max-height:calc(100vh - 90px - var(--cnup,0px));overflow:auto;border-radius:20px;transform-origin:calc(100% - 25px) calc(100% + 30px);transform:scale(.12);opacity:0;visibility:hidden;transition:transform .22s cubic-bezier(.4,0,1,1),opacity .16s .04s,visibility 0s .24s}
#cn.on #cnm{transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:transform .55s var(--spr),opacity .12s}
#cnm button{border-radius:0;display:flex;align-items:center;gap:14px;width:100%;min-height:52px;padding:0 18px;text-align:left;opacity:0;transform:translateY(12px)}#cn.on #cnm button{opacity:1;transform:none;transition:transform .5s var(--spr) calc(40ms + var(--n)*28ms),opacity .2s calc(40ms + var(--n)*28ms)}#cnm button+button{box-shadow:0 .5px 0 #fff2 inset}#cnm button:active{background:#fff2}#cnm span{flex:1}#cnm svg{flex:none;width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#cnm .hot{color:#58dcc3}#cn button:focus-visible{outline:2px solid var(--a);outline-offset:-3px}
@media(prefers-reduced-motion:reduce){#cn *{transition-duration:.01s!important;transition-delay:0s!important}}`;
  const ICON = {
    list: '<path d="M8 6h12M8 12h12M8 18h12M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', md: '<path d="M4 20 16.5 7.5"/><circle cx="4.5" cy="19.5" r="1.8" fill="currentColor"/><path d="M14 3.5c2 .2 3.500 1.200 4.300 2.700M18.500 11c1-.8 1.700-2 1.800-3.400"/>',
    remote: '<rect x="7" y="2.500" width="10" height="19" rx="3"/><circle cx="12" cy="8" r="2"/><path d="M12 14h.01M12 17.500h.01"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>', moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
    chart: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', key: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', mic: '<rect x="9" y="2.500" width="6" height="11.500" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3.500"/>', pedal: '<path d="M3 19h18M5 19l13-9 2 3-6 6"/>', out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>' };
  document.head.append(css); box.id = 'cn'; box.innerHTML = '<div id="cnv"></div><div id="cnm" role="menu"></div><button id="cnb" aria-haspopup="menu" aria-expanded="false"><i></i><i></i><i></i></button>'; document.body.append(box);
  const btn = box.querySelector('#cnb'), menu = box.querySelector('#cnm'), light = () => localStorage.gstage === 'light', theme = () => location.pathname.startsWith('/remote') ? 0 : document.documentElement.classList.toggle('light', light()); theme(); btn.setAttribute('aria-label', 'Menu');
  // [id, name, icon, what it does, highlighted]
  const usual = () => [ph().setlist && ['setlist', 'Setlist', 'list', setlist], MD.on() && ['md', 'Music director', 'md', () => MD.show(), MD.signed()], narrow() && st && st.song && ['keys', 'Key and text size', 'key', () => { document.body.classList.toggle('keys'); render(); }, document.body.classList.contains('keys')], ['remote', 'Remote', 'remote', () => { location.href = '/remote.html'; }], mode()], mode = () => ['theme', light() ? 'Dark mode' : 'Light mode', light() ? 'moon' : 'sun', () => { localStorage.gstage = light() ? 'dark' : 'light'; theme(); }];
  let list = [];
  function set(on, keys) {
    if (on === open) return; open = on; clearTimeout(timer);
    if (on) { list = (extra(mode) || usual()).filter(Boolean); menu.innerHTML = list.map(([id, name, icon, , hot], n) => `<button role="menuitem" data-m="${id}" style="--n:${list.length - 1 - n}"${hot ? ' class="hot"' : ''}><span>${T(name)}</span><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg></button>`).join(''); void menu.offsetWidth; }
    box.classList.toggle('on', on); btn.setAttribute('aria-expanded', on); if (on && keys) menu.querySelector('button').focus(); if (!on && menu.contains(document.activeElement)) btn.focus();
  }
  btn.onclick = e => set(!open, e.detail === 0); box.querySelector('#cnv').onclick = () => set(false);
  menu.onclick = e => { const b = e.target.closest('button'), x = b && list.find(l => l[0] === b.dataset.m); if (!x) return; set(false); x[3](); };
  addEventListener('keydown', e => {
    if (!open) return; if (e.key === 'Escape') { e.stopImmediatePropagation(); return set(false); } const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); e.stopImmediatePropagation(); const l = [...menu.children], at = l.indexOf(document.activeElement); l[(at + d + l.length) % l.length].focus();
  }, true);
  return { items: f => { extra = f; }, close: () => set(false) };
})();
