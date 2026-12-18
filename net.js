// Network facts for the "Mac as the host" set-up: which addresses phones can use, whether the Mac has internet,
// and which phones are connected. Read-only; LAMP never changes the Mac's network settings.
const os = require('os'), https = require('https');
const { execFile } = require('child_process');

const ip2n = a => a.split('.').reduce((n, x) => n * 256 + (+x || 0), 0);
const same = (a, b, mask) => { const m = ip2n(mask); return ((ip2n(a) & m) >>> 0) === ((ip2n(b) & m) >>> 0); };
const run = (cmd, args) => new Promise(r => execFile(cmd, args, { timeout: 3000 }, (e, out) => r(e ? '' : String(out))));

// macOS: "en0" -> "Wi-Fi", "en5" -> "iPhone USB" ...
async function portNames() {
  if (process.platform !== 'darwin') return {};
  const out = await run('networksetup', ['-listallhardwareports']), map = {};
  for (const b of out.split(/\n\s*\n/)) { const p = /Hardware Port: (.+)/.exec(b), d = /Device: (\S+)/.exec(b); if (p && d) map[d[1]] = p[1].trim(); }
  return map;
}
// "Alice-MacBook-Air.local": the same address keeps working when the IP changes (iPhones and Macs find it by name)
async function localName() {
  const n = process.platform === 'darwin' ? (await run('scutil', ['--get', 'LocalHostName'])).trim() : '';
  return n ? n + '.local' : '';
}
// macOS firewall, read-only. "Block all incoming connections" stops phones however LAMP is set up. Cached: the tab polls every 3 s.
let fwAt = 0, fwVal = null;
async function firewall() {
  if (process.platform !== 'darwin') return null;
  if (Date.now() - fwAt < 30000) return fwVal;
  const f = '/usr/libexec/ApplicationFirewall/socketfilterfw', [g, b] = [await run(f, ['--getglobalstate']), await run(f, ['--getblockall'])];
  const st = /State = (\d)/.exec(g); fwAt = Date.now();
  return (fwVal = st ? { on: +st[1] > 0, blockAll: +st[1] === 2 || /block all enabled/i.test(b) } : null);
}
const skip = n => /^(lo|utun|awdl|llw|gif|stf|anpi|ap|vmenet|vnic|docker|veth)/i.test(n);

function kindOf(name, ip, port) {
  if (/^bridge/i.test(name)) return 'share';                                   // Internet Sharing: the Mac's own network
  if (/^169\.254\./.test(ip)) return 'linklocal';                              // no router or hotspot: self-assigned address
  if (/^172\.20\.10\./.test(ip)) return 'hotspot';                             // an iPhone's Personal Hotspot
  if (/iphone|ipad/i.test(port || '')) return 'usb';
  if (/wi-?fi|airport/i.test(port || '')) return 'wifi';
  if (/ethernet|lan|thunderbolt|usb/i.test(port || '')) return 'ethernet';
  return 'other';
}
const LABEL = { share: 'Internet Sharing (the Mac’s own Wi-Fi network)', linklocal: 'No router (self-assigned address)', hotspot: 'iPhone Personal Hotspot', usb: 'iPhone by USB cable', wifi: 'Wi-Fi', ethernet: 'Ethernet or adapter', other: 'Network' };

function interfaces() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (skip(name)) continue;
    for (const i of list) if (i.family === 'IPv4' && !i.internal) out.push({ name, ip: i.address, mask: i.netmask });
  }
  return out;
}
// phones should be offered the Mac's own network first, then Wi-Fi/Ethernet, then odd ones
const ORDER = { share: 0, wifi: 1, ethernet: 2, hotspot: 3, usb: 4, other: 5, linklocal: 6 };

async function networks(port) {
  const ports = await portNames();
  const list = interfaces().map(i => { const kind = kindOf(i.name, i.ip, ports[i.name]); return { ...i, port: ports[i.name] || '', kind, label: LABEL[kind], url: `http://${i.ip}:${port}` }; });
  return list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}
const addresses = () => interfaces().map(i => ({ ...i, kind: kindOf(i.name, i.ip, '') })).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).map(i => i.ip);

// Does the Mac itself reach the internet (needed for YouTube, Canva and Bible downloads)?
function internet() {
  return new Promise(res => {
    const t0 = Date.now(); let done = false;
    const fin = v => { if (!done) { done = true; res(v); } };
    const r = https.get('https://www.gstatic.com/generate_204', { timeout: 4000, headers: { 'User-Agent': 'LAMP' } }, x => { x.resume(); fin({ online: x.statusCode >= 200 && x.statusCode < 400, ms: Date.now() - t0 }); });
    r.on('timeout', () => { r.destroy(); fin({ online: false, ms: 0 }); });
    r.on('error', e => fin({ online: false, ms: 0, why: e.code || e.message }));
  });
}

// a phone's address -> the network it came in on
function via(nets, ip) {
  const a = String(ip || '').replace(/^::ffff:/, '');
  return nets.find(n => /^\d+\.\d+\.\d+\.\d+$/.test(a) && same(a, n.ip, n.mask)) || null;
}

async function report(port, clientIps, skipNet) {
  const nets = await networks(port), name = await localName(), net = skipNet ? null : await internet(), fw = await firewall();
  const clients = [...new Set(clientIps.map(a => String(a).replace(/^::ffff:/, '')))].map(ip => { const n = via(nets, ip); return { ip, via: n ? n.label : '', iface: n ? n.name : '' }; });
  return { port, host: name, hostUrl: name ? `http://${name}:${port}` : '', nets: nets.map(({ mask, ...n }) => n), sharing: nets.some(n => n.kind === 'share'), internet: net, fw, clients };
}
module.exports = { addresses, report, internet, kindOf, via };
