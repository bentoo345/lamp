// Gives LAMP's pages the window controls (window.lamp) in the desktop app
(() => {
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return;
  const opts = (cmd, arg) => JSON.stringify({ cmd, arg });
  const send = (cmd, arg) => fetch('/api/shell', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: opts(cmd, arg) }).then(r => r.json()).then(d => d.r);
  // confirm() and alert() must wait for an answer, so this request is synchronous
  const ask = (cmd, m) => { const x = new XMLHttpRequest(); x.open('POST', '/api/shell', false); x.setRequestHeader('Content-Type', 'application/json'); x.send(opts(cmd, String(m))); return JSON.parse(x.responseText).r === true; };
  window.confirm = m => ask('confirm', m);
  window.alert = m => { ask('alert', m); };
  const heard = {};
  window.__lamp = (name, v) => heard[name] && heard[name](v);
  window.lamp = {
    onOutputClosed: fn => { heard['output-closed'] = fn; },
    onScreenClosed: fn => { heard['screen-closed'] = fn; },
    toggleOutput: () => send('toggleOutput'), setDesktop: h => send('setDesktop', h),
    toggleScreen: id => send('toggleScreen', id), closeScreen: id => send('closeScreen', id),
    openScreens: () => send('openScreens'), openSharing: () => send('openSharing'), checkUpdate: () => send('checkUpdate')
  };
  const outside = u => { try { const a = new URL(u, location.href); return /^https?:$/.test(a.protocol) && a.host !== location.host ? a.href : null; } catch { return null; } };
  const open = window.open.bind(window);
  window.open = (u, ...r) => outside(u) ? (send('openUrl', outside(u)), null) : open(u, ...r);
  addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'), u = a && outside(a.href); if (u) { e.preventDefault(); send('openUrl', u); } }, true);
  addEventListener('keydown', e => {
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) { e.preventDefault(); location.reload(); }
    if (e.key === 'Escape') send('escape');
  }, true);
})();
