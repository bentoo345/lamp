// The start page (v4.1.1): what is this computer for today? Presentation, Lights, or working with another computer. Only in the app itself. The answer can be kept, and changed in Settings > General.
(() => {
  const inApp = !AWAY && window.lamp && lamp.openPart; let keep = ''; try { keep = localStorage.startWith || ''; } catch {}
  const set = v => { keep = v; try { localStorage.startWith = v; } catch {} }, go = p => Parts.show(p === 'lights' ? 'lights' : 'slides');
  const row = document.createElement('label'); row.innerHTML = 'When LAMP opens <select id="ge_start"><option value="">Ask</option><option value="slides">Presentation</option><option value="lights">Lights</option></select>'; if (inApp) $('#ge_clk').closest('div').append(row); const pick = row.querySelector('select'); pick.value = keep; pick.onchange = () => set(pick.value);
  const I = d => `<svg viewBox="0 0 48 48" width="56" height="56" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const LOGO = () => { const [a, b] = document.querySelectorAll('header svg'), d = document.createElement('div'); d.className = 'splogo'; d.append(a.cloneNode(true), b.cloneNode(true)); return d; };
  function show(first) {
    const d = document.createElement('dialog'); d.id = 'startpage'; d.oncancel = e => { if (!first) return; e.preventDefault(); }; d.onclose = () => d.remove();
    const choose = () => {
      const card = (p, icon, name, text, off) => `<button data-p="${p}"${off ? ' disabled' : ''}>${I(icon)}<b>${name}</b><span>${text}</span></button>`;
      d.innerHTML = `<h2>What are you doing today?</h2><div class="spc">${card('slides', '<rect x="5" y="8" width="38" height="25" rx="3"/><path d="M24 33v8M16 41h16M13 17h22M17 24h14"/>', 'Presentation', 'Songs, slides, Bible, media and chords')}${card('lights', '<path d="M17 6h14l3 11H14z"/><path d="M15 21 6 42M24 21v21M33 21l9 21"/>', 'Lights', 'Stage lights that follow the slides')}${card('sound', '<path d="M12 7v34M24 7v34M36 7v34"/><rect x="7" y="25" width="10" height="7" rx="2"/><rect x="19" y="13" width="10" height="7" rx="2"/><rect x="31" y="29" width="10" height="7" rx="2"/>', 'Mixing', 'Coming later', 1)}</div>
        <p class="m">One computer can do both: change between them at the top of the window.</p><button id="spj" class="lk3">Work with another computer…</button><label><input type="checkbox"> Always start like this</label>`; d.prepend(LOGO());
      d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'spj') return join(); if (d.querySelector('input').checked) { set(b.dataset.p); pick.value = keep; } d.close(); go(b.dataset.p); };
    };
    // the other computers on this network that let others join (server/find.js). Its own page then asks for the PIN, in this same window
    const join = async () => {
      const open = o => { location.href = `http://${o.at}/join.html#${encodeURIComponent(me + '|' + location.host)}`; }; let me = '';
      d.innerHTML = `<h2>Work with another computer</h2><p class="m">Both computers must be on the same network. On the main computer: Settings, Connections, Computer, then tick Allow another computer.</p><div class="spl" role="status">Looking…</div><form class="spf"><input placeholder="Or type its address" aria-label="Or type its address" autocomplete="off" spellcheck="false" maxlength="80"><button>Connect</button></form><p class="warn" role="alert"></p><button id="spb" class="lk3">‹ Back</button>`; d.prepend(LOGO());
      const box = d.querySelector('.spl'), err = d.querySelector('.warn'), ask = o => api('/api/desks/find', { method: 'POST', body: JSON.stringify(o) }).catch(() => ({})); let list = [];
      d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'spb') return first ? choose() : d.close(); if (b.dataset.i) open(list[b.dataset.i]); if (b.dataset.again) look(); };
      const look = async () => { box.textContent = I18N.t('Looking…'); const r = await ask({}); me = r.me || ''; list = r.list || []; if (!box.isConnected) return; box.innerHTML = list.map((o, i) => `<button data-i="${i}">${I('<rect x="7" y="9" width="34" height="23" rx="3"/><path d="M3 39h42"/>')}<b data-raw>${E(o.name)}</b><span data-raw>${E(o.at)}</span></button>`).join('') || '<p class="m">No other LAMP was found.</p>'; box.insertAdjacentHTML('beforeend', '<button data-again="1" class="lk3">Look again</button>'); };
      d.querySelector('form').onsubmit = async e => { e.preventDefault(); err.textContent = ''; const r = await ask({ at: d.querySelector('input').value }); if (r.one) open(r.one); else err.textContent = I18N.t('No LAMP answers at that address.'); }; look();
    };
    first ? choose() : join(); document.body.append(d); d.showModal();
  }
  window.StartPage = { show: () => show(true), join: () => show(false) }; if (inApp && !Parts.back) keep ? Parts.ready.then(() => go(keep)) : show(true);
})();
