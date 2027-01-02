// The start page of LAMP on a phone (app.html): five things to do, and how to put the icon on the Home Screen. #home: always show the choice. #add: the three steps
(() => {
  const $ = id => document.getElementById(id), T = s => I18N.t(s), I = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, get = k => { try { return localStorage[k] || ''; } catch { return ''; } };
  const WHO = [
    ['chords', 'Play or sing', 'Chords and words', '/stage.html', '#ffb02e', '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'],
    ['md', 'Music director', 'Leads the band', '/stage.html#md', '#37c5ab', '<path d="M4 20 16.500 7.500"/><circle cx="4.500" cy="19.500" r="1.800" fill="currentColor"/><path d="M14 3.500c2 .2 3.500 1.200 4.300 2.700M18.500 11c1-.8 1.700-2 1.800-3.400"/>'],
    ['lead', 'Worship leader', 'Chooses what comes next', '/stage.html#lead', '#ff8fc7', '<circle cx="12" cy="7.500" r="3.500"/><path d="M5 20.500c.5-4.500 3-6.500 7-6.500s6.500 2 7 6.500"/>'],
    ['remote', 'Slides', 'The remote for the screen', '/remote.html', '#8fb4ff', '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/>'],
    ['light', 'Lights', 'The remote for the lights', '/light', '#c79bff', '<path d="M8 3h8l1.500 7h-11zM12 10v3M6 21l2.500-6M18 21l-2.500-6M12 21v-5"/>']];
  document.documentElement.classList.toggle('light', get('gstage') === 'light');
  const last = WHO.find(w => w[0] === get('lapp')); if (Phone.app && last && !/^#(home|add)$/.test(location.hash)) { location.replace(last[3]); return; }
  let on = null, up = true;
  const SHARE = '<path d="M12 15V3.500M8 7l4-3.500L16 7M7.500 10.500H6V20.500h12V10.500h-1.500"/>', PLUS = '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>', DOTS = '<path d="M12 5.500h.01M12 12h.01M12 18.500h.01" stroke-width="3"/>';
  const droid = /Android/i.test(navigator.userAgent), STEPS = droid ? [[I(DOTS), 'Open the browser’s menu', 'The three dots at the top'], [I(PLUS), 'Choose Add to Home screen', ''], ['', 'Press Add', 'LAMP is now beside your other apps']] : [[I(SHARE), 'Press Share', 'If you do not see it, press the three dots first'], [I(PLUS), 'Choose Add to Home Screen', 'Scroll down if you do not see it'], ['', 'Press Add', 'LAMP is now beside your other apps']];
  function draw() {
    const add = location.hash === '#add' && !Phone.app; const shut = !!on && on.in === false; $('code').hidden = !shut; $('home').hidden = add || shut; $('add').hidden = !add || shut; $('toadd').hidden = !Phone.touch || Phone.app;
    $('who').innerHTML = WHO.map(([id, name, what, , c, pic]) => { const off = on && on[id] === false; return `<button data-w="${id}" style="--c:${c}"${off ? ' class="off"' : ''}><i>${I(pic)}</i><b>${T(name)}</b><small>${T(off ? 'Switched off in LAMP' : what)}</small></button>`; }).join('');
    $('pc').textContent = !on ? '' : T(up ? 'Connected to {}' : 'Looking for {}…').replace('{}', on.home ? new URL(on.home).hostname.replace(/\.local$/, '') : location.hostname.replace(/\.local$/, '')); $('pc').classList.toggle('no', !up);
    $('steps').innerHTML = STEPS.map(([pic, a, b]) => `<li>${pic ? `<span>${pic}</span>` : '<img src="/app-180.png" alt="">'}<div><b>${T(a)}</b>${b ? `<small>${T(b)}</small>` : ''}</div></li>`).join(''); $('note').textContent = T('Then open LAMP from its icon, on the same Wi-Fi as the computer. A PIN has to be typed once more.');
  }
  $('who').onclick = e => { const b = e.target.closest('button'); if (b) location.href = WHO.find(w => w[0] === b.dataset.w)[3]; };
  // the icon keeps the address it was made at. A number such as 192.168.1.20 changes one day; the computer's own name does not, where this network knows it. So: ask there first, and go there if it answers
  const stay = async () => { if (!on || !on.home || new URL(on.home).host === location.host || /^(127\.|localhost)/.test(location.hostname)) return; if (await Phone.there(on.home) && location.hash === '#add') location.replace(on.home + '/app' + (on.k ? '?k=' + on.k : '') + '#add'); };
  $('ck').oninput = () => { const v = $('ck').value.replace(/\D/g, '').slice(0, 8); $('ck').value = v.length > 4 ? v.slice(0, 4) + ' ' + v.slice(4) : v; $('ce').textContent = ''; };
  $('cf').onsubmit = async e => { e.preventDefault(); const v = $('ck').value.replace(/\D/g, ''); if (v.length < 8) return $('ck').focus(); let j; try { j = await (await fetch('/app.json?k=' + v, { cache: 'no-store' })).json(); } catch { return; } if (j.in === false) { $('ce').textContent = T('That is not the code. After ten wrong tries, wait five minutes.'); return; } if (last) location.href = last[3]; else { on = j; location.hash = '#home'; draw(); } };
  $('toadd').onclick = () => { location.hash = '#add'; }; $('back').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#home'; }; addEventListener('hashchange', () => { draw(); scrollTo(0, 0); if (location.hash === '#add') stay(); });
  const ask = async () => { try { on = await (await fetch('/app.json', { cache: 'no-store' })).json(); I18N.set(on.lang); draw(); return true; } catch { return false; } };
  draw(); ask().then(ok => { if (ok && location.hash === '#add') stay(); }); setInterval(async () => { if (document.hidden) return; const was = up; up = await ask(); if (up !== was) draw(); }, 4000); Phone.line(() => ({ readyState: up ? 1 : 3 }));
})();
