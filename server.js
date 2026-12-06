const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const openDb = require('./db');
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };
const IMG = /^\.(png|jpe?g|gif|webp|svg)$/i, VID = /^\.(mp4|m4v|mov|webm)$/i;
const isLocal = a => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(a);
const lanIps = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);

function start(dbFile, base = 8000) {
  const db = openDb(dbFile);
  const MEDIA = path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-media');   // uploaded images and video
  fs.mkdirSync(MEDIA, { recursive: true });
  let state = { song: null, pres: null, media: null, slide: 0, blank: false, fade: 0, lps: 2, vid: { play: true, loop: false, mute: false, rs: 0 } };
  // Background that applies right now: slide > presentation > song override > global default ('none' = no background)
  const bgOf = id => id && id !== 'none' ? db.mediaGet(+id) || null : null;
  const view = () => ({ ...state, bg: effBg(), pres: state.pres && { ...state.pres, slides: state.pres.slides.map(s => ({ ...s, im: bgOf(s.img) })) } });
  const effBg = () => {
    const set = db.setGet('bg', null), sb = db.setGet('songBg', {});
    const pick = (...c) => { for (const x of c) if (x != null) return bgOf(x); return bgOf(set); };
    if (state.song) return pick(sb[state.song.id]);
    if (state.pres) { const sl = state.pres.slides[state.slide]; return sl && sl.img ? null : pick(sl && sl.bg, state.pres.bg); }
    return null;
  };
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
        // ---- media library
        if (p === '/api/media' && req.method === 'GET') return json(res, 200, db.mediaList());
        if (p === '/api/media' && req.method === 'POST') {
          const name = u.searchParams.get('name') || 'media', ext = path.extname(name).toLowerCase();
          if (!IMG.test(ext) && !VID.test(ext)) { req.resume(); return json(res, 200, { error: 'Unsupported file type: ' + (ext || name) }); }
          const file = Date.now() + '-' + Math.random().toString(36).slice(2, 7) + ext;
          await new Promise((ok, no) => { const w = fs.createWriteStream(path.join(MEDIA, file)); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
          return json(res, 200, { id: db.mediaAdd(path.basename(name, ext), IMG.test(ext) ? 'image' : 'video', file) });
        }
        const mm = p.match(/^\/api\/media\/(\d+)$/);
        if (mm && req.method === 'DELETE') {
          const r = db.mediaGet(+mm[1]); if (r) { fs.unlink(path.join(MEDIA, r.file), () => {}); db.mediaRemove(r.id); if (state.media && state.media.id === r.id) { state.media = null; } bcast(); }
          return json(res, 200, { ok: 1 });
        }
        if (mm && req.method === 'PUT') { const b = await body(req); db.mediaRename(+mm[1], String(b.name || '').trim() || 'media'); return json(res, 200, { ok: 1 }); }
        if (p === '/api/settings' && req.method === 'GET') return json(res, 200, { bg: db.setGet('bg', null), songBg: db.setGet('songBg', {}) });
        if (p === '/api/settings' && req.method === 'POST') {
          const b = await body(req);
          if ('bg' in b) db.setSet('bg', b.bg || null);
          if (b.songId) { const sb = db.setGet('songBg', {}); if (b.songBg == null) delete sb[b.songId]; else sb[b.songId] = b.songBg; db.setSet('songBg', sb); }
          bcast(); return json(res, 200, { ok: 1 });
        }
        // ---- presentations
        if (p === '/api/pres' && req.method === 'GET') return json(res, 200, db.presList());
        if (p === '/api/pres' && req.method === 'POST') return json(res, 200, { id: db.presSave(await body(req)) });
        if (p === '/api/pptx' && req.method === 'POST') {
          const chunks = []; for await (const c of req) chunks.push(c);
          try {
            const name = (u.searchParams.get('name') || 'Presentation').replace(/\.pptx$/i, ''), out = [];
            (require('./pptx')(Buffer.concat(chunks))).forEach((s, i) => {
              const sl = { text: s.text, img: null, bg: null };
              if (s.img) { const file = Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 6) + '.' + s.img.ext; fs.writeFileSync(path.join(MEDIA, file), s.img.data);
                const id = db.mediaAdd(name + ' – slide ' + (i + 1), 'image', file); if (s.text.trim()) sl.bg = id; else sl.img = id; }
              out.push(sl);
            });
            return json(res, 200, { id: db.presSave({ title: name, slides: out }) });
          } catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        const pm = p.match(/^\/api\/pres\/(\d+)$/);
        if (pm && req.method === 'GET') return json(res, 200, db.presGet(+pm[1]) || {});
        if (pm && req.method === 'DELETE') { db.presRemove(+pm[1]); if (state.pres && state.pres.id === +pm[1]) { state.pres = null; bcast(); } return json(res, 200, { ok: 1 }); }
        const m = p.match(/^\/api\/songs\/(\d+)$/);
        if (p === '/api/facets') return json(res, 200, db.facets());
        if (p === '/api/songs' && req.method === 'GET') return json(res, 200, db.search(u.searchParams.get('q') || '', { key: u.searchParams.get('key'), theme: u.searchParams.get('theme'), time: u.searchParams.get('time') }));
        if (p === '/api/songs' && req.method === 'POST') { const b = await body(req); return json(res, 200, { id: Array.isArray(b) ? db.saveMany(b) : db.save(b) }); }
        if (m && req.method === 'GET') return json(res, 200, db.get(+m[1]) || {});
        if (m && req.method === 'DELETE') { db.remove(+m[1]); return json(res, 200, { ok: 1 }); }
        return json(res, 404, {});
      }
      if (p.startsWith('/media/')) {   // uploaded files, with Range support so video can seek
        if (!local) { res.writeHead(403); return res.end(); }
        const f = path.join(MEDIA, path.basename(decodeURIComponent(p)));
        if (!fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
        const size = fs.statSync(f).size, type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
        if (r) { const a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
          if (a > b || a >= size) { res.writeHead(416, { 'Content-Range': 'bytes */' + size }); return res.end(); }
          res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(res); }
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size }); return fs.createReadStream(f).pipe(res);
      }
      const f = path.join(PUB, p === '/' ? (local ? 'operator.html' : 'stage.html') : p);
      if (!f.startsWith(PUB) || !fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    } catch (e) { json(res, 500, { error: String(e) }); }
  });

  const wss = new WebSocketServer({ server });
  wss.on('error', () => {});
  const bcast = () => { const m = JSON.stringify({ type: 'state', ...view() }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  const sendPhones = () => { const n = [...wss.clients].filter(c => !c.local).length, m = JSON.stringify({ type: 'phones', n }); wss.clients.forEach(c => c.readyState === 1 && c.send(m)); };
  wss.on('connection', (ws, req) => {
    const local = isLocal(req.socket.remoteAddress);
    ws.local = local;
    ws.on('close', sendPhones);
    setTimeout(sendPhones, 50);
    ws.send(JSON.stringify({ type: 'state', ...view() }));
    ws.on('message', raw => {
      if (!local) return; // only the host computer can control the slides
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.type !== 'go') return;
      const fresh = () => { state.slide = 0; state.blank = false; state.vid = { ...state.vid, play: true, rs: state.vid.rs + 1 }; };
      if (m.songId !== undefined) { state.song = m.songId ? db.get(m.songId) : null; state.pres = state.media = null; fresh(); }
      if (m.presId !== undefined) { state.pres = m.presId ? db.presGet(m.presId) : null; state.song = state.media = null; fresh(); }
      if (m.mediaId !== undefined) { state.media = m.mediaId ? db.mediaGet(m.mediaId) || null : null; state.song = state.pres = null; fresh(); }
      if (m.vid && typeof m.vid === 'object') { const v = m.vid; state.vid = { play: v.play === undefined ? state.vid.play : !!v.play, loop: v.loop === undefined ? state.vid.loop : !!v.loop, mute: v.mute === undefined ? state.vid.mute : !!v.mute, rs: v.restart ? state.vid.rs + 1 : state.vid.rs }; if (v.restart) state.vid.play = true; }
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
