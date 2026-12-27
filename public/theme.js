// App theme: follows the system unless set to Dark or Light (Settings > Display). Screens and the musician view are not affected.
(() => {
  const d = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement;
  const ap = () => { const m = localStorage.gtheme || 'system'; root.dataset.theme = m === 'system' ? (d.matches ? 'dark' : 'light') : m; };
  // "Sunday Coffee": the off-white and deep brown of the start-up window, in place of the usual colours
  const css = document.createElement('style'), C = 'html[data-look=coffee]';
  css.textContent = C + '[data-theme=light]{--bg:#f6f1e8;--p:#fffaf2;--b:#e3d8c6;--t:#2b211c;--m:#6b625b;--a:#7a4a2b;--s1:#efe6d8;--s2:#f2ebdf;--s3:#e9ddcb;--b2:#c9b79f;--l1:#eadfce;--l2:#ddcbb2;--l3:#f3e3c8}' +
    C + '[data-theme=dark]{--bg:#211813;--p:#2b211c;--b:#47382e;--t:#f6f1e8;--m:#bcac9c;--a:#d9a066;--s1:#3a2d25;--s2:#32261f;--s3:#42332a;--b2:#66503f;--l1:#46362b;--l2:#57422f;--l3:#4a3620}' +
    C + '[data-theme=light] :is(button.on,.steps button.on b){color:#fffaf2}' + C + '[data-theme=dark] :is(button.on,.steps button.on b){color:#2b1d14}' +
    C + ' #rail{background:var(--p);box-shadow:none}' + C + ' #rail button.on{background:var(--s1);color:var(--a)}' + C + ' .glide{background:var(--s1);box-shadow:inset 0 0 0 1px var(--b)}';
  document.head.append(css);
  const look = () => { root.dataset.look = localStorage.glook || ''; }; look(); window.setLook = v => { localStorage.glook = v; look(); };
  ap(); d.addEventListener('change', ap); window.setTheme = m => { localStorage.gtheme = m; ap(); };
})();
