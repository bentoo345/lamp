// Team messages (v3.5 for the MD only; v3.6.1 for everybody): musicians, the music director, the worship leader, the remote and the computer talk to each other with one tap (public/team.js). Nothing here reaches a screen.
// A question stays for everybody until the first answer, or five minutes. The conversation is kept for the chat (log), in memory only: the last 80 things said, for 12 hours, until LAMP closes. "Ready" and the answers pass by.
const guard = require('./guard'), C = require('../public/chords');
const SAYS = ['Ready', 'Wait', 'I can’t hear', 'Say that again', 'Which part?', 'Which key?', 'What song?', 'Yes', 'No'], PASS = ['Ready', 'Yes', 'No'], KEEP = 300000, MOST = 12, LONG = 80, DAY = 43200000, clean = (v, n) => String(typeof v === 'string' ? v : '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n), ID = { test: v => typeof v === 'string' && /^[\w-]{8,40}$/.test(v) };   // a missing id must not pass as the word "undefined"

// to(message, which): to some of the lines that are open. mds, bosses: which lines are the MD's, and which may take a message away or mute a phone
// find(words): titles in the library, for "What song?"
module.exports = ({ live, md, to, mds, bosses, on, find = () => [] }) => {
  let list = [], log = [], heard = 0, timer = 0, last = 0, waits = [], seen = () => false; const muted = new Set(), pace = new Map(), team = c => !c.screen;
  const asking = () => ({ type: 'band', n: last, list: list.map(({ until, k, ...x }) => x) });   // also for who joins while a question is open
  const push = () => { clearTimeout(timer); const now = Date.now(); list = list.filter(x => x.until > now); if (list.length) { timer = setTimeout(push, Math.min(...list.map(x => x.until)) - now + 20); timer.unref(); } to(asking(), team); };   // k stays here: with it a phone could speak for another
  // did it arrive? The MD's page says so (got): a line that is open is no proof
  const got = n => { waits = waits.filter(w => w.n > n || void w.yes()); }, arrived = () => new Promise(ok => { if (!seen()) return ok(false); const w = { n: last, yes: () => { clearTimeout(t); ok(true); } }, t = setTimeout(() => { waits = waits.filter(x => x !== w); ok(false); }, 2500); waits.push(w); });
  const open_ = ({ k, ...e }) => e, note = (k, tag, name, to_, t, own) => { const now = Date.now(), e = { h: ++heard, at: now, tag, name, to: to_, t, own, k }; log = [...log.filter(x => now - x.at < DAY), e].slice(-LONG); to({ type: 'log', l: [open_(e)] }, team); };
  const pass = (m, not) => to({ type: 'said', ...m }, c => team(c) && !not(c)), reply = (k, name, text) => to({ type: 'answer', name, text }, c => c.sayId === k), drop = i => { const n = list.length; list = list.filter(x => x.i !== i); if (list.length !== n) push(); };
  // what LAMP can suggest as an answer: it knows the service, the part and the key
  const planned = () => { const all = md.list().items, at = all.findIndex(x => x.k === live.state.part); return clean((all.slice(at + 1).find(x => x.t === 'song') || {}).title, 80); };   // "What song?" asks what comes next, often on the spur of the moment: the plan is a hint, people answer
  const answers = t => {
    const s = live.state.song, a = t === 'Which part?' && s ? [(live.state.cued || {}).name || live.nextName(), (live.section() || {}).name] : t === 'Which key?' && s ? [s.key || C.guessKey(s.body)] : t === 'What song?' ? [planned()] : [];
    const l = [...new Set(a.filter(Boolean).map(x => clean(x, 80)))]; return l.length ? [...l, 'Wait'] : ['Yes', 'No', 'Wait', 'OK'].slice(/^(Wait|I can’t hear|Say that again)$/.test(t) ? 2 : 0);
  };
  const named = (ws, m) => { const n = clean(m.name, 20); return /^md$/i.test(n) && (!mds(ws) || ws.lead) ? '“MD”' : n; };   // only who typed the PIN speaks as the MD
  const slow = (ws, m, ip) => { if (pace.size > 500) pace.clear(); if (!pace.has(ip)) pace.set(ip, guard.bucket(8, .5)); if (pace.get(ip)(1)) return false; reply(m.id, '', ''); return true; };   // a phone that keeps tapping
  // the MD, the leader or the computer types a song that is not in the plan
  const look = (ws, m) => { const q = clean(m.q, 60); if (bosses(ws) && on().band && q.length > 1) ws.send(JSON.stringify({ type: 'found', q, l: find(q).map(t => clean(t, 80)).slice(0, 4) })); };
  // m: { type, id, tag, name, n: which of SAYS, or text: their own words }; a reply has i, the number of the question
  function hear(ws, m, ip) {
    if (!ID.test(m.id)) return; ws.sayId = m.id; const name = named(ws, m), tag = ID.test(m.tag) ? m.tag : ''; if (m.type === 'who' && on().band && !(Date.now() - ws.logged < 1000)) { ws.logged = Date.now(); ws.send(JSON.stringify({ type: 'log', all: true, l: log.map(open_) })); ws.send(JSON.stringify(asking())); } if (m.type === 'who' || !name || !on().band) return; if (slow(ws, m, ip)) return;
    const none = muted.has(m.id);
    if (m.type === 'reply') {
      if (m.mute === true && Number.isInteger(m.h)) { const e = log.find(e => e.h === m.h); if (e && e.k !== m.id && bosses(ws)) { muted.add(e.k); const x = list.find(x => x.k === e.k); if (x) drop(x.i); } return; }   // from the chat on the computer
      const x = list.find(x => x.i === m.i), t = clean(m.text, 80); if (!x || none) return; if (!t) { if (bosses(ws)) { drop(x.i); } return; }
      drop(x.i); reply(x.k, name, t); note(m.id, tag, name, x.name, t); return pass({ name, to: x.name, t }, c => c.sayId === x.k || c === ws);
    }
    const own = !Number.isInteger(m.n), t = own ? clean(m.text, 80) : SAYS[m.n]; if (!t) return; const told = o => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'told', ...o })); if (none) return void told({ md: true });
    note(m.id, tag, name, '', t, own);
    if (!own && PASS.includes(t)) { if (t === 'Ready') list = list.filter(x => x.k !== m.id); last++; push(); pass({ name, t, tag }, () => false); }
    else { last++; list = [{ i: last, tag, k: m.id, name, t, own, r: answers(own && !/\?$/.test(t) ? 'Wait' : t), until: Date.now() + (t === 'Wait' ? 30000 : own && !/\?$/.test(t) ? 45000 : KEEP) }, ...list.filter(y => y.k !== m.id)].slice(0, MOST); push(); if (t === 'Wait') live.hold(name); }   // one for each person: the last thing they said
    const plan = t === 'What song?' ? planned() : ''; if (!on().md || mds(ws) && !ws.lead) told({ md: true, plan }); else arrived().then(md => told({ md, plan }));
  }
  // the MD's voice ("tell the drums yes") answers one person
  const own = { answer: b => { const x = list.find(x => x.k === b.k), t = b.yes ? 'Yes' : clean(b.text, 80); if (!x) return; drop(x.i); if (t) { reply(x.k, 'MD', t); note('', '', 'MD', x.name, t); pass({ name: 'MD', to: x.name, t }, c => c.sayId === x.k); } } };
  const settle = () => { const n = list.length; list = list.filter(x => x.t !== 'Wait'); if (list.length !== n) push(); };   // the MD has decided about the key
  return { got, hear, look, push, own, settle, names: () => list.map(x => ({ k: x.k, name: x.name })), here: f => { seen = f; }, clear: () => { list = []; log = []; push(); } };
};
Object.assign(module.exports, { SAYS });
