// Everything that is not /api/: LAMP's own pages, fonts, uploaded files (in pieces, so that video can seek) and the slide editor in the colours of the main window.
const fs = require('fs'), path = require('path');
const deckTheme = require('../lib/decktheme'), { isFile } = require('./files'), guard = require('./guard'), net = require('../lib/net');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.flac': 'audio/flac', '.aif': 'audio/aiff', '.aiff': 'audio/aiff',
};
const FOREVER = 'max-age=31536000, immutable';
// a file that vanishes or is really a folder must end that request, not the app
const send = (res, f, opt) => fs.createReadStream(f, opt).on('error', () => res.destroy()).pipe(res);
const stop = (res, code, text) => { res.writeHead(code); res.end(text); };
// v3.6: a page is always asked for again, and names its scripts with the build, so that no iPad mixes a new page with an old script it had kept
const BUILD = require('./build'), stamp = t => t.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")(\/?[\w\/-]+\.(?:js|css))"/g, (x, a, u) => /fonts\.css$/.test(u) ? x : `${a}${u}?b=${BUILD}"`);
const html = (req, res, f, text = stamp(fs.readFileSync(f, 'utf8')), more = {}) => { res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': MIME['.html'], 'Content-Security-Policy': guard.policy(text, req.headers.host, /[\\/]deckcraft[\\/]/.test(f)), ...more }); res.end(text); };
// a video or music, in pieces when the browser asks for them: Safari plays nothing that comes only whole
function pieces(req, res, f) {
  const size = fs.statSync(f).size, type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (!r) { res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size }); return send(res, f); }
  const start = r[1] ? +r[1] : Math.max(0, size - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
  if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }); return res.end(); }
  res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 }); send(res, f, { start, end });
}
const page = (res, msg) => { res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" }); res.end('<!doctype html><meta charset="utf-8"><body style="font:18px system-ui;padding:40px">' + msg.replace(/[<>&]/g, '')); };
const pdfjsFile = n => { for (const d of [path.join(ROOT, 'node_modules'), ...(require.resolve.paths('pdfjs-dist') || [])]) { const f = path.join(d, 'pdfjs-dist', 'build', n); if (fs.existsSync(f)) return f; } return null; };

// "Alice-MacBook.local": the address that stays when the network gives this computer another number
const FIVE = ['/app', '/stage.html', '/remote.html', '/light'];   // the phone pages: they may ask whether LAMP answers at another of its addresses
let home = null; const homeName = async () => home ??= await net.localName();

module.exports = ({ files, fonts, live, remote, canva, lamps, named = () => '' }) => {
  function media(req, res, u, local) {   // local: this computer, or one that has joined it
    const name = path.basename(decodeURIComponent(u.pathname));
    // other devices may fetch only what is live: slides (for phones), and backgrounds / media once an added screen shows them
    if (!local && !remote.allows(u.searchParams.get('k'))) {
      const l = live.liveFiles(), m = live.state.media; if (!l.slides.has(name) && !(l.other.has(name) && (live.screens().some(s => s.media) || (m && m.file === name)))) return stop(res, 403);
    }
    const f = files.inMedia(name); if (!isFile(f) || !files.shown(name)) return stop(res, 404, 'Not found'); res.setHeader('Content-Security-Policy', guard.FILE);
    pieces(req, res, f);
  }
  function font(res, n, local) {
    const f = fonts.file(n); if (!f) return stop(res, 404);
    if (!local && !live.liveFonts().has(fonts.familyOf(n)) && !fonts.aliased(n)) return stop(res, 403);
    res.writeHead(200, { 'Content-Type': 'font/ttf' }); send(res, f);
  }
  // the slide editor: its page and its program, with the colours changed on the way out. false = send it as it is
  function editor(req, res, f, look) {
    if (f.endsWith('.html')) { html(req, res, f, deckTheme.page(fs.readFileSync(f, 'utf8'), look), { 'Cache-Control': 'no-store' }); return true; }
    const t = f.endsWith('.wasm') && deckTheme.patch(f, look); if (!t) return false;
    res.writeHead(200, { 'Content-Type': MIME['.wasm'], 'Content-Length': t.size, 'Cache-Control': FOREVER }); if (req.method === 'HEAD') { res.end(); return true; }
    const cut = o => fs.createReadStream(f, o).on('error', () => res.destroy());
    cut({ end: t.from - 1 }).on('end', () => { res.write(t.bytes); cut({ start: t.from + t.bytes.length }).pipe(res); }).pipe(res, { end: false }); return true;
  }
  return async (req, res, u, own, seat) => {
    const p = u.pathname, local = own || !!(seat && seat.parts.includes('slides')); let m;
    if (p === '/operator.html' && !local) { res.writeHead(302, { Location: '/join.html', 'Cache-Control': 'no-store' }); return res.end(); }   // the main window opens elsewhere only on a computer that has joined (desks.js)
    if (p === '/lights.html' && !own && !(seat && seat.parts.includes('lights'))) { res.writeHead(302, { Location: '/join.html', 'Cache-Control': 'no-store' }); return res.end(); }
    if (p === '/canva/callback' && own) {   // Canva sends the browser back here after sign-in
      let msg = 'Signed in to Canva. You can close this tab and go back to LAMP.'; try { await canva.callback(u.searchParams); } catch (e) { msg = String(e.message || e); } return page(res, msg);
    }
    if ((m = /^\/webfonts\/(inter|plus-jakarta-sans|jetbrains-mono|geist|roboto)\.woff2$/.exec(p))) {
      const f = path.join(ROOT, 'node_modules', '@fontsource-variable', m[1], 'files', m[1] + '-latin-wght-normal.woff2'); if (!isFile(f)) return stop(res, 404);
      res.writeHead(200, { 'Content-Type': MIME['.woff2'], 'Cache-Control': 'max-age=86400' }); return send(res, f);
    }
    if (p === '/fonts.css') { res.writeHead(200, { 'Content-Type': 'text/css', 'Cache-Control': 'no-store' }); return res.end(fonts.css(local ? null : live.liveFonts())); }
    if ((m = /^\/fonts\/(\d+)$/.exec(p))) return font(res, +m[1], local);
    if (p.startsWith('/vendor/pdfjs/')) {   // PDF reader for the browser (used to draw PDF pages)
      const f = /^pdf(\.worker)?\.min\.mjs$/.test(path.basename(p)) && pdfjsFile(path.basename(p)); if (!f) return stop(res, 404, 'pdfjs-dist not installed');
      res.writeHead(200, { 'Content-Type': MIME['.mjs'] }); return send(res, f);
    }
    if (/^\/vendor\/three\/three\.(module|core)\.js$/.test(p)) {   // the 3D stage of the lights
      const f = path.join(ROOT, 'node_modules/three/build', path.basename(p)); if (!isFile(f)) return stop(res, 404); res.writeHead(200, { 'Content-Type': MIME['.mjs'], 'Cache-Control': 'max-age=86400' }); return send(res, f);
    }
    // the app on a phone's Home Screen (app.html): which pages are switched on, and the address that stays. It may ask that address whether it answers (/app.ok), before the icon is made there
    if (p === '/app.ok') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'no-store' }); return res.end('LAMP'); }
    if (FIVE.includes(p) || p === '/app.json' || p === '/' && !own) { const n = await homeName(), port = (/:(\d+)$/.exec(req.headers.host || '') || [])[1], at = n && port && !req.socket.encrypted ? `http://${n.toLowerCase()}:${port}` : '', all = [at, ...(port && !req.socket.encrypted ? net.addresses().filter(x => /^[\d.]+$/.test(x)).slice(0, 8).map(x => `http://${x}:${port}`) : [])].filter(Boolean);
      if (p === '/app.json' && !own && !remote.door.open(req)) { res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ in: false, light: lamps.on(), lang: live.genCfg().lang || '' })); }
      const code = remote.door.on() && !own ? remote.cfg().code : '';
      if (p === '/app.json') { const c = remote.cfg(); res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ md: !!c.md, lead: !!c.lead, remote: !!c.on, light: lamps.on(), home: at, all, ...(code ? { k: code } : {}), ...(named() && !req.socket.encrypted ? { sec: named() } : {}), lang: live.genCfg().lang || '' })); }
      const f = path.join(PUB, p === '/app' ? 'app.html' : p === '/light' ? 'lights-remote.html' : p === '/' ? 'stage.html' : p), t = stamp(fs.readFileSync(f, 'utf8')).replace('"/app.webmanifest"', x => code && p !== '/light' && remote.door.open(req) ? `"/app.webmanifest?k=${code}"` : x); return html(req, res, f, t, { 'Content-Security-Policy': guard.policy(t, req.headers.host).replace("connect-src 'self'", x => [x, ...all, named()].filter(Boolean).join(' ')) }); }   // LAMP's own addresses, and no others
    if (p === '/trust.html') { const f = path.join(PUB, 'trust.html'), t = stamp(fs.readFileSync(f, 'utf8')); return html(req, res, f, t, { 'Content-Security-Policy': guard.policy(t, req.headers.host).replace("connect-src 'self'", x => [x, named()].join(' ')) }); }   // it asks whether this phone trusts the secure address
    if (p === '/app.webmanifest' && remote.door.on() && remote.door.open(req)) { const m = JSON.parse(fs.readFileSync(path.join(PUB, 'app.webmanifest'), 'utf8')); res.writeHead(200, { 'Content-Type': MIME['.webmanifest'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ ...m, start_url: '/app?k=' + remote.cfg().code })); }   // an icon keeps a memory of its own: it brings the code along
    if (p.startsWith('/media/')) return media(req, res, u, local);
    const f = path.join(PUB, p === '/' ? (own ? 'operator.html' : 'stage.html') : p === '/join' ? 'join.html' : p === '/light' ? 'lights-remote.html' : p), look = p.startsWith('/deckcraft/') && ['GET', 'HEAD'].includes(req.method) && u.searchParams.get('look');
    if (!f.startsWith(PUB + path.sep)) return stop(res, 404, 'Not found');
    if (f.endsWith('.wasm') && deckTheme.zip(f)) { const o = deckTheme.unpack(f, look); res.writeHead(200, { 'Content-Type': MIME['.wasm'], 'Content-Length': o.size, 'Cache-Control': FOREVER }); return req.method === 'HEAD' ? res.end() : o.pipe(res); }   // as packed in the app
    if (!isFile(f)) return stop(res, 404, 'Not found');
    if (look && editor(req, res, f, look)) return; if (f.endsWith('.html')) return html(req, res, f);
    if (/^\/deckcraft\/.+-[0-9a-f]{16}/.test(p)) res.setHeader('Cache-Control', FOREVER);
    else { const s = fs.statSync(f), tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`; res.setHeader('Cache-Control', u.searchParams.get('b') === BUILD ? FOREVER : 'no-cache'); res.setHeader('ETag', tag); if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); } }   // kept, but LAMP is asked each time whether it is still the same; a script named with its build (stamp) never changes, so a phone need not ask again
    if (p === '/awake.mp4') return pieces(req, res, f);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); send(res, f);
  };
};
Object.assign(module.exports, { send, stop, page });
