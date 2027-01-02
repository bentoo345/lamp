// Other computers that work with this one (v3.3): each joins with a PIN at /join.html and gets a pass, kept in its browser. The pass opens only what is written in MAY below, for the parts it was let into.
// Settings, accounts, keys, screens, files of this computer and everything that deletes stay on this computer. Off until it is switched on in Settings, Connections.
const { randomBytes, randomInt, createHash } = require('crypto'), guard = require('./guard');
const NAME = 'lamp_desk', DAYS = 30, MOST = 12;
const MAY = {
  slides: [
    ['GET', /^\/api\/(songs|songs\/(like|index|words)|songs\/\d+|facets|media|settings|fonts|pres|pres\/\d+|deck\/frames|services|services\/items|services\/check|folders|live|msg|history|general|qr|bible\/(status|search))$/],
    ['POST', /^\/api\/(go|msg|songs|songs\/named|services|services\/(open|add|new)|settings|bible\/passage)$/],
  ],
  lights: [['GET', /^\/api\/lights\/(find|room)$/]],   // everything else goes over the open line, to the part itself
};
module.exports = ({ db, parts, gone }) => {
  const cfg = () => ({ on: false, pin: '', parts: ['slides', 'lights'], seats: [], ...db.setGet('desks', {}) }), keep = c => db.setSet('desks', c), tries = guard.pins(), hash = t => createHash('sha256').update(t).digest('hex');
  const known = l => Array.isArray(l) ? [...new Set(l.map(String))].filter(parts.has) : [], fresh = s => Date.now() - s.at < DAYS * 864e5;
  const seatOf = req => { const m = new RegExp(`(?:^|;\\s*)${NAME}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.cookie || ''); if (!m) return null; const c = cfg(), h = hash(m[1]), s = c.on && c.seats.find(s => s.h === h); if (!s || !fresh(s)) return null;
    if (Date.now() - s.at > 864e5) { s.at = Date.now(); keep(c); } return { id: s.id, name: s.name, parts: known(s.parts) }; };
  // what the operator sees; never the passes
  const show = online => { const c = cfg(); return { on: c.on, pin: c.on ? c.pin : '', parts: known(c.parts), all: parts.list(), seats: c.seats.filter(fresh).map(s => ({ id: s.id, name: s.name, parts: known(s.parts), here: online.has(s.id) })) }; };
  function setup(b) {
    const c = cfg(), was = c.seats.map(s => s.id); if ('on' in b) c.on = !!b.on;
    if (b.newPin || (c.on && !c.pin)) { c.pin = String(randomInt(100000, 1000000)); tries.forget(); } if (b.newPin) c.seats = [];   // a new PIN sends everybody out
    if (b.remove) c.seats = c.seats.filter(s => s.id !== b.remove);
    if (b.parts) { const l = known(b.parts), s = b.seat && c.seats.find(s => s.id === b.seat); if (s) s.parts = l; else if (!b.seat) c.parts = l; }
    keep(c); const out = c.on ? was.filter(id => !c.seats.some(s => s.id === id)) : was; if (out.length || b.seat) gone(id => out.includes(id) || id === b.seat);   // a computer whose parts changed connects again
  }
  // { pin, name } -> { error } or { token, parts }
  function join(b, ip) {
    const c = cfg(), who = ip + ' desk'; if (!c.on) return { error: 'This is switched off on the main computer, under Settings, Connections.' };
    if (tries.wait(who)) return { error: 'Too many wrong PINs. Try again in a few minutes.' };
    if (!c.pin || !guard.same(typeof b.pin === 'string' ? b.pin : '', c.pin)) { tries.wrong(who); return { error: 'Wrong PIN.' }; }
    tries.right(who); c.seats = c.seats.filter(fresh); if (c.seats.length >= MOST) return { error: 'Twelve computers have joined already. Remove one in Settings, Connections.' };
    const token = randomBytes(32).toString('hex'); c.seats.push({ id: randomBytes(6).toString('hex'), name: String(b.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Computer', h: hash(token), parts: known(c.parts), at: Date.now() }); keep(c);
    return { token, parts: known(c.parts) };
  }
  const may = (seat, method, p) => !!seat && seat.parts.some(id => (MAY[id] || []).some(([m, re]) => m === method && re.test(p)));
  const cookie = token => `${NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? DAYS * 86400 : 0}`;
  return { of: seatOf, may, join, setup, show, cookie, leave: seat => setup({ remove: seat.id }) };
};
