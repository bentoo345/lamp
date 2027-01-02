// A pass for each phone that has typed a PIN (2027): the remote, the music director, the worship leader and the lights. The PIN is only for signing in; after that the phone shows its own pass, so that one phone can be signed out without a new PIN for everybody.
// Only a fingerprint of each pass is kept here, with LAMP's other keys (SECRET in db.js). A pass ends after 60 days without use, with a new PIN, or when somebody presses Sign out (Settings, Connections).
const { randomBytes, createHash } = require('crypto');
const DAYS = 60, MOST = 40, ROLES = ['remote', 'md', 'lead', 'light'], HEX = /^[0-9a-f]{64}$/, hash = t => createHash('sha256').update(t).digest('hex');
const clean = v => String(typeof v === 'string' ? v : '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 40);

module.exports = ({ db, changed = () => {} }) => {
  let list = db.setGet('passes', []); if (!Array.isArray(list)) list = []; const fresh = p => Date.now() - p.at < DAYS * 864e5, keep = () => db.setSet('passes', list), is = t => typeof t === 'string' && HEX.test(t);
  const find = (role, t) => { if (!is(t)) return null; const h = hash(t); return list.find(p => p.h === h && p.role === role && fresh(p)) || null; };
  const drop = f => { const n = list.length, had = list; list = list.filter(p => !f(p)); if (list.length === n) return false; keep(); changed(had.filter(f).map(p => p.role)); return true; };
  return {
    is, find, id: (role, t) => (find(role, t) || {}).id || '',
    // may this pass do what its role may? Used often, so the time of use is written down once an hour at most
    check(role, t) { const p = find(role, t); if (!p) return false; if (Date.now() - p.at > 36e5) { p.at = Date.now(); keep(); } return true; },
    sign(role, name) {
      if (!ROLES.includes(role)) throw new Error('role'); const t = randomBytes(32).toString('hex'), now = Date.now(); list = list.filter(fresh); const same = list.filter(p => p.role === role); if (same.length >= MOST) { const old = same.sort((a, b) => a.at - b.at)[0]; list = list.filter(p => p !== old); }
      list.push({ id: randomBytes(6).toString('hex'), role, name: clean(name) || 'Phone', h: hash(t), since: now, at: now }); keep(); changed([]); return t;
    },
    out: id => drop(p => p.id === id), forget: role => drop(p => p.role === role),
    // for the operator; never a pass or its fingerprint. here: the ids that have a line open now
    show: here => list.filter(fresh).map(({ id, role, name, since, at }) => ({ id, role, name, since, at, here: here.has(id) })).sort((a, b) => b.here - a.here || b.at - a.at),
  };
};
