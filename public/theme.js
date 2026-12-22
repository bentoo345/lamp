// App theme: follows the system unless set to Dark or Light (Settings > Display). Screens and the musician view are not affected.
(() => {
  const d = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement;
  const ap = () => { const m = localStorage.gtheme || 'system'; root.dataset.theme = m === 'system' ? (d.matches ? 'dark' : 'light') : m; };
  ap(); d.addEventListener('change', ap); window.setTheme = m => { localStorage.gtheme = m; ap(); };
})();
