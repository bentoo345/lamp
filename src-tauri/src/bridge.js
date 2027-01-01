// Gives LAMP's pages the window controls (window.lamp) in the desktop app
(() => {
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return;
  const opts = (cmd, arg) => JSON.stringify({ cmd, arg });
  const send = (cmd, arg) => fetch('/api/shell', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: opts(cmd, arg) }).then(r => r.json()).then(d => d.r);
  // confirm() and alert() must wait for an answer, so this request is synchronous
  const ask = (cmd, m) => { const x = new XMLHttpRequest(); x.open('POST', '/api/shell', false); x.setRequestHeader('Content-Type', 'application/json'); x.send(opts(cmd, String(m))); return JSON.parse(x.responseText).r === true; };
  window.confirm = m => ask('confirm', m);
  window.alert = m => { ask('alert', m); };
  // Download progress: 0 to 99, 100 = installing, -1 = stopped
  let box;
  window.__lampUpdate = pct => {
    if (pct < 0) { if (box) box.remove(); box = null; return; }
    if (!box) {
      box = document.createElement('dialog');
      box.style.cssText = 'width:340px;padding:20px;border-radius:14px;border:1px solid var(--b);background:var(--bg);color:var(--t)';
      box.innerHTML = '<p style="margin:0 0 10px"></p><progress max="100" style="width:100%"></progress>';
      box.oncancel = e => e.preventDefault();
      document.body.appendChild(box); box.showModal();
    }
    box.querySelector('p').textContent = pct >= 100 ? 'Installing. LAMP will restart…' : 'Downloading the update… ' + pct + '%';
    box.querySelector('progress').value = pct;
  };
  // say so after an update
  addEventListener('DOMContentLoaded', () => {
    if (!location.pathname.endsWith('operator.html')) return;
    fetch('/api/info').then(r => r.json()).then(i => {
      let before; try { before = localStorage.getItem('lamp_version'); localStorage.setItem('lamp_version', i.version); } catch { return; }
      if (before && before !== i.version) alert('LAMP has been updated to version ' + i.version + '.');
    }).catch(() => {});
  });
  const heard = {};
  window.__lamp = (name, v) => heard[name] && heard[name](v);
  window.lamp = {
    onOutputClosed: fn => { heard['output-closed'] = fn; },
    onScreenClosed: fn => { heard['screen-closed'] = fn; },
    toggleOutput: () => send('toggleOutput'), setDesktop: h => send('setDesktop', h),
    toggleScreen: id => send('toggleScreen', id), closeScreen: id => send('closeScreen', id),
    openScreens: () => send('openScreens'), openSharing: () => send('openSharing'), front: () => send('front'), openPart: (id, page) => send('openPart', id + ' ' + page), setZoom: z => send('setZoom', String(z)), setMenu: m => send('setMenu', JSON.stringify(m)), onMenu: fn => { heard.menu = fn; }, checkUpdate: () => send('checkUpdate')
  };
  const outside = u => { try { const a = new URL(u, location.href); return /^https?:$/.test(a.protocol) && a.host !== location.host ? a.href : null; } catch { return null; } };
  const open = window.open.bind(window);
  window.open = (u, ...r) => outside(u) ? (send('openUrl', outside(u)), null) : open(u, ...r);
  addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'), u = a && outside(a.href); if (u) { e.preventDefault(); send('openUrl', u); } }, true);
  addEventListener('keydown', e => {
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) { e.preventDefault(); if (!e.repeat) window.Parts && Parts.reload ? Parts.reload() : location.reload(); }
    if (e.key === 'Escape') send('escape');
  }, true);
})();
