// Shows a colour <select> as boxes filled with each colour; the select still holds the value
function swatches(sel) {
  const look = { yellow: ['#ffd23f', '#111'], red: ['#d93025', '#fff'], blue: ['#1a73e8', '#fff'] };
  const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin:6px 0';
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Message colour');
  const paint = () => [...row.children].forEach(b => {
    const on = b.value === sel.value; b.setAttribute('aria-pressed', on);
    b.textContent = (on ? '✓ ' : '') + b.dataset.name; b.style.outline = on ? '3px solid currentColor' : 'none'; b.style.outlineColor = on ? 'var(--t, #888)' : '';
  });
  for (const o of sel.options) {
    const b = document.createElement('button'), [bg, fg] = look[o.value];
    b.type = 'button'; b.value = o.value; b.dataset.name = o.text;
    b.style.cssText = `flex:1;min-height:36px;border:0;border-radius:8px;cursor:pointer;font-weight:700;background:${bg};color:${fg}`;
    b.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('change')); paint(); };
    row.append(b);
  }
  sel.hidden = true; sel.parentElement.after(row); paint();
}
