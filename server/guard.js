// Protection at the door (v3.0.0): what a page may load, how often somebody may ask, and guessing of PINs. The operator's own window is trusted; phones and other websites are not.
const crypto = require('crypto');

// so many at once, then so many a second. take(who) = may they?
function bucket(most, perSec) {
  const l = new Map();
  return (who, now = Date.now()) => {
    if (l.size > 2000) for (const [k, b] of l) if ((now - b.at) / 1000 * perSec >= most) l.delete(k);   // those who have been quiet are forgotten
    const b = l.get(who) || { n: most, at: now }; b.n = Math.min(most, b.n + (now - b.at) / 1000 * perSec); b.at = now; l.set(who, b);
    if (b.n < 1) return false; b.n--; return true;
  };
}
// Generous, because a second router can make every phone in the room look like one device
const phone = bucket(1500, 150), remote = bucket(100, 20);
// services with a daily allowance or a price, each with its own limit a minute. Only the operator's window can ask for these at all
const OUT = [[/^\/api\/youtube\/(search|add)$/, 20], [/^\/api\/gemini\/(chat|models|tool)$/, 90], [/^\/api\/songs\/(translate|ask)$/, 60], [/^\/api\/songs\/words\//, 30], [/^\/api\/pres\/write$/, 20], [/^\/api\/canva\/(designs|pages|open|import|login)$/, 90], [/^\/api\/drive\/(sync|connect)$/, 200], [/^\/api\/net\/own$/, 10]].map(([re, n]) => [re, bucket(n, n / 60)]);
const outside = p => { const o = OUT.find(([re]) => re.test(p)); return !o || o[1]('all'); };

// Ten wrong PINs lock that device out for five minutes. Two hundred from everybody together in ten minutes lock out every device that has not been right before, so that many devices cannot share the guessing
function pins() {
  const tries = new Map(), known = new Set(); let all = 0, from = 0;
  return {
    wait: (who, now = Date.now()) => { const t = tries.get(who); if (t && t.until > now) return t.until - now; if (now - from > 600000) all = 0; return all >= 200 && !known.has(who) ? from + 600000 - now + 1 : 0; },
    wrong(who, now = Date.now()) {
      if (tries.size > 5000) for (const [k, t] of tries) if (t.until < now) tries.delete(k);
      const t = tries.get(who) || { n: 0, until: 0 }; if (++t.n >= 10) { t.n = 0; t.until = now + 300000; } tries.set(who, t); if (!all || now - from > 600000) { all = 0; from = now; } all++;
    },
    right: who => { tries.delete(who); if (known.size > 2000) known.clear(); known.add(who); },
    forget: () => known.clear(),   // a new PIN
  };
}
const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

// ---- what the browser is told
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=()' };
const FILE = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; font-src data:; sandbox";   // an uploaded file opened by itself is only ever a picture, a video or music
const known = new Map();   // page -> the fingerprints of the scripts written in it
// Only LAMP's own scripts run: a song title or a slide that carries a script is just text. Scripts in the page itself are named by their fingerprint
function policy(html, host, editor) {
  let own = known.get(html); if (own === undefined) { own = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1].replace(/\r\n?/g, '\n')).digest('base64')}'`).join(' '); if (known.size > 60) known.clear(); known.set(html, own); }
  const h = /^[\w.\-:[\]]+$/.test(host || '') ? host : '127.0.0.1';
  return `default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'${editor ? " 'unsafe-eval'" : ''} ${own}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob:; font-src 'self' data: blob:; `
    + `connect-src 'self' ws://${h} wss://${h} blob: data:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`;   // unsafe-eval: Safari 15 needs it to start the slide editor's program
}
module.exports = { bucket, phone, remote, outside, pins, same, HEADERS, FILE, policy };
