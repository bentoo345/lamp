// The open line to LAMP. On the usual address a WebSocket; on the secure address (server/secure.js) an event stream one way and ordinary requests the other, because Safari refuses a WebSocket behind a certificate made at home.
// The MD's own phone trusts LAMP's certificate (server/trust.js) and comes by the computer's name: there a WebSocket works, and begins at once. Should one be refused before it ever opened, the page goes on with the other way.
let lineWs = location.protocol !== 'https:' || /\.local$/i.test(location.hostname);
window.Line = who => {
  if (!lineWs) return LineStream(); const w = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + (who ? '/?' + who : ''));
  if (location.protocol === 'https:') { let on = false; w.addEventListener('open', () => { on = true; }); w.addEventListener('close', () => { if (!on && navigator.onLine !== false) fetch('/app.ok', { cache: 'no-store' }).then(r => { if (r.ok) lineWs = false; }, () => {}); }); } return w;
};
const LineStream = () => {
  let es = null; const me = { readyState: 0, onopen() {}, onmessage() {}, onclose() {} }; let id = '', q = [], busy = false;
  const end = () => { if (me.readyState === 3) return; me.readyState = 3; if (es) es.close(); me.onclose(); };
  const post = async () => {   // one after another, so that the words arrive in the order they were said; sound that has piled up goes together
    if (busy) return; busy = true;
    while (q.length && me.readyState === 1) {
      let b = q.shift(); const bin = typeof b !== 'string'; if (bin) { const l = [b]; while (q.length && typeof q[0] !== 'string' && l.length < 12) l.push(q.shift()); b = new Blob(l); }
      try { if (!(await fetch('/api/line?id=' + id, { method: 'POST', headers: { 'Content-Type': bin ? 'application/octet-stream' : 'text/plain' }, body: b })).ok) end(); } catch { end(); }
    } busy = false;
  };
  const go = () => { if (me.readyState === 3) return; es = new EventSource('/api/line'); es.onerror = end; es.onmessage = e => { if (!id) { id = JSON.parse(e.data).id; me.readyState = 1; return me.onopen(); } me.onmessage(e); }; };
  if (document.readyState === 'complete') go(); else addEventListener('load', () => setTimeout(go, 0));   // begun earlier, Safari would show the page as loading for ever
  me.send = b => { q.push(b); post(); }; me.close = end; return me;
};
