// The way to the lights: Art-Net or sACN over the network, or a USB box that speaks the ENTTEC DMX USB Pro language. Nothing goes out before somebody presses "Send to lights".
// A universe is 512 channels. It is sent at once when something changes, and again every so often, so that a box that was switched on later has it too.
const dgram = require('dgram'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const AN = Buffer.from('Art-Net\0'), PORT = 6454, SACN = 5568;
function artnet(n, seq, data) { const b = Buffer.alloc(18 + 512); AN.copy(b); b.writeUInt16LE(0x5000, 8); b.writeUInt16BE(14, 10); b[12] = seq; b[14] = n & 255; b[15] = n >> 8 & 127; b.writeUInt16BE(512, 16); data.copy(b, 18); return b; }
function sacn(n, seq, data, cid, over) {   // E1.31
  const b = Buffer.alloc(638), len = (at, size) => b.writeUInt16BE(0x7000 | size, at); b.writeUInt16BE(0x10, 0); b.write('ASC-E1.17\0\0\0', 4, 'latin1'); len(16, 622); b.writeUInt32BE(4, 18); cid.copy(b, 22);
  len(38, 600); b.writeUInt32BE(2, 40); b.write('LAMP', 44); b[108] = 100; b[111] = seq; b[112] = over ? 0x40 : 0; b.writeUInt16BE(n, 113); len(115, 523); b[117] = 2; b[118] = 0xa1; b.writeUInt16BE(1, 121); b.writeUInt16BE(513, 123); data.copy(b, 126); return b;
}
const pro = data => { const b = Buffer.alloc(518); b[0] = 0x7e; b[1] = 6; b.writeUInt16LE(513, 2); data.copy(b, 5); b[517] = 0xe7; return b; };
const isIp = s => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(x => +x < 256);
// the USB boxes that are plugged in
function boxes() {
  try { if (process.platform === 'win32') return [...execFileSync('reg', ['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).matchAll(/REG_SZ\s+(COM\d+)/g)].map(m => m[1]);
    return fs.readdirSync('/dev').filter(f => process.platform === 'darwin' ? /^cu\.(usbserial|usbmodem)/.test(f) : /^tty(USB|ACM)\d/.test(f)).map(f => '/dev/' + f); } catch { return []; }
}
const casts = () => [...new Set(Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => { const m = a.netmask.split('.').map(Number); return a.address.split('.').map((x, i) => (+x & m[i]) | (~m[i] & 255)).join('.'); }))];

module.exports = ({ cid, news }) => {
  let sock = null, cfg = null, on = false, usb = null, busy = false, next = null, why = '', seq = 0; const found = new Map(), used = new Set();
  const say = w => { if (w !== why) { why = w; news(); } };
  function close(over) {
    if (sock) { const s = sock; sock = null; if (over && cfg.kind === 'sacn') { const none = Buffer.alloc(512); let left = used.size * 3 || 1; const done = () => { if (!--left) try { s.close(); } catch {} }; if (!used.size) done(); for (const u of used) for (let i = 0; i < 3; i++) s.send(sacn(u, seq = seq + 1 & 255, none, cid, true), SACN, where(u), done); } else try { s.close(); } catch {} }
    if (usb !== null) { const f = usb; usb = null; fs.close(f, () => {}); } used.clear(); busy = false; next = null;
  }
  const where = u => cfg.ip || `239.255.${u >> 8}.${u & 255}`;
  function open() {
    close(); why = '';
    if (cfg.kind === 'usb') {
      const p = cfg.port || boxes()[0]; if (!p || !(boxes().includes(p) || process.env.LAMP_DMX === p)) return say('usb'); try { if (process.platform !== 'win32' && !process.env.LAMP_DMX) execFileSync('stty', [process.platform === 'darwin' ? '-f' : '-F', p, 'raw', '-echo', '57600'], { timeout: 3000 }); usb = fs.openSync(process.platform === 'win32' ? '\\\\.\\' + p : p, fs.constants.O_RDWR | (fs.constants.O_NOCTTY || 0) | (fs.constants.O_NONBLOCK || 0)); } catch { usb = null; return say('port'); }
      return;
    }
    const s = sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }); s.on('error', e => { if (sock === s) { sock = null; try { s.close(); } catch {} say(['EACCES', 'EPERM'].includes(e.code) ? 'refused' : 'net'); } });
    s.bind(0, () => { try { s.setBroadcast(true); s.setMulticastTTL(8); } catch {} });
  }
  // the network boxes that answer (Art-Net). Only when somebody asks for it
  function look() {
    found.clear(); const s = dgram.createSocket({ type: 'udp4', reuseAddr: true }), q = Buffer.alloc(14); AN.copy(q); q.writeUInt16LE(0x2000, 8); q[11] = 14; q[12] = 2; s.on('error', () => { try { s.close(); } catch {} });
    s.on('message', (b, from) => { if (b.length < 108 || b.compare(AN, 0, 8, 0, 8) || b.readUInt16LE(8) !== 0x2100 || found.size > 60) return; const text = (a, n) => b.toString('latin1', a, a + n).split('\0')[0].replace(/[^\x20-\x7e]/g, '').trim(); found.set(from.address, { ip: from.address, name: text(44, 64) || text(26, 18) || from.address, first: ((b[18] & 127) << 8) | (b[19] & 15) << 4 | (b[190] & 15) }); news(); });
    s.bind(PORT, () => { try { s.setBroadcast(true); } catch {} for (const ip of casts()) s.send(q, PORT, ip, () => {}); }); setTimeout(() => { try { s.close(); } catch {} news(); }, 3500).unref();
  }
  const flush = () => { if (busy || !next || usb === null) return; const b = next; next = null; busy = true; let at = 0; const f = usb, step = () => fs.write(f, b, at, b.length - at, null, (e, n) => { if (usb !== f) return; if (e && e.code === 'EAGAIN') return setTimeout(step, 5); if (e) { busy = false; usb = null; fs.close(f, () => {}); return say('port'); } at += n; if (at < b.length) return step(); busy = false; flush(); }); step(); };
  let again = 0;
  return {
    set(c) { const same = cfg && JSON.stringify(cfg) === JSON.stringify(c); cfg = { ...c }; if (on && !same) open(); },
    power(y) { if (y === on) return; on = y; if (on) open(); else { close(true); why = ''; } news(); },
    look, boxes, status: () => ({ on, why, found: [...found.values()] }), pro, artnet, sacn,
    // list: [the universe in LAMP from 1, its 512 bytes]
    send(list) {
      if (!on) return; if ((cfg.kind === 'usb' ? usb === null : !sock) && Date.now() > again) { again = Date.now() + 3000; open(); }   // plugged out and in again
      for (const [n, data] of list) {
        if (cfg.kind === 'usb') { if (n === (cfg.first || 1) && usb !== null) { next = pro(data); if (why) say(''); flush(); } continue; }
        if (!sock) return; seq = seq % 255 + 1; const u = n - 1 + (cfg.first ?? (cfg.kind === 'sacn' ? 1 : 0)), fail = e => { if (e) say(['ENETUNREACH', 'EHOSTUNREACH', 'EADDRNOTAVAIL', 'EHOSTDOWN'].includes(e.code) ? 'net' : 'refused'); else if (why) say(''); };
        if (cfg.kind === 'sacn') { used.add(u); sock.send(sacn(u, seq, data, cid), SACN, where(u), fail); } else if (cfg.ip) sock.send(artnet(u, seq, data), PORT, cfg.ip, fail); else for (const ip of casts()) sock.send(artnet(u, seq, data), PORT, ip, fail);
      }
    },
    close: () => close(true),
  };
};
Object.assign(module.exports, { artnet, sacn, pro, isIp, boxes });
