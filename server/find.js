// Finding the main computer (v4.1.1): a LAMP that lets other computers join answers when another LAMP on the same network asks "who is there?". It gives its name and its port, nothing else; the PIN is asked for by join.html.
const dgram = require('dgram'), os = require('os'), http = require('http'), net = require('../lib/net');
const PORT = 47806, ASK = 'LAMP?1', name = () => os.hostname().replace(/\.(local|lan|home)$/i, '').slice(0, 60);
// on(): may others join? port(): where LAMP listens
function answer({ on, port }) {
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true }); s.on('error', () => { try { s.close(); } catch {} });
  s.on('message', (m, from) => { if (m.length > 20 || m.toString('latin1') !== ASK || !on()) return; s.send(JSON.stringify({ lamp: 1, name: name(), port: port() }), from.port, from.address, () => {}); });
  try { s.bind(PORT); s.unref(); } catch {} return s;
}
const casts = () => [...new Set(Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => { const m = a.netmask.split('.').map(Number); return a.address.split('.').map((x, i) => (+x & m[i]) | (~m[i] & 255)).join('.'); }))];
// every LAMP that answers within a second, without this computer itself
const look = (to = casts(), ms = 1000, mine = new Set(net.addresses())) => new Promise(done => {
  const l = new Map(), s = dgram.createSocket('udp4'), end = () => { try { s.close(); } catch {} done([...l.values()].sort((a, b) => a.name.localeCompare(b.name))); };
  s.on('error', () => {}); s.on('message', (m, from) => { try { const o = JSON.parse(m.toString('utf8').slice(0, 300)); if (o.lamp !== 1 || !Number.isInteger(o.port) || o.port < 1 || o.port > 65535 || mine.has(from.address) || l.size > 20) return; const at = from.address + ':' + o.port; l.set(at, { name: String(o.name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 60) || at, at }); } catch {} });
  s.bind(() => { try { s.setBroadcast(true); } catch {} const go = () => to.forEach(a => s.send(ASK, PORT, a, () => {})); go(); setTimeout(go, 300).unref(); setTimeout(end, ms); });
});
// an address that somebody typed: is there a LAMP? Only on one's own network
const own = h => /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/.test(h) && h.split('.').length === 4 && h.split('.').every(x => +x < 256) || /^[\w-]{1,63}\.local$/i.test(h);
const check = text => new Promise(done => {
  const m = /^(?:https?:\/\/)?([\w.-]{1,80})(?::(\d{1,5}))?(?:\/.*)?$/.exec(String(text || '').trim()), h = m && m[1], port = m && m[2] ? +m[2] : 8000; if (!m || !own(h) || port < 1 || port > 65535) return done(null);
  const q = http.get({ host: h, port, path: '/join.html', timeout: 2500 }, r => { let b = ''; r.on('data', d => { b += d; if (b.length > 40000) q.destroy(); }); r.on('end', () => done(r.statusCode === 200 && /<title>LAMP<\/title>/.test(b) ? { at: h + ':' + port, name: h } : null)); }); q.on('timeout', () => q.destroy()); q.on('error', () => done(null));
});
module.exports = { answer, look, check, name, PORT };
