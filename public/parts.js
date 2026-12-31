// The parts of LAMP (server/parts.js), each in a window of its own; and this window on a computer that has joined another (server/desks.js).
window.Parts = (() => {
  const heard = new Map(), now = new Map(), here = 'slides'; let all = [];
  const open = p => p.id === here ? 0 : window.lamp && lamp.openPart ? lamp.openPart(p.id, p.page) : window.open('/' + p.page, 'lamp-' + p.id);
  const bar = document.createElement('span'); bar.className = 'seg'; bar.id = 'parts'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Parts of LAMP'); $('header h1').after(bar);
  bar.onclick = e => { const b = e.target.closest('button'); if (b) open(all.find(p => p.id === b.dataset.p)); };
  async function load() { const r = await fetch('/api/parts').then(r => r.json()).catch(() => ({})); all = r.parts || []; bar.hidden = all.length < 2; bar.innerHTML = all.map(p => `<button data-p="${E(p.id)}"${p.id === here ? ' class="on"' : ''}>${E(p.name)}</button>`).join(''); }   // one part: nothing to choose, so nothing to see
  load();
  if (AWAY) {
    const s = document.createElement('span'); s.id = 'away'; s.innerHTML = '<span>Working with the main computer</span> <button>Leave</button>'; $('#bat').before(s);
    s.querySelector('button').onclick = async () => { if (!await askYesNo('Leave the main computer?\n\nTo come back, type its PIN again. What is on the screens stays.')) return; await fetch('/api/join', { method: 'POST', body: '{"leave":true}' }); location.replace('/join.html'); };
  }
  return { get all() { return all; }, load, open, on: (id, f) => { heard.set(id, f); if (now.has(id)) f(now.get(id)); }, hear: m => { now.set(m.part, m); const f = heard.get(m.part); if (f) f(m); }, ask: (part, what) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ type: 'part', part, do: what })) };
})();
