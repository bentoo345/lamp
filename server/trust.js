// The MD's iPhone and its own microphone in the app (docs/PLAN-SECURE.md): a certificate made here (lib/owncert.js) that the phone is told to trust once. For as long as it is on, LAMP also answers at https://<this computer>.local (secure.js), and the icon is added from there.
// Kept beside the library and used for as long as it is good and the computer keeps its name: a new one would have to be put on the phone again. Switched off, it is kept too, so that switching on again asks nothing of the phone.
const fs = require('fs'), path = require('path'), net = require('../lib/net'), { own } = require('../lib/owncert');
module.exports = ({ dir, port, named, changed, name = net.localName }) => {
  const file = path.join(dir, 'lamp-mic.json'); let c = null, host = '';
  const good = (left = 0) => !!c && c.name === host && c.till - Date.now() > left, save = () => { fs.writeFileSync(file + '.new', JSON.stringify(c), { mode: 0o600 }); fs.renameSync(file + '.new', file); };
  const ready = (async () => { host = (await name()).toLowerCase(); try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); if (o.key && o.cert && o.root) c = o; } catch {} })().catch(() => {});
  const real = () => good() && !c.off ? c : null, show = () => real() ? { can: true, on: true, id: c.id, till: c.till, path: 'trust.html' } : { can: !!host, on: false };
  return {
    ready, real, show,
    async set(on) { await ready; if (on) { try { if (!good(14 * 864e5)) c = own(host); } catch (e) { return { ...show(), error: e.message }; } delete c.off; save(); } else if (c) { c.off = true; save(); } await changed(); return show(); },
    // what the page with the steps asks. The certificate is no secret: only its keys would be, and they are not in it
    answer(res, p) {
      if (p === '/trust.json') { const s = show(); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(s.on ? { on: true, id: s.id, till: s.till, at: named() } : { on: false })); return true; }
      if (p === '/lamp.crt') { const r = real(); if (!r) { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Cache-Control': 'no-store' }); res.end(r.root); return true; } return false;
    },
  };
};
