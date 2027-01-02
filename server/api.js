// Answers /api/ requests. The routes are in the routes-*.js files, each a table of 'METHOD /path': q => what to send back as JSON.
// A path without a method answers any; :id is a number (q.id); * at the end is anything. A route that has already replied returns nothing.
// q = { req, res, url, path, id, get(name) from the address, body() as an object, raw() as bytes, json(code, object) }
const guard = require('./guard'), shapes = require('./shapes');
const LIMIT = 50e6, FILES = 1e9, PHONE = 64e3;   // the most a request may carry: values, a whole file, and anything from a phone
const bad = (code, m) => Object.assign(new Error(m), { code });
const raw = async (req, most = Infinity) => { const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > most) throw bad(413, 'That is too large.'); c.push(x); } return Buffer.concat(c); };
// read as text only once it is whole, or a letter such as 恩 that falls across two pieces is broken; always an object, so a bad request cannot stop the app
const body = async (req, most = LIMIT) => { const t = (await raw(req, most)).toString('utf8'); if (!t.trim()) return {}; let b; try { b = JSON.parse(t); } catch { throw bad(400, 'That request was damaged on the way.'); } return b && typeof b === 'object' ? b : {}; };   // what cannot be read is refused, never taken for an empty song
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

let names = [];
module.exports = x => {
  const { db } = x;
  // AI assistants (mcp.js) name themselves with X-LAMP-Client: mcp. This is a courtesy switch, not security: any program on this Mac can already use the local API
  const ai = () => ({ on: true, edit: false, ...db.setGet('ai', {}) });
  const refused = (req, p) => {
    if (req.headers['x-lamp-client'] !== 'mcp') return ''; const a = ai();
    if (!a.on) return 'AI control is switched off in LAMP, Settings, AI.'; if (req.method === 'GET') return '';
    if (p === '/api/listen') return 'Only the person at LAMP can turn the microphone on or off.';
    if (p === '/api/ai') return 'Assistants cannot change these settings.';
    return /^\/api\/(songs|pres|services|deleted|history)(\/|$)/.test(p) && !a.edit ? 'Editing by assistants is switched off in LAMP, Settings, AI. Ask the operator to tick "Let assistants add and edit songs and presentations".' : '';
  };
  x = { ...x, ai, exported: { folder: '' } };   // the folder of the last export, for "Show in folder"
  const table = Object.assign({}, ...['library', 'service', 'connect'].map(n => require('./routes-' + n)(x))); names = Object.keys(table); const open = names.filter(k => k.endsWith('*'));
  const find = (method, p) => {
    for (const path of [p, p.replace(/\/\d+$/, '/:id')]) for (const k of [method + ' ' + path, path]) if (Object.hasOwn(table, k)) return k;
    return open.find(k => p.startsWith(k.slice(0, -1)));
  };
  return async (req, res, url, local, seat) => {
    const p = url.pathname, id = /\/(\d+)$/.exec(p);
    if (p === '/api/remote' && req.method === 'POST') {   // phones, with the PIN
      const who = req.socket.remoteAddress; if (!local && !guard.remote(who)) return json(res, 429, { error: 'Too many requests. Wait a moment.' });
      const b = await body(req, PHONE), no = shapes.phone(b); if (no) throw bad(400, no); const r = await x.remote.answer(b, who); if (!r.denied && x.remote.door.on() && !x.remote.door.open(req)) res.setHeader('Set-Cookie', x.remote.door.cookie()); return json(res, 200, r);   // who has a PIN needs no other code
    }
    if (p === '/api/setlist' && req.method === 'GET') return json(res, 200, x.live.phoneList(url.searchParams.get('k')));   // musicians' phones: the open service, to read
    if (p === '/api/join' && req.method === 'POST' && !local) {   // another computer, with its own PIN (desks.js)
      const who = req.socket.remoteAddress; if (!guard.remote(who)) return json(res, 429, { error: 'Too many requests. Wait a moment.' });
      const b = await body(req, PHONE), no = shapes.check('POST /api/join', b); if (no) throw bad(400, no); if (b.leave) { if (seat) x.desks.leave(seat); res.setHeader('Set-Cookie', x.desks.cookie('')); return json(res, 200, { ok: 1 }); }
      const r = x.desks.join(b, who); if (r.token) res.setHeader('Set-Cookie', x.desks.cookie(r.token)); return json(res, 200, r.error ? r : { ok: 1, parts: r.parts });
    }
    if (p === '/api/parts' && req.method === 'GET' && (local || seat)) return json(res, 200, { parts: x.parts.list().filter(y => local || seat.parts.includes(y.id)), ...(seat ? { name: seat.name } : {}) });
    if (!local && seat && p === '/api/info' && req.method === 'GET') return json(res, 200, { port: x.port(), ips: x.addresses(), version: require('../package.json').version, desk: { name: seat.name, parts: seat.parts } });
    if (!local && !x.desks.may(seat, req.method, p)) return json(res, 403, { error: 'local only' });
    if (p === '/api/info') return json(res, 200, { port: x.port(), ips: x.addresses(), version: require('../package.json').version });
    const no = refused(req, p); if (no) return json(res, 403, { error: no });
    const key = find(req.method, p); if (!key) return json(res, 404, {});
    if (!guard.outside(p)) return json(res, 429, { error: 'That was asked very often. Wait a moment, then try again.' });   // Gemini, YouTube, Canva and other services
    const r = await table[key]({ req, res, url, path: p, id: id ? +id[1] : 0, get: n => url.searchParams.get(n), body: async () => { const b = await body(req, local ? LIMIT : 5e6), no = shapes.check(key, b); if (no) throw bad(400, no); return b; }, raw: () => raw(req, FILES), json: (code, o) => json(res, code, o) });
    if (r !== undefined && !res.headersSent) json(res, 200, r);
    if (req.method !== 'GET' && res.statusCode < 400 && /^\/api\/(songs|pres|services|settings|media|folders|deleted|bible\/(import|delete))(\/|$)/.test(p)) x.saved(seat && seat.id);
  };
};
module.exports.json = json; module.exports.routes = () => names;
