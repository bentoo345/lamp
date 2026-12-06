const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const openDb = require('./db');
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const isLocal = a => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(a);
const lanIps = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);

function start(dbFile, base = 8000) {
  const db = openDb(dbFile);
  let state = { song: null, slide: 0, blank: false, fade: 0, lps: 2 };
  const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const body = req => new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 50e6) req.destroy(); }); req.on('end', () => r(b ? JSON.parse(b) : {})); });

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x'), p = u.pathname, local = isLocal(req.socket.remoteAddress);
      if (p.startsWith('/api/')) {
        if (p === '/api/info') return json(res, 200, { port: server.address().port, ips: lanIps() });
        if (!local) return json(res, 403, { error: 'local only' });
        if (p === '/api/qr') {
          const svg = await QR.toString(u.searchParams.get('text') || '', { type: 'svg', margin: 1 });
          res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(svg);
        }
        if (p === '/api/pdf' && req.method === 'POST') {
          const chunks = []; for await (const c of req) chunks.push(c);
          try { return json(res, 200, { text: await require('./pdf')(Buffer.concat(chunks)) }); } catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        const m = p.match(/^\/api\/songs\/(\d+)$/);
        if (p === '/api/facets') return json(res, 200, db.facets());
        if (p === '/api/songs' && req.method === 'GET') return json(res, 200, db.search(u.searchParams.get('q') || '', { key: u.searchParams.get('key'), theme: u.searchParams.get('theme'), time: u.searchParams.get('time') }));
        if (p === '/api/songs' && req.method === 'POST') { const b = await body(req); return json(res, 200, { id: Array.isArray(b) ? db.saveMany(b) : db.save(b) }); }
        if (m && req.method === 'GET') return json(res, 200, db.get(+m[1]) || {});
        if (m && req.method === 'DELETE') { db.remove(+m[1]); return json(res, 200, { ok: 1 }); }
        return json(res, 404, {});
      }
      const f = path.join(PUB, p === '/' ? (local ? 'operator.html' : 'stage.html') : p);
      if (!f.startsWith(PUB) || !fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    } catch (e) { json(res, 500, { error: String(e) }); }
  });

  const wss = new WebSocketServer({ server });
  wss.on('error', () => {});
  const bcast = () => { const m = JSON.stringify({ type: 'state', ...state }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  const sendPhones = () => { const n = [...wss.clients].filter(c => !c.local).length, m = JSON.stringify({ type: 'phones', n }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  wss.on('connection', (ws, req) => {
    const local = isLocal(req.socket.remoteAddress);
    ws.local = local;
    ws.on('close', sendPhones);
    setTimeout(sendPhones, 50);
    ws.send(JSON.stringify({ type: 'state', ...state }));
    ws.on('message', raw => {
      if (!local) return; // only the host computer can control the slides
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.type !== 'go') return;
      if (m.songId !== undefined) { state.song = m.songId ? db.get(m.songId) : null; state.slide = 0; state.blank = false; }
      if (m.slide !== undefined) state.slide = m.slide;
      if (m.blank !== undefined) state.blank = m.blank;
      if (m.fade !== undefined) state.fade = Math.max(0, Math.min(3, +m.fade || 0));
      if (m.lps !== undefined) state.lps = Math.max(0, Math.min(8, Math.round(+m.lps) || 0));
      bcast();
    });
  });

  return new Promise((resolve, reject) => {
    const tryPort = p => {
      server.once('error', e => (e.code === 'EADDRINUSE' && p < base + 20) ? tryPort(p + 1) : reject(e));
      server.listen(p, '0.0.0.0', () => resolve(p));
    };
    tryPort(base);
  });
}
module.exports = { start };
