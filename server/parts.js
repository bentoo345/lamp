// The parts of LAMP: presentation now, lights and mixing later (v3.3). Each has a window of its own, and a joined computer (desks.js) may be let into some and not others.
// A part with a program (run) works as a process of its own: if it stops by mistake, the slides go on, and it is started again with what it last knew.
// To add one: give it `ready: true`, a page in public/, and a program that server/part.js can load. What it may be asked goes over the open line: { type: 'part', part, do: {…} }.
const path = require('path'), { fork } = require('child_process');
const LIST = [
  { id: 'slides', name: 'Presentation', page: 'operator.html', ready: true },
  { id: 'lights', name: 'Lights', page: 'lights.html', ready: true, run: path.join(__dirname, 'lights/program.js') },   // v4.0
  { id: 'sound', name: 'Mixer', page: 'mixer.html' },
];

// tell(message): to everybody who may see that part. show(message): only to the windows of that part, for what is over in a moment. file(id): where that part keeps its own things. all: the list, given only by the tests
module.exports = ({ tell, show = () => {}, file = () => '', all = LIST }) => {
  const parts = all.filter(p => p.ready), on = new Map(); let over = false;
  function run(p) {
    const w = on.get(p.id) || { state: null, live: null, up: false, slow: 250, child: null }; on.set(p.id, w);
    const c = w.child = fork(path.join(__dirname, 'part.js'), [p.run], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }), began = Date.now();
    c.on('message', m => { if (!m || typeof m !== 'object' || w.child !== c) return; if ('say' in m) return show({ type: 'part', part: p.id, say: m.say }); if (m.up) { w.up = true; if (w.live) c.send({ live: w.live }, () => {}); } if ('state' in m) w.state = m.state; tell(now(p.id)); });
    c.on('error', e => console.error(`Part ${p.id}:`, e.message));
    c.once('close', () => { if (over || w.child !== c) return; w.up = false; w.child = null; tell(now(p.id)); if (Date.now() - began > 10000) w.slow = 250; setTimeout(() => { if (!over) run(p); }, w.slow).unref(); w.slow = Math.min(10000, w.slow * 2); });
    c.send({ state: w.state, file: file(p.id) }, () => {});
  }
  const now = id => { const w = on.get(id); return { type: 'part', part: id, up: !!w && w.up, state: w ? w.state : null }; };
  const ask = (id, what) => { const w = on.get(id); if (!w || !w.up || !w.child || !w.child.connected || !what || typeof what !== 'object' || Array.isArray(what)) return false; w.child.send({ do: what }, () => {}); return true; };
  // what is live in the service, for a part that follows it (lights/follow.js)
  const live = (id, m) => { const w = on.get(id); if (!w) return; w.live = m; if (w.up && w.child && w.child.connected) w.child.send({ live: m }, () => {}); };
  for (const p of parts) if (p.run) run(p);
  process.once('exit', () => { over = true; for (const w of on.values()) if (w.child) w.child.kill(); });
  return { list: () => parts.map(({ id, name, page }) => ({ id, name, page })), has: id => parts.some(p => p.id === id), running: () => [...on.keys()], now, ask, live };
};
