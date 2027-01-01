// A PIN page: six boxes over one field, which connects by itself at the sixth number. Used by the remote, the music director, the worship leader and another computer.
window.PinBoxes = (field, row, ok, typed, done) => {
    const boxes = () => { const v = field.value = field.value.replace(/\D/g, '').slice(0, 6), on = document.activeElement === field; [...row.querySelectorAll('i')].forEach((b, i) => { b.textContent = v[i] || ''; b.className = on && i === Math.min(v.length, 5) ? 'at' : ''; }); ok.disabled = v.length < 6; return v; };
    field.oninput = () => { typed(); if (boxes().length === 6) done(); }; field.onfocus = field.onblur = boxes; field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); done(); } }; field.onclick = () => field.setSelectionRange(6, 6);
    return { boxes, no() { row.classList.remove('no'); void row.offsetWidth; row.classList.add('no'); field.focus(); } };
  };
