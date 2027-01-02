// A second, secure (https) address for the music director's page. Browsers only let a page use the phone's own microphone when its address is secure, and LAMP's usual address is not.
// The certificate is made on this computer and nobody vouches for it, so the browser warns the first time. It is made once and kept beside the library: a new one would mean a new warning.
const https = require('https'), tls = require('tls'), fs = require('fs'), path = require('path'), { execFile } = require('child_process'), { EventEmitter } = require('events');
const TOOL = ['/usr/bin/openssl', '/usr/local/bin/openssl'].find(f => fs.existsSync(f)) || '';

function certificate(dir) {
  const key = path.join(dir, 'lamp-secure.key'), crt = path.join(dir, 'lamp-secure.crt'), read = () => ({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) });
  try { return Promise.resolve(read()); } catch {}
  return new Promise((ok, no) => execFile(TOOL, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650', '-subj', '/CN=LAMP on this computer', '-keyout', key + '.tmp', '-out', crt], { timeout: 20000 }, e => {
    if (e) return no(e); try { fs.chmodSync(key + '.tmp', 0o600); fs.renameSync(key + '.tmp', key); ok(read()); } catch (x) { no(x); }
  }));
}
// real(): the certificate that the MD's phone was told to trust (trust.js), or null. Who asks for this computer by that name gets it; everybody else gets the one above, with its warning
// on(): is it wanted now (voice commands ticked, or that certificate is in use)? The port is only open then
function make({ dir, handler, base, changed, real = () => null, upgrade }) {
  let ctx = null, of = ''; const pick = (n, cb) => { const r = real(); if (!r || String(n).toLowerCase() !== r.name) return cb(null); if (of !== r.cert) { ctx = tls.createSecureContext({ key: r.key, cert: r.cert }); of = r.cert; } cb(null, ctx); };
  const trusted = req => { const r = real(); return !!r && !!req.socket.encrypted && String(req.headers.host).toLowerCase() === `${r.name}:${at}`; };   // came by the name that the trusted certificate is for
  let server = null, busy = false, at = 0;
  async function sync(want) {
    if (!want) { if (server) { server.closeAllConnections(); server.close(); server = null; at = 0; changed(); } return; }
    if (server || busy || !TOOL) return; busy = true;
    try {
      const s = https.createServer({ ...await certificate(dir), SNICallback: pick }, handler), port = await new Promise((ok, no) => { let p = base; s.on('error', e => e.code === 'EADDRINUSE' && p < base + 20 ? s.listen(++p, '0.0.0.0') : no(e)); s.once('listening', () => ok(s.address().port)); s.listen(p, '0.0.0.0'); });
      s.on('error', () => {}); if (upgrade) s.on('upgrade', (req, sock, head) => trusted(req) ? upgrade(req, sock, head) : sock.destroy()); server = s; at = port; changed();
    } catch (e) { console.error('Secure address:', e.message); } busy = false;
  }
  return { sync, port: () => at, trusted, named: () => { const r = at ? real() : null; return r ? `https://${r.name}:${at}` : ''; } };
}

// ---- the open line of a page on the secure address. Safari refuses a WebSocket behind such a certificate, so: messages to the page are an event stream, messages from it are ordinary requests.
// To the rest of LAMP it looks like a WebSocket. join(line, req): what a new WebSocket would get
const lines = new Map();
function line(req, res, url, join) {
  if (req.method === 'GET') {
    const id = require('crypto').randomBytes(16).toString('hex'), c = Object.assign(new EventEmitter(), { readyState: 1, terminate: () => res.destroy(), close: () => res.end(), _socket: req.socket, send: s => { if (c.readyState === 1) res.write('data: ' + s + '\n\n'); } });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); c.send(JSON.stringify({ type: 'line', id })); lines.set(id, c);
    const t = setInterval(() => res.write(': \n\n'), 15000); t.unref(); res.on('error', () => {}); res.on('close', () => { clearInterval(t); lines.delete(id); c.readyState = 3; c.emit('close'); }); return join(c, req);
  }
  const c = lines.get(url.searchParams.get('id')), l = []; let n = 0; req.on('error', () => {}); req.on('data', d => { n += d.length; if (n > 1e6) return req.destroy(); l.push(d); });
  req.on('end', () => { res.writeHead(c ? 204 : 410); res.end(); if (c) c.emit('message', Buffer.concat(l), req.headers['content-type'] === 'application/octet-stream'); });
}
module.exports = { make, line, clients: () => [...lines.values()] };
