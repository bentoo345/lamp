const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const openDb = require('./db');
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mjs': 'text/javascript; charset=utf-8' };
const IMG = /^\.(png|jpe?g|gif|webp|svg)$/i, VID = /^\.(mp4|m4v|mov|webm)$/i;
const isLocal = a => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(a);
const lanIps = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);

function start(dbFile, base = 8000) {
  const db = openDb(dbFile);
  const MEDIA = path.join(path.dirname(dbFile), path.basename(dbFile, '.db') + '-media');   // uploaded images and video
  fs.mkdirSync(MEDIA, { recursive: true });
  let state = { song: null, pres: null, media: null, slide: 0, blank: false, fade: 0, lps: 2, vid: { play: true, loop: false, mute: false, rs: 0 } };
  // Remove media rows and their files; clears the live item if it was one of them
  const dropMedia = ids => { let hit = false; for (const id of ids) { const r = db.mediaGet(+id); if (!r) continue; fs.unlink(path.join(MEDIA, r.file), () => {}); db.mediaRemove(r.id); if (state.media && state.media.id === r.id) { state.media = null; hit = true; } } if (hit) bcast(); };
  db.mediaOrphans().forEach(r => dropMedia([r.id]));   // pictures of presentation drafts that were never saved
  const removePres = id => { dropMedia(db.mediaOwned(id).map(r => r.id)); db.presRemove(id); if (state.pres && state.pres.id === id) { state.pres = null; bcast(); } };
  const pdfjsFile = n => { for (const d of [path.join(__dirname, 'node_modules'), ...(require.resolve.paths('pdfjs-dist') || [])]) { const f = path.join(d, 'pdfjs-dist', 'build', n); if (fs.existsSync(f)) return f; } return null; };
  // Background that applies right now: slide > presentation > song override > global default ('none' = no background)
  const bgOf = id => id && id !== 'none' ? db.mediaGet(+id) || null : null;
  const view = () => ({ ...state, bg: effBg(), pres: state.pres && { ...state.pres, slides: state.pres.slides.map(s => ({ ...s, im: bgOf(s.img) })) } });
  const effBg = () => {
    const set = db.setGet('bg', null), sb = db.setGet('songBg', {});
    const pick = (...c) => { for (const x of c) if (x != null) return bgOf(x); return bgOf(set); };
    if (state.song) return pick(sb[state.song.id]);
    if (state.pres) { const sl = state.pres.slides[state.slide]; if (!sl || sl.img) return null; const x = [sl.bg, state.pres.bg].find(v => v != null && v !== ''); return x == null ? null : bgOf(x); }   // presentations: no background unless chosen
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
        // ---- media library (scope: media | bg | pres)
        if (p === '/api/media' && req.method === 'GET') return json(res, 200, db.mediaList());
        if (p === '/api/media' && req.method === 'POST') {
          const name = u.searchParams.get('name') || 'media', ext = path.extname(name).toLowerCase(), scope = ['media', 'bg', 'pres'].includes(u.searchParams.get('scope')) ? u.searchParams.get('scope') : 'media';
          if (!IMG.test(ext) && !VID.test(ext)) { req.resume(); return json(res, 200, { error: 'Unsupported file type: ' + (ext || name) }); }
          const file = Date.now() + '-' + Math.random().toString(36).slice(2, 7) + ext;
          await new Promise((ok, no) => { const w = fs.createWriteStream(path.join(MEDIA, file)); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
          return json(res, 200, { id: db.mediaAdd(path.basename(name, ext), IMG.test(ext) ? 'image' : 'video', file, scope) });
        }
        if (p === '/api/media/delete' && req.method === 'POST') { dropMedia(((await body(req)).ids || []).map(Number)); return json(res, 200, { ok: 1 }); }
        if (p === '/api/assets/discard' && req.method === 'POST') {   // pictures uploaded into a presentation draft that was cancelled
          dropMedia(((await body(req)).ids || []).map(Number).filter(id => { const r = db.mediaGet(id); return r && r.scope === 'pres' && r.owner == null; })); return json(res, 200, { ok: 1 });
        }
        const mm = p.match(/^\/api\/media\/(\d+)$/);
        if (mm && req.method === 'DELETE') { dropMedia([+mm[1]]); return json(res, 200, { ok: 1 }); }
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
        if (p === '/api/pres' && req.method === 'POST') {
          const b = await body(req), id = db.presSave(b), ref = new Set();
          for (const sl of b.slides || []) { if (sl.img) ref.add(+sl.img); if (sl.bg && sl.bg !== 'none') ref.add(+sl.bg); }
          for (const x of ref) { const r = db.mediaGet(x); if (r && r.scope === 'pres' && (r.owner == null || r.owner === id)) db.mediaSetOwner(x, id); }   // this presentation now owns its pictures
          dropMedia(db.mediaOwned(id).filter(r => !ref.has(r.id)).map(r => r.id));
          return json(res, 200, { id });
        }
        if (p === '/api/pres/delete' && req.method === 'POST') { for (const id of ((await body(req)).ids || []).map(Number)) removePres(id); return json(res, 200, { ok: 1 }); }
        if (p === '/api/convert' && req.method === 'GET') return json(res, 200, { ready: require('./convert').ready() });
        if (p === '/api/pptx' && req.method === 'POST') {
          const chunks = []; for await (const c of req) chunks.push(c); const buf = Buffer.concat(chunks);
          try {
            if (u.searchParams.get('mode') === 'pdf') {   // exact look: convert with LibreOffice, the browser then draws the pages
              const r = await require('./convert')(buf);
              if (r.error) return json(res, 200, { error: r.error, detail: r.detail });
              res.writeHead(200, { 'Content-Type': 'application/pdf', 'X-Converted-By': r.via }); return res.end(r.pdf);
            }
            const name = (u.searchParams.get('name') || 'Presentation').replace(/\.pptx$/i, ''), out = [];   // text mode: text and pictures only; not saved until the editor's Save
            require('./pptx')(buf).forEach((sl, i) => {
              const o = { text: sl.text, img: null, bg: null };
              if (sl.img) { const file = Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 6) + '.' + sl.img.ext; fs.writeFileSync(path.join(MEDIA, file), sl.img.data);
                const id = db.mediaAdd(name + ' – slide ' + (i + 1), 'image', file, 'pres'); if (sl.text.trim()) o.bg = id; else o.img = id; }
              out.push(o);
            });
            return json(res, 200, { title: name, slides: out });
          } catch (e) { return json(res, 200, { error: String(e.message || e) }); }
        }
        const pm = p.match(/^\/api\/pres\/(\d+)$/);
        if (pm && req.method === 'GET') return json(res, 200, db.presGet(+pm[1]) || {});
        if (pm && req.method === 'DELETE') { removePres(+pm[1]); return json(res, 200, { ok: 1 }); }
        const m = p.match(/^\/api\/songs\/(\d+)$/);
        if (p === '/api/facets') return json(res, 200, db.facets());
        if (p === '/api/songs' && req.method === 'GET') return json(res, 200, db.search(u.searchParams.get('q') || '', { key: u.searchParams.get('key'), theme: u.searchParams.get('theme'), time: u.searchParams.get('time') }));
        if (p === '/api/songs' && req.method === 'POST') { const b = await body(req); return json(res, 200, { id: Array.isArray(b) ? db.saveMany(b) : db.save(b) }); }
        if (m && req.method === 'GET') return json(res, 200, db.get(+m[1]) || {});
        if (m && req.method === 'DELETE') { db.remove(+m[1]); return json(res, 200, { ok: 1 }); }
        return json(res, 404, {});
      }
      if (p.startsWith('/vendor/pdfjs/')) {   // PDF reader for the browser (used to draw PDF and converted PowerPoint pages)
        const f = /^pdf(\.worker)?\.min\.mjs$/.test(path.basename(p)) && pdfjsFile(path.basename(p));
        if (!f) { res.writeHead(404); return res.end('pdfjs-dist not installed'); }
        res.writeHead(200, { 'Content-Type': MIME['.mjs'] }); return fs.createReadStream(f).pipe(res);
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
