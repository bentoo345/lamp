// On a Mac: one highlight that flows between the buttons of the side column and of the Settings tabs (the main window, and Lights).
if (/Mac/.test(navigator.platform)) {
  document.documentElement.classList.add('mac');
  addEventListener('DOMContentLoaded', () => { for (const id of ['rail', 'st_tabs']) {
    const r = document.getElementById(id); if (!r) continue; const g = document.createElement('i'); g.className = 'glide'; r.appendChild(g); let last;
    const move = () => { const b = r.querySelector('button.on:not(#ask_btn)'); if (b && b !== last) { last = b; g.classList.add('moving'); setTimeout(() => g.classList.remove('moving'), 220); } if (b) Object.assign(g.style, { left: b.offsetLeft + 'px', top: b.offsetTop + 'px', width: b.offsetWidth + 'px', height: b.offsetHeight + 'px' }); };
    new MutationObserver(move).observe(r, { subtree: true, attributes: true, attributeFilter: ['class'] }); new ResizeObserver(move).observe(r); move();
  } });
}
