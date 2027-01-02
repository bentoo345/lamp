// A certificate for one address, made on this computer (2027; docs/PLAN-SECURE.md). A phone that has been told to trust "root" accepts "cert" for that address and lends its microphone.
// Two certificates are made together: a maker ("root", which goes on the phone) and LAMP's own ("cert"). The maker's key lives only inside own() and is never written down or given out: once own() ends, nothing can sign a second certificate that the phone would believe.
// The maker may also vouch for this one name only (name constraints), and only for a server. Phones accept at most 825 days from a maker that was added by hand.
const { generateKeyPairSync, createHash, randomBytes, sign } = require('crypto'); const DAYS = 820;
const tlv = (tag, ...l) => { const b = Buffer.concat(l), n = b.length, h = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]; return Buffer.concat([Buffer.from([tag, ...h]), b]); };
const seq = (...l) => tlv(0x30, ...l), oct = b => tlv(0x04, b), yes = tlv(0x01, Buffer.from([255])), utf = s => tlv(0x0c, Buffer.from(s)), bits = (b, spare = 0) => tlv(0x03, Buffer.from([spare]), b), int = b => tlv(0x02, b[0] & 128 ? Buffer.concat([Buffer.from([0]), b]) : b);
const oid = s => { const [a, b, ...r] = s.split('.').map(Number), o = [a * 40 + b]; for (const n of r) { const p = [n & 127]; for (let m = Math.floor(n / 128); m; m = Math.floor(m / 128)) p.unshift(m & 127 | 128); o.push(...p); } return tlv(0x06, Buffer.from(o)); };
const time = d => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z')), ALG = seq(oid('1.2.840.10045.4.3.2')), ext = (id, must, v) => seq(oid(id), ...(must ? [yes] : []), oct(v)), who = cn => seq(tlv(0x31, seq(oid('2.5.4.3'), utf(cn))));
const pem = b => `-----BEGIN CERTIFICATE-----\n${b.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;

function own(name, now = Date.now()) {
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(name)) throw new Error('This computer has no usable .local name.');
  const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' }), maker = pair(), mine = pair(), pub = k => k.publicKey.export({ type: 'spki', format: 'der' }), kid = k => createHash('sha1').update(pub(k)).digest(), host = tlv(0x82, Buffer.from(name));
  const id = randomBytes(2).toString('hex').toUpperCase(), boss = who('LAMP ' + id), from = new Date(now - 864e5), till = new Date(now + DAYS * 864e5);
  const make = (subject, key, exts) => { const serial = randomBytes(16); serial[0] = serial[0] & 127 | 64; const tbs = seq(tlv(0xa0, int(Buffer.from([2]))), int(serial), ALG, boss, seq(time(from), time(till)), subject, pub(key), tlv(0xa3, seq(...exts))); return seq(tbs, ALG, bits(sign('sha256', tbs, maker.privateKey))); };
  const root = make(boss, maker, [ext('2.5.29.19', true, seq(yes, int(Buffer.from([0])))), ext('2.5.29.15', true, bits(Buffer.from([0x04]), 2)), ext('2.5.29.14', false, oct(kid(maker))), ext('2.5.29.30', true, seq(tlv(0xa0, seq(host))))]);
  const cert = make(who(name), mine, [ext('2.5.29.19', true, seq()), ext('2.5.29.15', true, bits(Buffer.from([0x80]), 7)), ext('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))), ext('2.5.29.17', false, seq(host)), ext('2.5.29.14', false, oct(kid(mine))), ext('2.5.29.35', false, seq(tlv(0x80, kid(maker))))]);
  return { id, name, till: till.getTime(), root: pem(root), cert: pem(cert), key: mine.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}
module.exports = { own };
