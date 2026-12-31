// The band answers (v3.5): what a musician taps on their phone goes to the music director, with the musician's name, and the MD's answer goes back with that name, large on that one phone. Everybody else on the musicians' page sees both in small letters. The worship leader has a PIN and four buttons;
// what the leader asks for happens only when the MD says yes. Nothing here reaches a screen.
const guard = require('./guard');
const SAYS = ['Ready', 'Wait', 'I can’t hear', 'Say that again', 'Which part?', 'Which key?'], ANSWERS = ['Yes', 'No', 'Wait', 'OK'], LEAD = ['Again', 'Next part', 'Last time', 'End'];
const LONG = { Ready: 30000 }, KEEP = 180000, MOST = 12, clean = (v, n) => String(typeof v === 'string' ? v : '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n), ID = /^[\w-]{8,40}$/;

// to(message, which): to some of the lines that are open. mds, windows: which lines are the MD's, and LAMP's own windows
module.exports = ({ live, md, to, mds, windows, others, on }) => {
  let list = [], timer = 0, last = 0, waits = []; const muted = new Set(), pace = new Map();
  const push = () => { clearTimeout(timer); const now = Date.now(); list = list.filter(x => x.until > now); if (list.length) { timer = setTimeout(push, Math.min(...list.map(x => x.until)) - now + 20); timer.unref(); } to({ type: 'band', n: last, list: list.map(({ until, ...x }) => x) }, c => mds(c) || windows(c)); };
  // did it arrive? The MD's page says so (got): a line that is open is no proof
  const got = n => { waits = waits.filter(w => w.n > n || void w.yes()); }, arrived = () => new Promise(ok => { if (!seen()) return ok(false); const w = { n: last, yes: () => { clearTimeout(t); ok(true); } }, t = setTimeout(() => { waits = waits.filter(x => x !== w); ok(false); }, 2500); waits.push(w); });
  const all = (k, m) => to({ type: 'said', ...m }, c => others(c) && c.sayId !== k);
  const put = x => { last++; list = [{ ...x, until: Date.now() + (LONG[x.t] || KEEP) }, ...list.filter(y => y.k !== x.k)].slice(0, MOST); push(); };   // one line for each person: the last thing they said
  const reply = (k, text) => to({ type: 'answer', text }, c => c.sayId === k);
  const drop = k => { const n = list.length; list = list.filter(x => x.k !== k); if (list.length !== n) push(); };
  // a phone. m: { id, name, n: which of SAYS, or text: their own words }
  function hear(ws, m, ip) {
    if (!ID.test(m.id)) return; ws.sayId = m.id; const name = clean(m.name, 20); if (m.type === 'who' || !name || !on().band) return;
    if (pace.size > 500) pace.clear(); if (!pace.has(ip)) pace.set(ip, guard.bucket(8, .5)); if (!pace.get(ip)(1)) return reply(m.id, '');   // a phone that keeps tapping
    const none = muted.has(m.id), t = Number.isInteger(m.n) ? SAYS[m.n] : clean(m.text, 80); if (!t) return; if (!none) { put({ k: m.id, name, t, own: !Number.isInteger(m.n) }); all(m.id, { name, t, own: !Number.isInteger(m.n) }); if (t === 'Wait') live.hold(name); }
    const say = md => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'told', md })); if (none) say(true); else arrived().then(say);
  }
  let seen = () => false;
  // the worship leader, let in with the PIN (remote.js)
  const lead = b => { const t = LEAD[+b.n], k = ID.test(b.k) ? b.k : ''; if (!t || !k) return; put({ k, name: 'Leader', t, lead: true }); return arrived().then(md => ({ ok: 1, md })); };
  const DO = {
    Again: () => { const s = live.section(); if (s && !(live.state.cued && live.state.cued.tok === s.tok)) live.cue(s.tok); },
    'Next part': () => { if (live.state.loop) return live.loop(false); const i = live.after(); if (i) live.go({ slide: i, step: 0, blank: false }); },
    'Last time': () => { live.loop(false); md.tell('Last time'); }, End: () => { live.loop(false); md.tell('Wrap up'); },
  };
  // the MD: answer one person, do what the leader asked, or hear no more from a phone (until LAMP is opened again)
  const own = {
    answer: b => { const x = list.find(x => x.k === b.k); if (!x) return; if (x.lead && b.yes && live.state.song) DO[x.t](); const t = b.yes ? 'Yes' : clean(b.text, 80); drop(x.k); if (t) { reply(x.k, t); if (!x.lead) all(x.k, { name: 'MD', to: x.name, t }); } },
    mute: b => { const x = list.find(x => x.k === b.k); if (x && !x.lead) { muted.add(x.k); drop(x.k); } },
  };
  const settle = () => { const n = list.length; list = list.filter(x => x.t !== 'Wait'); if (list.length !== n) push(); };   // the MD has decided about the key
  return { got, hear, lead, push, own, settle, names: () => list.map(x => ({ k: x.k, name: x.name })), here: f => { seen = f; }, clear: () => { list = []; push(); } };
};
Object.assign(module.exports, { SAYS, ANSWERS, LEAD });
