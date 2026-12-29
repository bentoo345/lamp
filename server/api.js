// Answers /api/ requests. The routes are in the routes-*.js files, each a table of 'METHOD /path': q => what to send back as JSON.
// A path without a method answers any; :id is a number (q.id); * at the end is anything. A route that has already replied returns nothing.
// q = { req, res, url, path, id, get(name) from the address, body() as an object, raw() as bytes, json(code, object) }
const LIMIT = 50e6;
const raw = async (req, most = Infinity) => { const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > most) throw new Error('That is too large.'); c.push(x); } return Buffer.concat(c); };
// read as text only once it is whole, or a letter such as 恩 that falls across two pieces is broken; always an object, so a bad request cannot stop the app
const body = async req => { const t = await raw(req, LIMIT); try { const b = JSON.parse(t.toString('utf8')); return b && typeof b === 'object' ? b : {}; } catch { return {}; } };
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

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
  const table = Object.assign({}, ...['library', 'service', 'connect'].map(n => require('./routes-' + n)(x))), open = Object.keys(table).filter(k => k.endsWith('*'));
  const find = (method, p) => {
    for (const path of [p, p.replace(/\/\d+$/, '/:id')]) for (const k of [method + ' ' + path, path]) if (Object.hasOwn(table, k)) return table[k];
    const k = open.find(k => p.startsWith(k.slice(0, -1))); return k && table[k];
  };
  return async (req, res, url, local) => {
    const p = url.pathname, id = /\/(\d+)$/.exec(p);
    if (p === '/api/info') return json(res, 200, { port: x.port(), ips: x.addresses(), version: require('../package.json').version });
    if (p === '/api/remote' && req.method === 'POST') return json(res, 200, await x.remote.answer(await body(req), req.socket.remoteAddress));   // phones, with the PIN
    if (p === '/api/setlist' && req.method === 'GET') return json(res, 200, x.live.phoneList(url.searchParams.get('k')));   // musicians' phones: the open service, to read
    if (!local) return json(res, 403, { error: 'local only' });
    const no = refused(req, p); if (no) return json(res, 403, { error: no });
    const fn = find(req.method, p); if (!fn) return json(res, 404, {});
    const r = await fn({ req, res, url, path: p, id: id ? +id[1] : 0, get: n => url.searchParams.get(n), body: () => body(req), raw: () => raw(req), json: (code, o) => json(res, code, o) });
    if (r !== undefined && !res.headersSent) json(res, 200, r);
  };
};
module.exports.json = json;
