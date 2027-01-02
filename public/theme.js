// App theme: follows the system unless set to Dark or Light (Settings > General). Screens and the musician view are not affected.
// Colour schemes ("looks") each have a light and a dark side. To add one, add a line to LOOKS: nothing else needs changing.
(() => {
  // [background, panel, border, text, muted text, accent]. All names but LAMP Classic come from the Bible (Ben, 2027-01-02); the ids are older and stay, because each computer keeps its choice by id. The first repeats the colours in operator.html, for the previews only.
  const LOOKS = [
    { id: '', name: 'LAMP Classic', note: 'Charcoal and amber', light: ['#f3f4f6', '#ffffff', '#d8dce3', '#1c2026', '#5d6675', '#b9770e'], dark: ['#14161a', '#1d2026', '#2c313a', '#e8eaed', '#8b93a1', '#e0a63a'] },
    { id: 'coffee', name: 'Milk and Honey', note: 'Cream and coffee by day, plum by night', light: ['#f6f1e8', '#fffaf2', '#e3d8c6', '#2b211c', '#6b625b', '#7a4a2b'], dark: ['#221b26', '#2d2433', '#463a4e', '#f3eadc', '#b9aeb8', '#ffb02e'] },
    { id: 'mocha', name: 'Cedars of Lebanon', note: 'Latte and roasted brown', light: ['#eee3d3', '#f9f0e2', '#d8c6ab', '#3a281c', '#6f5b49', '#8f5524'], dark: ['#211813', '#2b211c', '#47382e', '#f6f1e8', '#bcac9c', '#d9a066'] },
    { id: 'olive', name: 'Mount of Olives', note: 'Sage and leaf green', light: ['#f2f3ea', '#fcfdf5', '#d9dcc8', '#252b1c', '#5f664f', '#4f6a27'], dark: ['#171b14', '#20261c', '#394232', '#eef1e4', '#a4ad92', '#b5cc6a'] },
    { id: 'waters', name: 'Still Waters', note: 'Mist and deep teal', light: ['#eef4f6', '#fbfeff', '#cfdfe4', '#12272f', '#4d6b75', '#13677d'], dark: ['#0f1b21', '#16262e', '#2a414c', '#e5f2f5', '#8fabb5', '#5cc8d8'] },
    { id: 'rose', name: 'Rose of Sharon', note: 'Blush and wine', light: ['#f9f0f1', '#fffafb', '#ead3d7', '#33191f', '#7d5b63', '#9c3450'], dark: ['#1f1418', '#2a1b21', '#46303a', '#f8e9ec', '#b99aa2', '#f08ca0'] },
    { id: 'aurora', name: 'Lydia’s Purple', note: 'Lilac and deep violet', light: ['#f2f1fa', '#fcfbff', '#d9d5ec', '#1f1a33', '#5f5879', '#5b3fb0'], dark: ['#141221', '#1c1930', '#353052', '#ece9f8', '#a39dbf', '#a78bfa'] },
    { id: 'ember', name: 'Burning Bush', note: 'Warm clay and glowing ember', light: ['#faf1ec', '#fffaf7', '#ecd5c9', '#331d14', '#7a5a4c', '#a93a14'], dark: ['#1d1412', '#281b18', '#4a312a', '#faebe5', '#bd9f95', '#ff8552'] },
    { id: 'star', name: 'Morning Star', note: 'Dawn sky and midnight blue', light: ['#eff3fb', '#fbfcff', '#cfd9ee', '#141f38', '#52607d', '#2450b0'], dark: ['#0e1526', '#151e34', '#2b3a5c', '#e6ecfa', '#94a3c4', '#7eaaff'] },
  ];
  // for people who see poorly (access.js, Settings > General > Accessibility): it takes the place of the chosen scheme, which is kept
  const HIGH = { id: 'contrast', light: ['#ffffff', '#ffffff', '#5a5a5a', '#000000', '#2e2e2e', '#6b3600'], dark: ['#000000', '#000000', '#a6a6a6', '#ffffff', '#dedede', '#ffd84a'] };
  const d = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement;
  const ap = () => { const m = localStorage.gtheme || 'system'; root.dataset.theme = m === 'system' ? (d.matches ? 'dark' : 'light') : m; };
  const mix = (a, pc, b) => `color-mix(in srgb,${a} ${pc}%,${b})`;
  const vars = ([bg, p, b, t, m, a]) => `--bg:${bg};--p:${p};--b:${b};--t:${t};--m:${m};--a:${a};--s1:${mix(t, 8, p)};--s2:${mix(t, 5, p)};--s3:${mix(t, 12, p)};--b2:${mix(t, 25, b)};--l1:${mix(a, 12, p)};--l2:${mix(a, 24, p)};--l3:${mix(a, 16, p)}`;
  const css = document.createElement('style'), C = 'html[data-look]:not([data-look=""])';
  css.textContent = [...LOOKS, HIGH].filter(l => l.id).map(l => `html[data-look=${l.id}][data-theme=light]{${vars(l.light)}}html[data-look=${l.id}][data-theme=dark]{${vars(l.dark)}}`).join('') +
    `${C}{--on:var(--bg)}${C} #rail{background:var(--p);box-shadow:none}${C} #rail button.on{background:var(--s1);color:var(--a)}${C} .glide{background:var(--s1);box-shadow:inset 0 0 0 1px var(--b)}`;
  document.head.append(css);
  let high = false;
  const look = () => { root.dataset.look = high ? HIGH.id : LOOKS.some(l => l.id === localStorage.glook) ? localStorage.glook : ''; };
  window.LOOKS = LOOKS; window.lookNow = () => high ? HIGH : LOOKS.find(l => l.id === (localStorage.glook || '')) || LOOKS[0]; window.setContrast = on => { high = on; look(); }; window.setLook = v => { localStorage.glook = v; look(); };
  // Lights, in the same window or its own, has no access.js: it takes high contrast and "no movement" from here
  const more = matchMedia('(prefers-contrast: more)'), less = matchMedia('(prefers-reduced-motion: reduce)'), still = () => { if (root.dataset.part !== 'lights') return; let o = {}; try { o = JSON.parse(localStorage.gaccess || '{}') || {}; } catch {} const is = (v, sys) => v ? v === 'on' : sys.matches; high = is(o.contrast, more); root.toggleAttribute('data-still', is(o.move, less)); };
  const all = () => { still(); look(); ap(); };
  all(); for (const m of [d, more, less]) m.addEventListener('change', all); window.setTheme = m => { localStorage.gtheme = m; ap(); };
  addEventListener('storage', e => { if (!e.key || ['gtheme', 'glook', 'gaccess'].includes(e.key)) all(); });   // changed in LAMP's other page or window
})();
