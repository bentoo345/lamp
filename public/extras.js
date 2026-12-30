// Settings, AI, Listening: on computers that cannot recognise speech by themselves (Windows, Linux, older Macs), LAMP can fetch what it needs (packs.js). No other program to install; Remove takes it away again.
window.Extras = (() => {
  const post = b => api('/api/extras', { method: 'POST', body: JSON.stringify(b) }); let st = null;
  const TEXT = { small: ['Small', 'Good for clear speech and a microphone close by.'], best: ['Best', 'Hears much better in a noisy room, with accents and with mumbling, and writes full stops and commas. For a computer with 16 GB of memory.'] };
  const WHY = { net: 'The download stopped. Check the internet and press Add again: it carries on where it was.', check: 'A file did not arrive whole, so it was not used. Press Add again.', space: 'There is not enough free space on this computer.', write: 'LAMP could not write or remove its files. Stop listening, then try again.' };
  function draw(s) {
    if (!s) return; st = { ...st, ...s }; if (!st.can && !st.own) return void ($('#xt_l').innerHTML = `<p class="m">${E(I18N.t('Not possible on this kind of computer yet.'))}</p>`);
    if (st.own) return void ($('#xt_l').innerHTML = `<p class="m"><b style="color:#2e9e63">${E(I18N.t('✓ Built into this Mac. Nothing to add.'))}</b></p>`);
    const b = st.busy; $('#xt_l').innerHTML = st.list.map(x => { const [n, t] = TEXT[x.id], now = b && b.id === x.id; return `<div class="xr"><div><b>${E(I18N.t(n))}</b>${st.model === x.id ? ` <span class="pill">${E(I18N.t('In use'))}</span>` : ''}<p class="m">${E(I18N.t(t))}</p>${now ? `<progress max="${b.all}" value="${b.got}"></progress><p class="m" data-raw>${b.got} / ${b.all} MB</p>` : ''}</div>`
      + (now ? `<button data-x="stop">${E(I18N.t('Stop'))}</button>` : x.here ? `<button data-x="remove" data-id="${x.id}">${E(I18N.t('Remove'))}</button>` : `<button data-x="add" data-id="${x.id}" ${b ? 'disabled' : ''} class="${st.model ? '' : 'on'}">${E(I18N.t('Add ({} MB)').replace('{}', x.mb))}</button>`) + '</div>'; }).join('')
      + (st.why ? `<p class="m" role="alert"><b>${E(I18N.t(WHY[st.why] || WHY.net))}</b></p>` : '');
  }
  $('#xt_l').onclick = async e => { const b = e.target.closest('button'); if (!b) return; b.disabled = true; const x = b.dataset.x; draw(await post(x === 'add' ? { add: b.dataset.id } : x === 'stop' ? { cancel: true } : { remove: b.dataset.id })); };
  const load = () => api('/api/extras').then(draw).catch(() => {}); load();
  return { draw, load, get can() { return !!st && st.can && !st.own; } };
})();
