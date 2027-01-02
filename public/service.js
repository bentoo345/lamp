// v2.8: saved services, headings, notes, the song order, countdowns and the speaker's timer, Recently deleted and the song history.
// Uses the main window's own globals: svc, svcAt, renderLive, api, toast, ask, askYesNo, cur, idx, go, next, inPlan, planOf.
window.Services = (() => {
  const post = (u, b) => api(u, { method: 'POST', body: JSON.stringify(b) }), q = s => document.querySelector(s);
  const key = () => Math.random().toString(36).slice(2, 10), pad = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const sunday = () => { const d = new Date(); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return iso(d); };
  const freeSunday = () => { const d = new Date(sunday() + 'T12:00'); while (list.some(s => s.day === iso(d))) d.setDate(d.getDate() + 7); return iso(d); };   // the next one without a service
  const day = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => { if (!s) return ''; const d = new Date(s + 'T12:00'); return d.toLocaleDateString(document.documentElement.lang || 'en-GB', d.getFullYear() === new Date().getFullYear() ? o : { ...o, year: 'numeric' }); };
  const btn = (a, t, more = '') => `<button data-a="${a}"${more}>${t}</button>`;

  // ---- which service is open. The page holds its items (svc); every change is saved a moment later
  let open = null, list = [], templates = [], saved = '', timer = 0, ready = false, saving = null;
  const sig = () => JSON.stringify(svc);
  const told = (what, where, undo) => toast(I18N.t('Added {} to {}').replace('{}', () => what).replace('{}', () => where), 0, undo), quoted = s => '“' + s.name + (s.day ? ' · ' + day(s.day) : '') + '”';
  const label = plain => { const s = open || { name: I18N.t('New service'), day: open ? '' : sunday() }, x = s.name + (s.day ? ' · ' + day(s.day) : ''); return plain ? x : '“' + x + '”'; };
  const byDay = (a, b) => (a.day || '9') < (b.day || '9') ? -1 : (a.day || '9') > (b.day || '9') ? 1 : 0;
  const head = () => { if (open) { const i = list.findIndex(s => s.uid === open.uid), me = { ...open, n: svc.filter(s => svcT(s) !== 'head').length }; delete me.items; if (i < 0) list.push(me); else list[i] = me; }
    if (!q('#sv_home').hidden) drawList(); q('#sv_name').textContent = open ? open.name : I18N.t('New service'); q('#sv_day').textContent = open ? day(open.day) : ''; q('#sv_day').hidden = !(open && open.day); };
  function changed() { if (!ready || sig() === saved) return; localStorage.gsvd = 1; clearTimeout(timer); timer = setTimeout(save, 300); }
  async function save() {
    if (!ready) return;   // which service is open has not been read yet: what is here may be an older list (v2.11.2)
    clearTimeout(timer); if (saving) await saving; const now = sig(); if (now === saved || (!open && !svc.length)) return;
    saving = post('/api/services', { uid: open ? open.uid : '', items: JSON.parse(now), open: true, ...(open ? { was: JSON.parse(saved) } : { name: 'Service', day: sunday() }) }).then(r => { if (r.uid) { open = { ...r, items: undefined }; const still = sig() === now; saved = now; if (r.both && still) { const at = svc[svcAt]; svc = r.items; saved = sig(); svcAt = at ? svc.findIndex(x => x.k === at.k) : -1; renderLive(); }   // another window added or moved something at the same moment
      if (still) delete localStorage.gsvd; head(); } }, () => {}).then(() => { saving = null; });
    await saving; if (sig() !== saved) changed();
  }
  addEventListener('pagehide', () => { if (localStorage.gsvd && open && sig() !== saved) fetch('/api/services', { method: 'POST', keepalive: true, body: JSON.stringify({ uid: open.uid, items: svc, was: JSON.parse(saved) }) }).catch(() => {}); });
  // take what the library has: at the start, after switching, and when another laptop has changed this service
  function take(d, fresh) {
    list = d.list; templates = d.templates || []; if (localStorage.gsvd && !fresh && d.open && open && d.open.uid === open.uid) return head();   // a change here is still on its way
    open = d.open; if (!open || window.View && View.split) show(!!open); const was = svc[svcAt]; if (open || fresh) { svc = open ? open.items : []; svcAt = lvPart ? svcIdx() : was ? svc.findIndex(s => s.k === was.k) : -1; }
    saved = sig(); if (!open) saved = '[]'; head(); renderLive();
  }
  async function start() {
    const d = await api('/api/services'); list = d.list; templates = d.templates || [];
    if (d.open && localStorage.gsvd) { open = d.open; saved = JSON.stringify(open.items); ready = true; head(); return changed(); }   // LAMP closed before the last change was saved
    ready = true; if (d.open) take(d); else { saved = '[]'; head(); changed(); }   // the first time: the order made in an older LAMP becomes a saved service
  }
  // the MD kept something with this service (server/md.js): the page has its own copy of the items, which must not write the old ones back
  function kept(m) {
    const x = open && open.uid === m.uid && svc.find(s => s.k === m.k); if (!x) return; const clean = sig() === saved;
    for (const [k, v] of Object.entries(m.set)) if (v === null) delete x[k]; else x[k] = v; if (clean) saved = sig(); renderLive();
  }
  async function switchTo(uid) { await save(); svcAt = -1; delete localStorage.gsvd; take(await post('/api/services/open', { uid }), true); }
  async function library() {   // something changed underneath: read everything again, without disturbing the page
    cache.clear(); await Promise.all([Folders.load(), load(), loadPres(), loadMedia(), loadSettings()]);
    if (pv && !pv.timer) { const x = kind(pv) === 'media' ? mById(pv.id) : await api(`/api/${kind(pv) === 'song' ? 'songs' : 'pres'}/${pv.id}`); if (!x || !x.id) { pv = null; renderPv(); } }
    await save(); take(await api('/api/services')); if (!q('#sv_home').hidden) drawList();
  }

  // ---- the services, as folders: a list first, and one service when it is pressed
  const show = on => { q('#sv_home').hidden = on; q('#sv_flow').hidden = !on; if (!on) drawList(); };
  const refresh = async () => { await save(); list = (await api('/api/services')).list; head(); drawList(); };
  // the services in three groups. pick: a window to choose one from, without its menu
  function groups(pick) {
    const now = iso(new Date()), l = [...list].sort(byDay), one = s => { const d = s.day && new Date(s.day + 'T12:00'), loc = document.documentElement.lang || 'en-GB', on = open && s.uid === open.uid, lv = cur && svUid === s.uid;
      return `<div class="svr${on ? ' on' : ''}" data-u="${E(s.uid)}" tabindex="0" role="button"><div class="dt" data-raw>${d ? `<b>${d.getDate()}</b><small>${E(d.toLocaleDateString(loc, { month: 'short' }))}</small>` : '<b>–</b>'}</div><div class="nm"><b data-raw>${E(s.name)}</b><small>${d ? `<span data-raw>${E(d.toLocaleDateString(loc, { weekday: 'long' }) + (d.getFullYear() === new Date().getFullYear() ? '' : ' · ' + d.getFullYear()))}</span> · ` : ''}<span>${s.n} item${s.n === 1 ? '' : 's'}</span></small>${s.day === now || lv ? `<div class="tgs" style="display:flex;gap:5px;margin-top:3px">${lv ? '<i class="tg lv">Live</i>' : ''}${s.day === now ? '<i class="tg nx">Today</i>' : ''}</div>` : ''}</div>${pick ? '' : btn('more', '⋯', ' title="More"')}</div>`; };
    const part = (t, x) => x.length ? `<h4>${t}</h4>` + x.map(one).join('') : '', old = l.filter(s => s.day && s.day < now).reverse();
    return part('Coming up', l.filter(s => s.day >= now)) + part('No date', l.filter(s => !s.day)) + (pick && old.length ? `<details${old.length < l.length ? '' : ' open'}><summary>Earlier</summary>${old.map(one).join('')}</details>` : part('Earlier', old));
  }
  const drawList = () => setHtml(q('#sv_list'), groups() || '<p class="m">No services yet. Make one for each week: it works like a folder for that day’s songs, passages, slides and media.</p>');

  // ---- + on a song, passage, slide show, picture or piece of music: a window asks which service it goes into
  let adding = [];
  const what = l => l.length === 1 ? '“' + l[0].title + '”' : I18N.t(l.length + (l.every(x => x.t === 'song') ? ' songs' : ' items'));
  async function add(items) {
    if (!items.length) return; adding = items; await save(); q('#adp_t').textContent = I18N.t('Add {} to').replace('{}', () => what(items)); q('#adp_l').innerHTML = groups(true) || '<p class="m">No services yet.</p>';
    q('#adp').showModal(); const first = q('#adp_l .svr.on') || q('#adp_l .svr'); (first && first.offsetParent ? first : q('#adp_n')).focus();   // the service you were last in: press Return
  }
  const into = once(async uid => {
    const s = list.find(x => x.uid === uid); if (!s) return;
    if (open && open.uid === uid) svcAdd(...adding); else { const r = await post('/api/services/add', { uid, items: adding }); if (r.error) return toast(r.error, 1); s.n = r.items.filter(x => x.t !== 'head').length; drawList(); }
    q('#adp').close(); told(what(adding), quoted(s));
  });
  q('#adp_l').onclick = e => { const r = e.target.closest('.svr'); if (r) into(r.dataset.u); };
  q('#adp_l').onkeydown = e => { const r = e.target.closest('.svr'), l = [...q('#adp_l').querySelectorAll('.svr')].filter(x => x.offsetParent), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!r) return;
    if (d) { e.preventDefault(); const n = l[l.indexOf(r) + d]; if (n) n.focus(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); into(r.dataset.u); } };
  q('#adp_n').onclick = () => form('New service', 'Sunday service', freeSunday(), async o => {
    const s = await post('/api/services', { ...o, items: adding, open: !open }), d = await api('/api/services'); if (open) { list = d.list; drawList(); } else take(d, true); q('#adp').close(); told(what(adding), quoted(s)); });
  const enter = async uid => { if (!open || open.uid !== uid) await switchTo(uid); show(true); };
  const dock = () => { show(!!open); if (!open) refresh(); };   // views.js: the service in a place of its own
  const tab = v => { if (v === 'serv') { show(false); refresh(); } };
  q('#sv_back').onclick = () => { show(false); refresh(); };
  // the background of a service
  const swatch = b => `<span class="mon">${b ? stillBg(b) : ''}</span>`, real = id => id === 'none' ? null : mById(id);
  const bgName = v => v === 'none' ? I18N.t('No background') : (real(v) || {}).name || '';   // '' = nothing chosen
  const serviceBg = () => { pick(label(1), 'Behind the songs, Bible passages and countdowns of this service.', open.bg, 'Default background', gset.bg, setServiceBg); };
  const setServiceBg = async bg => { const n = await post('/api/services', { uid: open.uid, bg }); if (open.uid === n.uid) open = { ...open, bg: n.bg }; head(); renderLive(); renderPv(); };
  // a window with a picture of each background. same, under: the first choice and what it looks like
  let picked = null, bgCur = null, bgSame = null;
  function pick(title, about, now, same, under, fn, none = same !== 'No background') { q('#bgp_t').textContent = I18N.t('Background') + ': ' + title; q('#bgp_m').textContent = about; bgCur = now; bgSame = [same, under, none]; picked = fn; drawPick(); if (!q('#bgp').open) q('#bgp').showModal(); }
  function drawPick() {
    const tile = (v, pic, name, raw) => `<button data-v="${v}"${String(bgCur || '') === String(v) ? ' class="on"' : ''}>${swatch(pic)}<span${raw ? ' data-raw' : ''}>${E(name)}</span></button>`;
    setHtml(q('#bgp_l'), tile('', real(bgSame[1]), bgSame[0]) + (bgSame[2] ? tile('none', null, 'No background') : '') + bgs.map(b => tile(b.id, b, b.name, 1)).join('')); paintStills();
  }
  q('#bgp_l').onclick = async e => { const b = e.target.closest('button'); if (!b) return; q('#bgp').close(); await picked(b.dataset.v === 'none' ? 'none' : +b.dataset.v || null); };
  q('#bgp_a').onclick = () => q('#bgp_f').click(); q('#bgp_f').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await upload(f, 'bg'); drawPick(); };
  // what part i has when it has none of its own
  const FROM = { song: 'From the song', head: 'From the heading', service: 'From this service', tab: 'From the Bible default', songs: 'Default background' };
  const under = i => { const s = svc[i], t = svcT(s), items = svc.map((s, n) => n === i ? { ...s, bg: null } : s); return Chords.bgOf({ tab: t === 'pres' ? 'bible' : 'songs', song: t === 'song' ? s.id : 0, sv: { items, bg: open && open.bg }, i }, gset, mById); };
  function pickBg(s) {
    pick(s.title, svcT(s) === 'head' ? 'Behind everything under this heading, up to the next one.' : 'Only for this part of the service.', s.bg, FROM[under(svc.indexOf(s)).from], under(svc.indexOf(s)).bg, bg => { const me = svc.find(x => x.k === s.k); if (!me) return; if (bg) me.bg = bg; else delete me.bg; renderLive(); renderPv(); });
  }
  let job = null;
  // tpl: offer the templates to start from
  const form = (title, name, d, fn, tpl) => { q('#sve_f').innerHTML = `<option value="">${E(I18N.t('Empty'))}</option>` + templates.map(t => `<option value="${t.uid}">${E(t.name)}</option>`).join(''); q('#sve_fl').hidden = q('#sve_f').hidden = !(tpl && templates.length); q('#sve_x').hidden = true; q('#sve_t').textContent = title; q('#sve_n').value = name; q('#sve_d').value = d; job = fn; q('#sve').showModal(); q('#sve_n').select(); };
  q('#sve_ok').onclick = once(async () => { const f = job; if (!f) return; await f({ name: q('#sve_n').value.trim() || 'Service', day: q('#sve_d').value, from: q('#sve_f').value }); q('#sve').close(); });
  q('#sve_f').onchange = e => { const t = templates.find(t => t.uid === e.target.value); q('#sve_x').hidden = !t; if (t) q('#sve_n').value = t.name; };
  q('#sve_x').onclick = async () => { const t = templates.find(t => t.uid === q('#sve_f').value); if (!t || !await askYesNo(I18N.t('Delete the template “{}”? It stays in Recently deleted for 30 days.').replace('{}', () => t.name))) return; templates = (await post('/api/services/delete', { uid: t.uid })).templates; form('New service', 'Sunday service', q('#sve_d').value, fromNew, true); };
  for (const id of ['#sve_n', '#sve_d']) q(id).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#sve_ok').click(); } };
  const fresh = async o => { await save(); const s = await post('/api/services', o); await switchTo(s.uid); show(true); return s; };
  // take back a service made a moment ago (it goes to Recently deleted), and open the one that was open before
  const unmake = async (uid, back) => { await save(); let d = await post('/api/services/delete', { uid }); if (back) d = await post('/api/services/open', { uid: back }); svcAt = -1; delete localStorage.gsvd; take(d, true); };
  const fromNew = async o => { await save(); const s = await post('/api/services/new', o); await switchTo(s.uid); show(true); };
  q('#sv_new').onclick = () => form('New service', 'Sunday service', freeSunday(), fromNew, true);
  async function template(s) { const n = await ask('Save as a template called', s.name); if (!n || !n.trim()) return; await save(); templates = (await post('/api/services/template', { uid: s.uid, name: n.trim() })).templates || templates; toast('Template saved, without the songs and Bible passages. Choose it when you make a new service.'); }
  async function sheet(s) { await save(); const r = await post('/api/services/sheet', { uid: s.uid, show: true }); toast(r.error || 'Run sheet saved in Downloads', !!r.error); }
  const rename = s => form('Name and date', s.name, s.day, async o => { await save(); const n = await post('/api/services', { uid: s.uid, ...o }); if (open && open.uid === n.uid) open = { ...open, name: n.name, day: n.day }; await refresh(); renderLive(); });
  // for the assistant: read a service without opening it, and change the name or the date of the open one
  const read = async uid => { await save(); return api('/api/services/items?uid=' + encodeURIComponent(uid)); };
  const relabel = async o => { await save(); if (!open) return false; const n = await post('/api/services', { uid: open.uid, ...o }); if (n.error) throw new Error(n.error); if (open.uid === n.uid) open = { ...open, name: n.name, day: n.day }; await refresh(); renderLive(); return true; };
  const copy = s => form('Copy service', s.name, freeSunday(), async o => { await save(); const at = open ? open.uid : '', was = await post('/api/services/open', { uid: s.uid }); await post('/api/services/open', { uid: at }); await fresh({ ...o, bg: was.open.bg || null, items: was.open.items.map(x => ({ ...x, k: key() })) }); });
  async function del(s) { if (!await askYesNo('Delete the service “' + s.name + '”? The songs and slides stay in the library, and the service stays in Recently deleted for 30 days.')) return;
    if (open && open.uid === s.uid) await save(); const d = await post('/api/services/delete', { uid: s.uid }); if (open && open.uid === s.uid) { svcAt = -1; delete localStorage.gsvd; list = d.list; take(d, true); } list = d.list; head(); show(false); }
  const pop = (e, items, fn) => { const cm = $('#cm'); e.preventDefault(); e.stopPropagation(); menu.hidden = true; cm.innerHTML = items.map(([x, a, now]) => `<button data-a="${a}"${a === 'd' ? ' class="danger"' : ''}><span>${x}</span>${now ? `<small data-raw>${E(now)}</small>` : ''}</button>`).join(''); cm.hidden = false;
    cm.style.left = Math.min(e.clientX, innerWidth - 230) + 'px'; cm.style.top = Math.max(4, Math.min(e.clientY, innerHeight - 40 - items.length * 34)) + 'px'; cm.onclick = ev => { const b = ev.target.closest('button'); cm.hidden = true; if (b) fn(b.dataset.a); }; };
  const svMenu = (s, e, inside) => pop(e, [...(inside ? [] : [['Open', 'open']]), ['Name and date', 'n'], ...(inside ? [['Background', 'g', bgName(open.bg)]] : []), ...(inside ? [['Check this service', 'k'], ['Practice', 'q']] : []), ['Run sheet', 'p'], ['Copy to a new service', 'c'], ['Save as template', 'm'], ...(inside && svc.length ? [['Remove all items', 'x']] : []), ['Delete', 'd']], async a => {
    if (a === 'open') enter(s.uid); else if (a === 'n') rename(s); else if (a === 'g') serviceBg(); else if (a === 'k') Sunday.open(); else if (a === 'q') Sunday.practise(); else if (a === 'c') copy(s); else if (a === 'p') sheet(s); else if (a === 'm') template(s); else if (a === 'd') del(s); else if (a === 'x' && await askYesNo('Clear the service order?')) { svc = []; svcAt = -1; renderLive(); } });
  q('#sv_more').onclick = async e => { await save(); if (open) svMenu(open, e, true); };
  q('#sv_list').onclick = e => { const x = e.target.closest('.svr'), s = x && list.find(s => s.uid === x.dataset.u); if (!s) return; if (e.target.closest('button')) svMenu(s, e); else enter(s.uid); };
  q('#sv_list').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('.svr')) enter(e.target.dataset.u); };
  q('#sv_list').oncontextmenu = e => { const x = e.target.closest('.svr'), s = x && list.find(s => s.uid === x.dataset.u); if (s) svMenu(s, e); };

  // ---- headings, notes and countdowns
  const menu = q('#sv_menu'), GO = [['songs', 'Songs'], ['bible', 'Bible'], ['pres', 'Presentations'], ['media', 'Media'], ['music', 'Music']];
  menu.innerHTML = `<button data-a="head"><b>Heading</b><span>Such as Worship, Sermon or Communion</span></button><button data-a="timer"><b>Countdown</b><span>“Service starts in 5:00” on the main screen</span></button><p class="m" style="font-size:11.5px;margin:6px 10px 4px">From the library: opens that tab. Press + there and choose this service. Your own countdown videos are in Media.</p><div style="display:flex;flex-wrap:wrap;gap:4px;padding:2px 8px 8px">${GO.map(([v, t]) => `<button data-v="${v}" style="width:auto;display:inline-block;padding:4px 10px;border:1px solid var(--b)">${t}</button>`).join('')}</div>`;
  q('#sv_add').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; }; addEventListener('click', () => { menu.hidden = true; });
  menu.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v) return q('#rail [data-v=' + b.dataset.v + ']').click();
    if (b.dataset.a === 'head') headForm(null); else timerForm(null); };
  // a heading: its name, and minutes for the speaker's timer if it needs them (begin in server/live.js starts it)
  let hdAt = ''; function headForm(s) { hdAt = s ? s.k : ''; q('#hd_t').value = s ? s.title : ''; q('#hd_m').value = s && s.mins || ''; q('#hdd').showModal(); q('#hd_t').select(); }
  q('#hd_ok').onclick = () => { const t = q('#hd_t').value.trim(), n = Math.min(300, parseFloat(q('#hd_m').value.replace(',', '.')) || 0), s = svc.find(x => x.k === hdAt); if (!t) return q('#hd_t').focus(); q('#hdd').close(); if (!hdAt) return svcAdd({ t: 'head', title: t, ...(n > 0 ? { mins: n } : {}) }); if (!s) return; s.title = t; if (n > 0) s.mins = n; else delete s.mins; renderLive(); };
  for (const i of ['#hd_t', '#hd_m']) q(i).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#hd_ok').click(); } };
  const timeHead = async k => { if (talk && talk.head === k && (talk.end || talk.left)) return; await save();   /* running: a stray press must not start it again */ go({ talk: { head: k } }); };
  function itemMenu(i, e) {
    const s = svc[i], t = svcT(s);
    const items = [...(t === 'head' ? [['Name and timer', 'r', s.mins ? I18N.t('{} min').replace('{}', s.mins) : '']] : [[t === 'track' ? 'Play' : 'Send live', 'l'], ...(t === 'timer' ? [['Edit', 't']] : [])]), ...(t === 'song' ? [['Song order', 'o'], ...(tonguesOf(itemData('song', s.id)).length ? [['Languages', 'y', s.lang ? langName(s.lang, itemData('song', s.id)) : '']] : [])] : []), ...(hasBg(s) && t !== 'timer' ? [['Background', 'g', bgName(s.bg)]] : []), ['Note', 'n'], ...(t === 'song' ? [['Band note', 'b'], ...(s.swaps || s.bpm ? [['Rehearsal changes', 'h', [s.swaps && s.swaps.l.map(x => x.from + '→' + x.to).join(' '), s.bpm && s.bpm + ' BPM'].filter(Boolean).join(' · ')]] : [])] : []),
      ...(i ? [['Move up', 'u']] : []), ...(i < svc.length - 1 ? [['Move down', 'w']] : []), ['Duplicate', 'c'], ['Remove', 'd']];
    pop(e, items, async a => { const j = () => svc.findIndex(x => x.k === s.k), me = () => svc[j()];
      if (a === 'o') order(s); else if (a === 'y') pickLang(itemData('song', s.id), s.lang || '', v => { if (!me()) return; if (v) me().lang = v; else delete me().lang; renderLive(); if (j() === svcAt && matches(s, cur)) go({ lang: v }); if (pv && pv.part === s.k) previewSvc(me()); }, true); else if (a === 'g') pickBg(s); else if (a === 'u' || a === 'w') svcMove(j(), j() + (a === 'u' ? -1 : 1)); else if (a === 'l') goItem(j(), 0); else if (a === 't') timerForm(s);
      else if (a === 'n') { const v = await ask('A note for whoever runs this, such as “Dim the lights”. It shows above Live when this is next, and on the run sheet, never on the screens or phones. Leave it empty to remove it.', s.note || ''); if (v === null || !me()) return; if (v.trim()) me().note = v.trim(); else delete me().note; renderLive(); }
      else if (a === 'b') bandNote(s.k);
      else if (a === 'h') { if (await askYesNo('Remove the chords and the tempo kept at the rehearsal? The song is then played as it is in the library.') && me()) { delete me().swaps; delete me().bpm; renderLive(); } }
      else if (a === 'r') { if (me()) headForm(me()); }
      else if (a === 'c') { const n = j(); svc.splice(n + 1, 0, { ...JSON.parse(JSON.stringify(s)), k: key() }); if (svcAt > n) svcAt++; renderLive(); }
      else if (a === 'd') { const n = j(); if (n < 0) return; svc.splice(n, 1); svcAt = svcAt === n ? -1 : svcAt > n ? svcAt - 1 : svcAt; renderLive(); } });
  }
  $('#svc').oncontextmenu = e => { const r = e.target.closest('.row'); if (!r) return; e.preventDefault(); itemMenu(+r.dataset.i, e); };
  let tmItem = null; const tmShow = () => { const u = q('#tm_k').value === 'u'; q('#tm_m').hidden = u; q('#tm_u').hidden = !u; q('#tm_l').textContent = u ? 'Time' : 'Minutes'; };
  function timerForm(s) { tmItem = s; q('#tm_t').value = s ? s.title : I18N.t('Service starts in'); q('#tm_k').value = s && s.until ? 'u' : 'm'; q('#tm_m').value = s && s.mins || 5; q('#tm_u').value = s && s.until || '10:00'; q('#tm_a').checked = !!(s && s.auto); const more = media.filter(m => m.type !== 'youtube' && !bgs.some(b => b.id === m.id));
    q('#tm_b').innerHTML = bgOpts(s && s.bg, 'part') + (more.length ? `<optgroup label="${E(I18N.t('Media'))}">${more.map(m => `<option value="${m.id}">${E(m.name)}</option>`).join('')}</optgroup>` : ''); q('#tm_b').value = String(s && s.bg || ''); q('#tm_z').value = s && s.size || 100; q('#tm_c').value = s && s.color || '#ffffff'; tmShow(); tmPv(); q('#tmd').showModal();
    tsFonts('tm').then(() => { q('#tm_f').innerHTML = q('#tm_font').innerHTML; q('#tm_f').value = s && s.font || ''; tmPv(); }); }
  // how it will look, on the same card as in the Live column
  const tmPv = () => { const v = tmRead(); q('#tm_zn').textContent = v.size + '%'; setHtml(q('#tm_pv'), slideMon(Chords.cdSlide(v.title, 0, v.until || Chords.left(v.mins * 60000), v), { timer: {}, bg: v.bg || under(tmItem ? svc.findIndex(x => x.k === tmItem.k) : svc.length) })); paintStills(); };
  q('#tmd').addEventListener('input', () => tmPv()); q('#tm_k').onchange = () => { tmShow(); tmPv(); };
  const tmRead = () => ({ t: 'timer', k: tmItem ? tmItem.k : key(), title: q('#tm_t').value.trim(), mins: Math.min(600, Math.max(.5, +q('#tm_m').value || 5)), until: q('#tm_k').value === 'u' ? q('#tm_u').value : '', bg: q('#tm_b').value === 'none' ? 'none' : +q('#tm_b').value || null, font: q('#tm_f').value, size: +q('#tm_z').value || 100, color: q('#tm_c').value, auto: q('#tm_a').checked, ...(tmItem && tmItem.note ? { note: tmItem.note } : {}) });
  const tmSave = () => { const v = tmRead(), i = svc.findIndex(x => x.k === v.k); if (i < 0) svc.push(v); else svc[i] = v; renderLive(); if (i >= 0 && tmItem && cur && cur.timer && cur.timer.k === v.k) go({ timer: { ...v, ...(v.mins === tmItem.mins && v.until === tmItem.until ? { end: cur.timer.end } : {}) }, part: v.k, blank, clear: clr });   // it is live: the new look shows at once, and the time runs on
    q('#tmd').close(); return svc.findIndex(x => x.k === v.k); };
  q('#tm_ok').onclick = tmSave; q('#tm_go').onclick = () => { const n = tmSave(); tmItem = null; goItem(n, 0); };
  q('#tmbar').onclick = e => { const n = +e.target.dataset.n; if (n) go({ timer: { add: n } }); };

  // ---- notes for the band: one for the whole song, one for each part. The MD can write them too (Rehearsal, public/md.js)
  let bnK = '';
  async function bandNote(k) {
    const s = svc.find(x => x.k === k), g = s && await api('/api/songs/' + s.id); if (!g || !g.id) return toast('That song is no longer in the library', 1); bnK = k; q('#bn_t').textContent = g.title;
    const one = (n, v, c) => `<label style="display:grid;grid-template-columns:110px 1fr;gap:10px;align-items:center;margin-bottom:6px">${n ? `<b data-raw style="color:${c}">${E(n)}</b>` : '<b>Whole song</b>'}<input data-n="${E(n)}" maxlength="200" value="${E(v || '')}"></label>`;
    q('#bn_l').innerHTML = one('', s.band) + [...new Set(Chords.parts(g.body).map(p => p.name))].map(n => one(n, (s.bandIn || {})[n], Chords.color(n))).join(''); q('#bnd').showModal(); q('#bn_l input').focus();
  }
  q('#bn_ok').onclick = () => {
    const s = svc.find(x => x.k === bnK), l = [...q('#bn_l').querySelectorAll('input')].map(i => [i.dataset.n, i.value.trim()]).filter(x => x[1]); q('#bnd').close(); if (!s) return;
    const all = l.find(x => !x[0]), in_ = l.filter(x => x[0]); if (all) s.band = all[1]; else delete s.band; if (in_.length) s.bandIn = Object.fromEntries(in_); else delete s.bandIn; renderLive();
  };
  q('#bn_l').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#bn_ok').click(); } };

  // ---- the order of a song
  let oSong = null, oItem = null, oParts = [], oList = [], oLive = false;
  const words = p => (p.text.split('\n').map(l => l.replace(/\[[^\]]*\]/g, '').trim()).find(l => l && !/^\{/.test(l)) || '').slice(0, 60);
  function drawOrder(keepText) {
    q('#ord_have').innerHTML = oParts.map((p, i) => `<button data-i="${i}" style="--c:${Chords.color(p.name)}"><span class="m">+</span><span style="min-width:0"><b data-raw>${E(p.name)}</b><small data-raw>${E(words(p))}</small></span></button>`).join('');
    q('#ord_l').innerHTML = oList.map((t, i) => { const p = oParts.find(p => p.tok === t); return p ? `<div class="orw" data-i="${i}" tabindex="0" style="--c:${Chords.color(p.name)}"><span class="n">${i + 1}</span><span style="min-width:0"><b data-raw>${E(p.name)}</b></span><button data-a="x" title="Take it out">×</button></div>` : ''; }).join('') || '<p class="m">Nothing yet. Press the sections on the left in the order you will sing them.</p>';
    if (!keepText) q('#ord_s').value = oList.map(t => (oParts.find(p => p.tok === t) || {}).code).filter(Boolean).join(' ');
  }
  async function order(s, live) {
    const got = await api('/api/songs/' + s.id); if (!got.id) return toast('That song is no longer in the library', 1);
    oSong = got; oItem = live ? null : s; oLive = !!live; oParts = Chords.parts(got.body); if (!oParts.length) return toast('This song has no sections yet. Add them in Edit.', 1);
    const have = t => oParts.some(p => p.tok === t); oList = (live ? cur.order : s.order) || []; oList = oList.filter(have); if (!oList.length) oList = oParts.map(p => p.tok);
    q('#ord_t').textContent = got.title; q('#ord_m').textContent = ''; drawOrder(); q('#ord').showModal(); q('#ord_l').focus();
  }
  q('#ord_have').onclick = e => { const b = e.target.closest('button'); if (b) { oList.push(oParts[+b.dataset.i].tok); q('#ord_m').textContent = ''; drawOrder(); q('#ord_l').scrollTop = 1e5; } };
  q('#ord_no').onclick = () => { oList = []; q('#ord_m').textContent = ''; drawOrder(); };
  q('#ord_s').oninput = e => { const r = Chords.readOrder(oSong.body, e.target.value); oList = r.order; drawOrder(true); q('#ord_m').textContent = r.bad.length ? 'Not in this song: ' + r.bad.join(', ') : ''; };
  q('#ord_s').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#ord_ok').click(); } };
  q('#ord_rs').onclick = () => { oList = oParts.map(p => p.tok); q('#ord_m').textContent = ''; drawOrder(); };
  const ol = q('#ord_l');
  const oMove = (a, b) => { if (oList[b] === undefined) return; oList.splice(b, 0, oList.splice(a, 1)[0]); drawOrder(); }; dragList(ol, '.orw', oMove);
  const oDrop = i => { oList.splice(i, 1); drawOrder(); (ol.children[Math.min(i, oList.length - 1)] || ol).focus(); };
  ol.onclick = e => { if (e.target.dataset.a === 'x') oDrop(+e.target.closest('.orw').dataset.i); };
  ol.onkeydown = e => { if (!e.target.matches('.orw')) return; const i = +e.target.dataset.i, d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (d) { e.preventDefault(); if (oList[i + d] === undefined) return; if (e.altKey) oMove(i, i + d); ol.children[i + d].focus(); } else if (['Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); oDrop(i); } };
  const written = l => !l.length || JSON.stringify(l) === JSON.stringify(oParts.map(p => p.tok));
  q('#ord_ok').onclick = () => {
    const v = written(oList) ? null : oList, i = oLive ? (matches(svc[svcAt], cur) ? svcAt : -1) : svc.findIndex(x => oItem && x.k === oItem.k);
    if (svc[i]) { if (v) svc[i].order = v; else delete svc[i].order; }
    if (cur && kind(cur) === 'song' && cur.id === oSong.id && (oLive || i === svcAt)) go({ order: v });   // the live song stays on the section it is on
    renderLive(); if (pv && kind(pv) === 'song' && pv.id === oSong.id) preview(pv.id, false, v, itemOf(pv)); q('#ord').close(); toast('Song order saved');
  };

  // ---- the live song's order, as a row of buttons above its slides
  const bar = q('#ordb'); let toks = [];
  function strip() {
    const on = kind(cur) === 'song' && !!cur.body; bar.hidden = !on; if (!on) return;
    const sl = SL(cur), ps = Chords.parts(cur.src || cur.body), secs = Chords.sections(sl).filter(s => !s.empty), here = secs.filter(s => s.i <= idx).pop(); if (secs.length < 2) { bar.hidden = true; return; }
    toks = cur.order ? cur.order.filter(t => ps.some(p => p.tok === t)) : ps.map(p => p.tok); if (toks.length !== secs.length) toks = secs.map(s => (ps.find(p => p.name === s.name) || {}).tok);
    const plan = matches(svc[svcAt], cur) ? svc[svcAt].order || null : planOf(cur.id), off = JSON.stringify(cur.order || null) !== JSON.stringify(plan) && !(!plan && cur.order && JSON.stringify(cur.order) === JSON.stringify(ps.map(p => p.tok)));
    setHtml(bar, secs.map((s, n) => { const p = ps.find(p => p.tok === toks[n]); return `<button class="oc1${here && s.i === here.i ? ' on' : ''}" data-i="${s.i}" data-n="${n}" style="--c:${Chords.color(s.name)}" title="${E(s.name)}" data-raw>${E(p && /^O\d/.test(p.code) ? p.code : Chords.short(s.name))}</button>`; }).join('') + (off ? btn('plan', 'Back to the plan', ' class="lk2"') : '') + btn('edit', 'Change order', ' class="lk2"'));
  }
  bar.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'edit') return order(cur, true); if (b.dataset.a === 'plan') return go({ order: matches(svc[svcAt], cur) ? svc[svcAt].order || null : planOf(cur.id) });
    if (e.shiftKey) return then(+b.dataset.n); go({ slide: +b.dataset.i, step: 0, blank: false }); };
  const then = n => { if (!toks[n]) return; go({ insert: toks[n] }); toast(I18N.t('Next:') + ' ' + toks[n].replace(/~\d+$/, ''), 1); };
  bar.oncontextmenu = e => { const b = e.target.closest('.oc1'); if (!b) return; e.preventDefault(); const n = +b.dataset.n, cm = $('#cm'), ahead = +b.dataset.i > idx;
    cm.innerHTML = `${btn('g', 'Go there now')}${btn('t', 'Sing it next')}${ahead ? btn('x', 'Leave it out this time') : ''}`; cm.hidden = false; cm.style.left = Math.min(e.clientX, innerWidth - 230) + 'px'; cm.style.top = Math.min(e.clientY, innerHeight - 140) + 'px';
    cm.onclick = ev => { const a = ev.target.dataset.a; cm.hidden = true; if (a === 'g') go({ slide: +b.dataset.i, step: 0, blank: false }); else if (a === 't') then(n); else if (a === 'x') go({ order: toks.filter((x, i) => i !== n) }); }; };

  // ---- the speaker's timer, and a countdown that goes on to the next item by itself
  let talk = null, moved = '';
  const tkOn = q('#tk_on'), tkMin = q('#tk_min');
  tkOn.onclick = () => go({ talk: { on: !(talk && talk.end) } }); q('#tk_rs').onclick = () => go({ talk: { reset: true } });
  tkMin.onchange = () => { const n = parseFloat(tkMin.value.replace(',', '.')); if (n > 0) { localStorage.gtalk = n; go({ talk: { mins: n } }); } else tkMin.value = talk ? talk.secs / 60 : 30; }; tkMin.onkeydown = e => { if (e.key === 'Enter') tkMin.blur(); }; tkMin.onfocus = () => tkMin.select();
  // one minute more or less while it runs; behind ⋯: a time of day to finish at, and when it turns orange
  const go1 = n => () => go({ talk: { add: n * 60 } }); q('#tk_d').onclick = go1(-1); q('#tk_u').onclick = go1(1); const tkAt = q('#tk_at'), tkW = q('#tk_w');
  q('#tk_m').onclick = () => { const x = q('#tk_x'); x.hidden = !x.hidden; q('#tk_m').setAttribute('aria-expanded', !x.hidden); };
  const until = () => { const v = tkAt.value; if (!v) return; if (!Chords.soonAt(v)) return toast('That time has passed, or is more than five hours away.', true); go({ talk: { until: v } }); }; let atT = 0; tkAt.onchange = () => { clearTimeout(atT); atT = setTimeout(until, 800); }; tkAt.onkeydown = e => { if (e.key === 'Enter') tkAt.blur(); };
  tkW.onchange = () => { localStorage.gtalkw = tkW.value; go({ talk: { warn: tkW.value === '' ? null : +tkW.value } }); };
  function tick() {
    const now = Date.now() + Chords.off, l = q('#tk_left'), run = !!(talk && talk.end), ms = run ? talk.end - now : talk ? talk.left : 0, t = run || ms ? Chords.left(ms) : '';
    if (l.textContent !== t) l.textContent = t; l.className = !t ? '' : run || ms < 0 ? Chords.talkLook(talk, ms) : '';
    for (const b of document.querySelectorAll('#svc [data-tk]')) { const mine = !!t && talk.head === b.dataset.tk, x = mine ? t : '▶ ' + I18N.t('{} min').replace('{}', b.dataset.n); if (b.textContent !== x) b.textContent = x; b.className = 'htk' + (mine ? ' on ' + l.className : ''); }
    const c = cur && cur.timer; if (!c || !c.auto || now < c.end) return; const id = c.k + c.end; if (moved === id || !matches(svc[svcAt], cur)) return; moved = id; next();
  }
  (function run() { tick(); setTimeout(run, talk && talk.end || cur && cur.timer ? 200 : 1000); })();
  let first = true;
  function state(m) {
    talk = m.talk; if (first) { first = false; const n = +localStorage.gtalk; if (n > 0 && talk && !talk.end && !talk.left && talk.secs !== n * 60) go({ talk: { mins: n } }); const w = localStorage.gtalkw; if (w && talk && talk.warn === undefined) go({ talk: { warn: +w } }); }
    if (talk) { tkOn.textContent = talk.end ? 'Pause' : 'Start'; tkOn.classList.toggle('on', !!talk.end); q('#tk_go').hidden = !(talk.end || talk.left); const f = talk.end ? I18N.t('Finishes at {}').replace('{}', Chords.clockAt(talk.end - Chords.off, m.gen)) : ''; if (q('#tk_f').textContent !== f) q('#tk_f').textContent = f; if (document.activeElement !== tkW) tkW.value = talk.warn === undefined ? '' : String(talk.warn / 60); if (document.activeElement !== tkMin) tkMin.value = +(talk.secs / 60).toFixed(1); } tick();
  }

  // ---- Recently deleted
  const KIND = { song: 'Song', pres: 'Presentation', media: 'Media', service: 'Service' }; let bin = [];
  const ago = at => { const n = 30 - Math.floor((Date.now() - at) / 864e5); return n > 1 ? n + ' days left' : 'Last day'; };
  const drawBin = () => { q('#bin_x').disabled = !bin.length; q('#bin_l').innerHTML = bin.map(b => `<div class="lrow" data-id="${b.id}"><div><b data-raw>${E(b.title || '—')}</b><small><span>${KIND[b.kind] || 'Media'}</span> · <span>${ago(b.at)}</span></small></div>${btn('back', 'Restore', ' class="on"')}</div>`).join('') || '<p class="m">Nothing here.</p>'; };
  const openBin = async () => { bin = await api('/api/deleted'); drawBin(); q('#bind').showModal(); };
  q('#sv_bin').onclick = () => { openBin(); };
  q('#bin_l').onclick = once(async e => { if (e.target.dataset.a !== 'back') return; const r = await post('/api/deleted', { restore: +e.target.closest('.lrow').dataset.id }); toast(r.error || 'Restored “' + r.title + '”', !!r.error); bin = await api('/api/deleted'); drawBin(); });
  q('#bin_x').onclick = async () => { if (await askYesNo('Delete everything in Recently deleted for good? This cannot be undone.')) { bin = await post('/api/deleted', { forget: bin.map(b => b.id) }); drawBin(); } };
  // called before deleting: gives a function that offers Undo afterwards, which also puts the items back in the service
  const undo = () => { const was = JSON.parse(JSON.stringify(svc)), uid = open && open.uid; return n => toast(n > 1 ? n + ' items deleted' : 'Deleted', 1, async () => {
    const l = (await api('/api/deleted')).slice(0, n); for (const b of l) await post('/api/deleted', { restore: b.id });
    if ((open && open.uid) === uid) { const have = new Set(svc.map(s => s.k)); if (was.some(s => !have.has(s.k)) && svc.every(s => was.some(x => x.k === s.k))) { const at = svc[svcAt]; svc = was; svcAt = at ? svc.findIndex(s => s.k === at.k) : -1; renderLive(); } }
    toast('Restored'); }); };

  // ---- song history
  let his = [], openRow = 0; const since = () => { const n = +q('#his_p').value; if (!n) return ''; const d = new Date(); d.setMonth(d.getMonth() - n); return iso(d); };
  const drawHis = () => { q('#his_n').textContent = his.length + ' song' + (his.length === 1 ? '' : 's'); q('#his_x').disabled = !his.length;
    q('#his_l').innerHTML = his.map(s => `<div class="lrow" data-id="${s.id}" style="cursor:pointer"><div><b data-raw>${E(s.title)}</b><small data-raw>${E([s.author, s.ccli && 'CCLI ' + s.ccli].filter(Boolean).join(' · '))}</small></div><span class="n">${E(day(s.last))}</span><span class="n" style="min-width:58px;text-align:right">${s.n} time${s.n === 1 ? '' : 's'}</span></div>${openRow === s.id ? `<div class="dys" data-id="${s.id}">${s.days.map(d => `<span><i style="font-style:normal" data-raw>${E(day(d))}</i><button data-d="${d}" title="Take this day out, for example a rehearsal">×</button></span>`).join('')}</div>` : ''}`).join('') || '<p class="m">Nothing yet. Songs appear here once they have been used.</p>'; };
  const loadHis = async () => { his = await api('/api/history?since=' + since()); drawHis(); };
  const openHis = () => { q('#his_show').hidden = true; q('#his_m').textContent = 'A song counts once a day, when it has been live for a minute.'; loadHis(); q('#hisd').showModal(); };
  q('#his_p').onchange = loadHis;
  q('#his_l').onclick = async e => { const d = e.target.dataset.d; if (d) { await post('/api/history', { remove: +e.target.closest('.dys').dataset.id, day: d }); return loadHis(); } const r = e.target.closest('.lrow'); if (r) { openRow = openRow === +r.dataset.id ? 0 : +r.dataset.id; drawHis(); } };
  q('#his_x').onclick = once(async () => { const r = await post('/api/history', { export: true, since: since() }); q('#his_m').textContent = r.error ? 'Could not export: ' + r.error : '✓ Saved in Downloads: ' + r.path.split(/[\\/]/).pop(); q('#his_show').hidden = !!r.error; });
  q('#his_show').onclick = () => post('/api/songs/reveal', {});

  const card = document.createElement('div'); card.className = 'stc'; card.dataset.for = 'slides'; card.style.marginBottom = '10px';
  card.innerHTML = '<h4>Library</h4><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="lb_his">Song history…</button><button id="lb_bin">Recently deleted…</button></div>';
  const up = q('#up_ver'); (up ? up.closest('.stc') : q('#st_ge').lastElementChild).before(card); q('#lb_his').onclick = openHis; q('#lb_bin').onclick = openBin;

  start();
  return { flush: save, enter, fresh, unmake, read, relabel, freeSunday, day, get list() { return list; }, tab, dock, put: (uid, items) => { adding = items; return into(uid); }, setServiceBg, sheet: () => open ? sheet(open) : toast('Open a service first.', 1), pop, pick, label, told, add, order, changed, menu: itemMenu, timeHead, tick, state, library, kept, undo, live() { strip(); if (!q('#v_serv').hidden && !q('#sv_home').hidden) drawList(); q('#tmbar').hidden = !(cur && cur.timer); }, get open() { return open; } };
})();
