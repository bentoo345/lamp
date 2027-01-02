// Network facts for the "Mac as the host" set-up: which addresses phones can use, whether the Mac has internet,
// and which phones are connected. It only reads, apart from ownSet: the Mac's own Wi-Fi, on a button, with the Mac's own password window.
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

// The Mac as its own Wi-Fi network, with no router and no internet. macOS shares a connection only if that connection has an address,
// so a harmless entry is added on the Mac's internal loopback and Internet Sharing is told to share that. Saving Internet Sharing's own
// settings file is all that System Settings does too: macOS sees the change and starts or stops the network.
// The Wi-Fi name and password are the ones chosen once in System Settings (macOS lets no other app set them).
const OWN = 'LAMP network', NSET = '/usr/sbin/networksetup';
const NATJS = `ObjC.import('SystemConfiguration');
function run() {
  const FILE = '/Library/Preferences/SystemConfiguration/com.apple.nat.plist', on = ON;
  const old = $.NSDictionary.dictionaryWithContentsOfFile(FILE), nat = old.isNil() ? $() : old.objectForKey('NAT'), d = nat.isNil() ? $.NSMutableDictionary.dictionary : $.NSMutableDictionary.dictionaryWithDictionary(nat);
  if (on) {
    const all = ObjC.deepUnwrap($.NSDictionary.dictionaryWithContentsOfFile('/Library/Preferences/SystemConfiguration/preferences.plist').objectForKey('NetworkServices'));
    const id = Object.keys(all).find(k => all[k].UserDefinedName === 'LAMP network'); if (!id) throw new Error('the network entry is missing');
    d.setObjectForKey($({ Device: 'lo0', Enabled: 0, HardwareKey: '', PrimaryUserReadable: 'LAMP network' }), 'PrimaryInterface'); d.setObjectForKey($(id), 'PrimaryService');
  }
  d.setObjectForKey($(on ? ['DEV'] : []), 'SharingDevices'); d.setObjectForKey($(on ? 1 : 0), 'Enabled');
  const p = $.SCPreferencesCreate(null, $('LAMP'), $('com.apple.nat.plist'));
  if (!$.SCPreferencesSetValue(p, $('NAT'), ObjC.castObjectToRef(d)) || !$.SCPreferencesCommitChanges(p) || !$.SCPreferencesApplyChanges(p)) throw new Error('macOS did not save the setting (' + $.SCError() + ')');
  return 'ok';
}`;
const natScript = (on, dev) => NATJS.replace('= ON;', '= ' + !!on + ';').replace('DEV', /^en\d+$/.test(dev) ? dev : 'en0');
const natCmd = (on, dev) => `echo ${Buffer.from(natScript(on, dev)).toString('base64')} | /usr/bin/base64 -D | /usr/bin/osascript -l JavaScript -`;   // base64, so that no quotes need care
function ownScript(what, there, dev) {
  if (what === 'remove') return `${NSET} -removenetworkservice '${OWN}'`;
  if (what === 'off') return natCmd(false, dev);
  return [...(there ? [] : [`${NSET} -createnetworkservice '${OWN}' lo0`]), `${NSET} -setmanual '${OWN}' 10.10.10.1 255.255.255.255`, natCmd(true, dev)].join(' && ');
}
const ownThere = async () => (await run(NSET, ['-listallnetworkservices'])).split('\n').some(l => l.replace(/^\*/, '').trim() === OWN);
const wifiDev = async () => (Object.entries(await portNames()).find(([, p]) => /wi-?fi|airport/i.test(p)) || [''])[0];
const sharingNow = () => interfaces().some(i => kindOf(i.name, i.ip, '') === 'share');
// has a Wi-Fi name and password been chosen for sharing? (looks for the entry, never at the password)
const hasPass = async dev => /Internet-sharing password/.test(await run('/usr/bin/security', ['find-generic-password', '-s', 'com.apple.network.wlan.swap.ssid.' + dev, '/Library/Keychains/System.keychain']));
let ownAt = 0, ownVal = null;   // cached: the tab asks every 3 s
async function own(sharing) {
  if (process.platform !== 'darwin') return null;
  if (Date.now() - ownAt > 5000 || (ownVal && ownVal.on !== sharing)) { const dev = await wifiDev(); ownVal = !dev ? null : { added: await ownThere(), on: sharing, ready: await hasPass(dev) }; ownAt = Date.now(); }
  return ownVal;
}
async function ownSet(what) {
  if (process.platform !== 'darwin') return { error: 'This works on a Mac only.' };
  if (!['on', 'off', 'remove'].includes(what)) return { error: 'Unknown request.' };
  const there = await ownThere(), dev = await wifiDev(); ownAt = 0; if (what === 'remove' && !there) return { added: false };
  if (what === 'on' && !await hasPass(dev)) return { needPass: true };   // never start a network without a password
  // macOS shows its own password window; LAMP never sees the password
  const err = await new Promise(r => execFile('/usr/bin/osascript', ['-e', `do shell script "${ownScript(what, there, dev)}" with administrator privileges`], { timeout: 180000 }, (e, out, se) => r(e ? String(se || e.message) : '')));
  if (/-128/.test(err)) return { cancelled: true };
  if (err) return { error: err.replace(/^.*execution error: /, '').trim().slice(0, 300) };
  if (what !== 'remove') for (let i = 0; i < 50 && sharingNow() !== (what === 'on'); i++) await new Promise(r => setTimeout(r, 500));   // the network takes a few seconds
  ownAt = 0; return { on: sharingNow(), added: await ownThere(), slow: what !== 'remove' && sharingNow() !== (what === 'on') };
}

async function report(port, clientIps, skipNet) {
  const nets = await networks(port), name = await localName(), net = skipNet ? null : await internet(), fw = await firewall();
  const clients = [...new Set(clientIps.map(a => String(a).replace(/^::ffff:/, '')))].map(ip => { const n = via(nets, ip); return { ip, via: n ? n.label : '', iface: n ? n.name : '' }; });
  const sharing = nets.some(n => n.kind === 'share');
  return { own: await own(sharing), port, host: name, hostUrl: name ? `http://${name}:${port}` : '', nets: nets.map(({ mask, ...n }) => n), sharing, internet: net, fw, clients };
}
module.exports = { localName, ownScript, natScript, ownSet, addresses, report, internet, kindOf, via };
