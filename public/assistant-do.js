// Carries out what commands.js has understood. Every part gives one line saying what really happened: it was done, there is a choice to make, or why it could not be done.
// run(commands) -> { lines: [{ ok, text, names, buttons: [{ t, do }] }], undo, left: [parts nobody understood] }
// text has {} where a name goes (names), so that lang/*.json can translate the sentence and leave the name alone.
// Uses the main window's globals: svc, svcAt, svcT, cur, idx, SL, go, goItem, near, next, prev, setMode, renderLive, load, loadPres, loadMedia, mById, bb, bStatus, bVer2, songItem, presItem, mediaItem.
window.Doer = (() => {
  const post = (u, b) => api(u, { method: 'POST', body: JSON.stringify(b) }), tool = (name, args) => post('/api/gemini/tool', { name, args });
  const yes = (text, ...names) => ({ ok: true, text, names }), no = (text, ...names) => ({ ok: false, text, names }), pick = (text, names, buttons) => ({ ok: null, text, names, buttons });
  let them = [], now = [], asked = null;   // them: the items the last step touched ("put them first"); asked: the item that waits for the name of another one
  let last = null, listed = [], webOk = false, wanted = null, undos = [], mem = null;   // last: what "it" means; listed: the songs shown by the last search; wanted: the song still to be pasted
  const say = l => { let i = 0; return I18N.t(l.text).replace(/\{\}/g, () => (l.names || [])[i++] ?? ''); };

  // ---- the library, read fresh for each request
  async function library() {
    const [songs, pres] = await Promise.all([api('/api/songs?all=1&q='), api('/api/pres')]);
    return { songs, pres, services: Services.list, media: media.map(m => ({ ...m, title: m.name })), svc: svc.map(s => ({ title: s.title || '', t: svcT(s), k: s.k })) };
  }
  let lib = null;
  const itemFor = (x, kind) => kind === 'song' ? songItem(x) : kind === 'pres' ? presItem(x) : mediaItem(x);
  // a name -> one thing in the library, or the possible ones
  function find(o) {
    if (o.id && o.kind) { const x = (o.kind === 'pres' ? lib.pres : o.kind === 'media' ? lib.media : lib.songs).find(x => x.id === o.id); if (x) return { hit: { x, kind: o.kind, title: x.title, author: x.author } }; }
    const all = [['song', lib.songs], ['pres', lib.pres], ['media', lib.media]].filter(([k]) => !o.kind || k === o.kind).flatMap(([kind, l]) => l.map(x => ({ x, kind, title: x.title, author: x.author }))), r = Commands.match(o.name, all, o.by);
    return r.hit ? { hit: r.hit } : r;
  }
  const called = c => c.title + (c.kind === 'song' ? c.author ? ' · ' + c.author.split(',')[0] : '' : ' · ' + I18N.t(c.kind === 'pres' ? 'Presentation' : 'Media'));
  // a Bible passage as an item for the service, made the way the Bible tab makes it
  async function passage(ref) {
    if (!bb.vers.length) await bStatus(); if (!bb.vers.length) return { bad: { ...no('There is no Bible in LAMP yet, so {} could not be added.', ref), buttons: [{ t: 'Open the Bible tab', do: () => $('#rail [data-v=bible]').click() }] } };
    const r = await api('/api/bible/search?ver=' + encodeURIComponent(bb.ver) + '&q=' + encodeURIComponent(ref)); if (r.kind !== 'passage') return { bad: r.msg ? no('{}: {}.', ref, r.msg) : no('{} was not found in the Bible.', ref) };
    const p = await post('/api/bible/passage', { ver: r.ver, ver2: bVer2(), bookId: r.bookId, verses: r.verses.map(v => [v.chapter, v.verse]), per: localStorage.gbper || 'auto', nums: localStorage.gbnum !== '0' });
    if (!p.id) return { bad: no('{}: {}.', ref, p.error || '') }; cache.delete('pres:' + p.id); return { item: { t: 'pres', id: p.id, title: p.title, sub: 'Bible' } };
  }

  // ---- places in the service
  const isKind = (s, k) => !k || (k === 'bible' ? svcT(s) === 'pres' && /^Bible/.test(s.sub || '') : svcT(s) === k);
  function places(o) {   // -> the numbers of the items it could mean
    if (o.k) { const i = svc.findIndex(s => s.k === o.k); return i < 0 ? [] : [i]; }
    if (o.all) {
      const not = (o.but || []).flatMap(places), all = svc.map((s, i) => i).filter(i => !not.includes(i)); if (o.it) return all.filter(i => them.includes(svc[i].k)); const by = o.before || o.after, p = by ? places(by)[0] : 0; if (p === undefined) return [];
      return all.filter(i => (!by || (o.before ? i < p : i > p)) && isKind(svc[i], o.kind) && !(o.kind === 'pres' && isKind(svc[i], 'bible')));
    }
    if (o.it) { const i = last ? svc.findLastIndex(s => svcT(s) === svcT(last) && s.id === last.id) : svcIdx(); return i >= 0 ? [i] : []; }
    if (o.nth) { const l = svc.map((s, i) => i).filter(i => !o.kind || svcT(svc[i]) === o.kind), i = o.nth < 0 ? l[l.length + o.nth] : l[o.nth - 1]; return i === undefined ? [] : [i]; }
    const l = svc.map((s, i) => ({ title: s.title || '', i })), q = o.ref || o.name, sc = l.map(x => ({ i: x.i, n: Commands.score(q, x.title) })).filter(x => x.n >= 80), top = Math.max(0, ...sc.map(x => x.n)); return sc.filter(x => x.n >= top - 3).map(x => x.i);
  }
  const nameOf = o => o.ref || o.name || (o.nth ? I18N.t(o.nth === -1 ? 'the last one' : 'number ' + (o.nth < 0 ? svc.length + o.nth + 1 : o.nth)) : I18N.t('that'));
  const spread = l => l.flatMap(o => o.all ? places(o).map(i => ({ k: svc[i].k })) : [o]);   // "all the songs" -> each of them
  const none = () => no('There is nothing like that in this service.');
  const where = i => i + 1 + '. ' + (svc[i].title || I18N.t('Countdown'));
  // do something to one item of the service; when several fit, let the person choose
  function onOne(o, act) {
    const l = places(o); if (!l.length) return no('{} is not in this service.', nameOf(o)); if (l.length === 1) return act(l[0]);
    return pick('Which {} do you mean?', [nameOf(o)], l.slice(0, 5).map(i => ({ t: where(i), raw: true, k: svc[i].k, do: b => { const n = svc.findIndex(s => s.k === b.k); return n < 0 ? no('{} is not in this service.', nameOf(o)) : act(n); } })));
  }
  const keep = fn => { const was = svc[svcAt]; const r = fn(); svcAt = was ? svc.indexOf(was) : -1; renderLive(); return r; };   // what is live stays the current item
  // the whole service as it was before this request
  function rememberService() {
    const was = JSON.stringify(svc), uid = Services.open && Services.open.uid; let now = null;
    return { done: () => { now = JSON.stringify(svc); return now !== was; }, undo: () => { if (JSON.stringify(svc) !== now || uid && (Services.open || {}).uid !== uid) return false; const k = (svc[svcAt] || {}).k; svc = JSON.parse(was); svcAt = svc.findIndex(s => s.k === k); renderLive(); return true; } };
  }
  function spot(c) {
    if (typeof c.at === 'number') return Math.min(c.at - 1, svc.length); if (c.at === 'start') return 0;
    const by = c.before || c.after; if (by) { const l = places(by); if (l.length) return l[0] + (c.after ? 1 : 0); } return svc.length;
  }
  const insert = (item, at) => { item.k = Math.random().toString(36).slice(2, 10); keep(() => svc.splice(at, 0, item)); last = item; now.push(item.k); };

  // ---- songs from the web
  async function web(o, add, at) {
    if (!webOk && !(webOk = await askYesNo('Add songs from the web?\n\nLyrics and chords are usually copyrighted. Use this for songs your church licence (for example CCLI) covers, and for public-domain hymns. You can check each song in the library afterwards.\n\nContinue?'))) return no('Nothing was added from the web.');
    const r = await tool('web_add_song', { title: o.name, ...(o.by ? { artist: o.by } : {}), ...(o.key ? { key: o.key } : {}) }), x = r.result; await load();
    if (r.error || !x || !x.id) { wanted = { ...o, add }; return { ...no('No page with “{}” could be read. Find a chord page in your browser, then copy the song and paste it here.', o.name), buttons: [{ t: 'Search in the browser', do: () => { post('/api/shell', { cmd: 'openUrl', arg: 'https://www.google.com/search?q=' + encodeURIComponent([o.name, o.by, 'chords'].filter(Boolean).join(' ')) }); } }] }; }
    return saved(x, add, at);
  }
  async function saved(x, add, at) {
    const s = await api('/api/songs/' + x.id), it = songItem(s); last = it; if (add) insert(it, at ?? svc.length); preview(s.id);
    if (x.added === false) return yes(add ? '“{}” was already in your songs. It is now in the service.' : '“{}” is already in your songs.', s.title);
    return yes(add ? 'Saved “{}” from {} to your songs and added it to the service. Please check the words.' : 'Saved “{}” from {} to your songs. Please check the words.', s.title, x.from || I18N.t('your text'));
  }
  // a chart or a link pasted into the chat
  async function pasted(text) {
    const url = (/https?:\/\/[^\s<>"]+/.exec(text) || [])[0], lines = text.split('\n').filter(l => l.trim()); if (!url && lines.length < 6) return null;
    const named = Commands.parse(url ? text.replace(url, '').replace(/\s+(?:from|at|on|using|with)\s*$/i, '') : lines[0], await library()).find(c => ['add', 'web'].includes(c.do)), o = named && (named.item || named.items.find(i => i.name)) || wanted; if (!o) return { lines: [no('Which song is it? Write its name first, for example: add Morning Light. Then paste the link or the words.')], left: [] };
    if (!webOk && url && !(webOk = await askYesNo('Add songs from the web?\n\nLyrics and chords are usually copyrighted. Use this for songs your church licence (for example CCLI) covers, and for public-domain hymns. You can check each song in the library afterwards.\n\nContinue?'))) return { lines: [no('Nothing was added from the web.')], left: [] };
    const body = named && !url ? lines.slice(1).join('\n') : text, r = await tool('web_import_song', { title: o.name, ...(o.key ? { key: o.key } : {}), ...(url ? { url } : { text: body }) }); await load();
    if (r.error) return { lines: [/\(403\)/.test(r.error) ? { ...no('That site does not let apps read its pages. Open it in your browser, copy the song and paste it here.'), buttons: [{ t: 'Open the page', do: () => { post('/api/shell', { cmd: 'openUrl', arg: url }); } }] } : no('The song was not added: {}', r.error)], left: [] };
    const add = o.add ?? (named && named.do === 'add' && /\b(service|set ?list)\b/i.test(text)); wanted = null; mem = rememberService(); const had = undos.length, l = await saved(r.result, add); return finish([l], [], had);
  }

  // ---- one command at a time
  const longDay = s => new Date(s + 'T12:00').toLocaleDateString(document.documentElement.lang || 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  // ---- another service, as the request names it: last week's, last Sunday's, the youth service, this one
  const dayName = s => s.day ? longDay(s.day) : I18N.t('no date'), goesBy = (s, n) => Math.max(Commands.score(n, s.name), Commands.score(n + ' service', s.name)) >= 80;
  // act(service, its items) -> lines. When it is not clear which one is meant, the answer is a question with buttons
  async function from(f, before, act) {
    const open = Services.open, today = new Date().toLocaleDateString('en-CA'), use = async s => { const r = open && s.uid === open.uid ? { ...open, items: svc } : await Services.read(s.uid); if (r.error) return [no('{}', r.error)]; return act(r, JSON.parse(JSON.stringify(r.items || [])).map(({ k, ...x }) => x)); };
    if (f.now) return open ? use(open) : [no('No service is open.')];
    let l = Services.list.filter(s => s.n > 0 && (!f.day || s.day === f.day) && (!f.name || goesBy(s, f.name)));
    if (f.week || f.last) l = l.filter(s => s.day && s.day < today && (!before || s.day < before)); if (!f.day) l.sort((a, b) => (a.day || '') < (b.day || '') ? 1 : -1);
    if (f.week || f.last) l = l.filter(s => s.day === l[0].day); if (!l.length) return [f.name && !f.week ? no('There is no service called “{}” with anything in it.', f.name) : f.day ? no('There is no service with anything in it on {}.', longDay(f.day)) : no('There is no earlier service with anything in it.')];
    if (f.week && (new Date(today) - new Date(l[0].day)) / 864e5 > 13) return { hold: pick('There was no service last week. The latest one is “{}”, {}.', [l[0].name, dayName(l[0])], [{ t: 'Use that one', s: l[0] }]), use };
    return l.length === 1 ? use(l[0]) : { hold: pick('Which service do you mean?', [], l.slice(0, 5).map(s => ({ t: s.name + ' · ' + dayName(s), raw: true, s }))), use };
  }
  const settle = (r, then = x => x) => { if (!r.hold) return r; if (r.use) r.hold.buttons = r.hold.buttons.map(({ s, ...b }) => ({ ...b, do: async () => { const x = await r.use(s); return x.hold ? x.hold : then(x); } })); return r; };
  const now12 = { false: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], true: ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'] };
  const keyBy = (key, n) => { const m = /^([A-G])([#b]?)(m?)/.exec(key || ''); if (!m) return ''; const i = 'C D EF G A B'.indexOf(m[1]) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return now12[!!m[3]][((i + n) % 12 + 12) % 12]; };
  const takeOut = l => l.map(o => ({ o, l: places(o).map(i => svc[i].k) })).map(({ o, l }) => {   // the places are all looked up before anything moves: "the first and the second song"
      const take = k => { const i = svc.findIndex(s => s.k === k); if (i < 0) return no('{} is not in this service.', nameOf(o)); const g = svc[i]; keep(() => svc.splice(i, 1)); last = g; return yes('Removed “{}”.', g.title || I18N.t('Countdown')); };
      if (l.length === 1) return take(l[0]); if (!l.length) return no('{} is not in this service.', nameOf(o));
      return pick('Which {} do you mean?', [nameOf(o)], l.slice(0, 5).map(k => ({ t: where(svc.findIndex(s => s.k === k)), raw: true, do: () => take(k) })));
    });
  const moveOne = c => onOne(c.a, i => {
      const it = svc[i], o = c.before || c.after, to = o && places(o).filter(j => j !== i); if (o && !to.length) return no('{} is not in this service.', nameOf(o));
      const goal = o && svc[to[0]]; keep(() => { svc.splice(i, 1); const at = goal ? svc.indexOf(goal) + (c.after ? 1 : 0) : c.by ? Math.max(0, i + c.by) : c.at === 'start' ? 0 : c.at === 'end' ? svc.length : c.at - 1; svc.splice(at, 0, it); });
      last = it; return yes('Moved “{}” to number {}.', it.title || I18N.t('Countdown'), svc.indexOf(it) + 1);
    });
  const swapTwo = c => onOne(c.a, i => onOne(c.b, j => { keep(() => { [svc[i], svc[j]] = [svc[j], svc[i]]; }); return yes('Swapped “{}” and “{}”.', svc[j].title, svc[i].title); }));
  const DO = {
    // the service the rest of the message is about. rest: the commands that come after it; they wait when there is a question first
    async service(c, rest) {
      const was = Services.open, l = Services.list, onDay = c.day ? l.filter(s => s.day === c.day) : l, fits = c.name ? onDay.filter(s => Math.max(Commands.score(c.name, s.name), Commands.score(c.name.replace(/ service$/i, ''), s.name)) >= 80) : onDay, named = s => s.day ? [s.name, longDay(s.day)] : [s.name, I18N.t('no date')];
      const leave = undo => { if (mem && mem.done()) undos.push(mem.undo); undos.push(undo); };
      const enter = async s => { if (was && s.uid === was.uid) return []; leave(async () => { if (was) await Services.enter(was.uid); }); await Services.enter(s.uid); mem = rememberService(); lib.svc = svcList(); return [yes('Opened “{}”, {}.', ...named(s))]; };
      const make = async () => {
        const d = c.day || (c.name ? '' : Services.freeSunday()), name = c.name || (d && new Date(d + 'T12:00').getDay() === 0 ? 'Sunday service' : 'Service'), twin = d && l.some(s => s.day === d); leave(() => 0); const at = undos.length - 1, s = await Services.fresh({ name, day: d, items: [], open: true }); undos[at] = () => Services.unmake(s.uid, was && was.uid);
        mem = rememberService(); lib.svc = svcList(); return [yes(twin ? 'Made “{}”, {}. There is another service on that day.' : 'Made “{}”, {}.', ...named(s))];
      };
      const then = async first => [...await first, ...await each(rest)];
      if (c.from) return settle(await from(c.from, c.day, async (s, items) => {   // "Sunday's service from last week's", or only opening an older one
        if (c.open) return enter(s); last = null; const of = [s.name, dayName(s)];
        const fill = async t => { const l = was && t.uid === was.uid ? [] : await enter(t); now = []; keep(() => svc.push(...items.map(x => ({ ...x, k: Math.random().toString(36).slice(2, 10) })))); lib.svc = svcList(); return [...l, yes('Put everything from “{}”, {}, into “{}”.', ...of, t.name)]; };
        const anew = async () => {
          const name = c.name || s.name, d = c.day || (c.name ? '' : Services.freeSunday()); leave(() => 0); const at = undos.length - 1, n = await Services.fresh({ name, day: d, bg: s.bg || null, items, open: true }); undos[at] = () => Services.unmake(n.uid, was && was.uid);
          mem = rememberService(); lib.svc = svcList(); return [yes('Made “{}”, {}, with everything from “{}”, {}.', ...named(n), ...of)];
        };
        if (!c.fresh && !c.day && !c.name && was && was.uid !== s.uid && !svc.length) return fill(was); const there = c.fresh || !c.day ? [] : l.filter(x => x.uid !== s.uid && x.day === c.day && (!c.name || goesBy(x, c.name)));
        if (there.length === 1 && !there[0].n) return fill(there[0]); if (!there.length) return anew();
        return { hold: pick('There is already a service on {}: “{}”.', [longDay(c.day), there[0].name], [{ t: 'Make another one', do: () => then(anew()) }, { t: 'Add to that one', do: () => then(fill(there[0])) }]) };
      }), then);
      if (c.fresh) return make(); if (c.soft && !fits.length) return [];
      if (fits.length === 1 || was && fits.some(s => s.uid === was.uid)) return enter(fits.find(s => was && s.uid === was.uid) || fits[0]);
      if (fits.length) return { hold: pick('Which service do you mean?', [], fits.slice(0, 5).map(s => ({ t: s.name + (s.day ? ' · ' + longDay(s.day) : ''), raw: true, do: () => then(enter(s)) }))) };
      if (c.make && c.day) return make();
      return { hold: { ...(c.name ? no('There is no service called “{}”.', c.name) : no('There is no service on {}.', longDay(c.day))), buttons: [{ t: 'Make it', do: () => then(make()) }] } };
    },
    // a request in loose words: what it may have meant, as buttons
    maybe: c => pick('Did you mean this? Press what you want.', [], c.options.map(o => ({ t: means(o), raw: true, stay: true, do: () => each([o]) }))),
    async add(c) {
      const out = []; let at = spot(c), n = 0; const by = c.before || c.after; if (by && !places(by).length) out.push({ ok: null, text: '{} is not in this service, so this goes at the end.', names: [nameOf(by)] });
      const put = it => { const twice = svcT(it) !== 'head' && svcT(it) !== 'timer' && svc.some(s => svcT(s) === svcT(it) && s.id === it.id), i = at + n++; insert(it, i); return yes(twice ? 'Added “{}” (it is now in the service twice).' : 'Added “{}”.', it.title || I18N.t('Countdown')); };
      for (const o of c.items) {
        if (o.head) { const hm = /^(.+?),? (?:(?:for|with|of) )?(?:a )?(\d+)[ -]min(?:ute)?s?(?: timer)?$/i.exec(o.head); out.push(put({ t: 'head', title: (hm ? hm[1] : o.head).slice(0, 80), ...(hm && +hm[2] ? { mins: Math.min(300, +hm[2]) } : {}) })); continue; }
        if (o.timer) { out.push(put({ t: 'timer', title: '', mins: Math.min(600, o.timer), until: o.until || '', bg: null })); continue; }
        if (o.ref) { const p = await passage(o.ref); out.push(p.bad || put(p.item)); continue; }
        if (o.about) { const l = (await byTheme(o.about)).filter(s => !svc.some(x => svcT(x) === 'song' && x.id === s.id)).slice(0, Math.min(o.n || 1, 12)); out.push(...l.map(s => put(songItem(s)))); if (l.length < (o.n || 1)) out.push(no(l.length ? 'Your library has no more songs about {}.' : 'No more songs about {} were found in your library.', o.about)); continue; }
        if (o.welcome) { const r = await welcome(); out.push(r.bad || put(r.item)); continue; }
        if (o.here || o.nth && !listed.length) { const i = places(o)[0]; out.push(i === undefined ? no('{} is not in this service.', nameOf(o)) : put({ ...svc[i] }), ...await tuned(o)); continue; }
        if (o.it) { const it = last || (cur && !cur.timer ? itemFor(kind(cur) === 'media' ? cur : cur, kind(cur)) : null); out.push(...it ? [put({ ...it }), ...await tuned(o)] : [no('I am not sure what you mean by that. Please give its name.')]); continue; }
        if (o.nth) { const s = listed[o.nth < 0 ? listed.length - 1 : o.nth - 1]; out.push(s ? put(songItem(s)) : no('I am not sure what you mean by that. Please give its name.')); continue; }
        const r = find(o), later = x => () => { insert(itemFor(x.x, x.kind), svc.length); return yes('Added “{}”.', x.title); };
        if (r.hit) { out.push(put(itemFor(r.hit.x, r.hit.kind)), ...await tuned(o)); }
        else if (r.some.length) out.push(pick(r.some.length === 1 ? 'Did you mean this by “{}”?' : 'Which “{}” do you mean?', [o.name], [...r.some.map(x => ({ t: called(x), raw: true, do: later(x) })), ...(o.kind && o.kind !== 'song' ? [] : [{ t: 'None of these: look on the web', do: () => web(o, true) }])]));
        else out.push(pick('“{}” is not in your library.', [o.name], o.kind && o.kind !== 'song' ? [] : [{ t: 'Find it on the web', do: () => web(o, true) }]));
      }
      return out;
    },
    async addTheme(c) {
      const l = (await byTheme(c.about)).filter(s => !svc.some(x => svcT(x) === 'song' && x.id === s.id)), at = spot(c), out = l.slice(0, Math.min(c.n, 12));
      if (!out.length) return pick('No more songs about {} were found in your library.', [c.about], [{ t: 'Suggest themes for my songs', do: () => { Themes.open(); } }]);
      out.forEach((s, i) => insert(songItem(s), at + i)); return out.map(s => yes('Added “{}”.', s.title)).concat(out.length < c.n ? [no('Your library has no more songs about {}.', c.about)] : []);
    },
    remove: c => { const all = spread(c.items); return all.length ? takeOut(all) : none(); },
    move(c) {
      if (!c.items) { if (c.orAdd && !places(c.a).length) return DO.add({ items: [c.a], at: c.at, before: c.before, after: c.after }); return moveOne(c); }
      const out = [], ks = [...new Set(spread(c.items).flatMap(o => { const l = places(o); if (!l.length) out.push(no('{} is not in this service.', nameOf(o))); return l.map(i => svc[i].k); }))], by = c.before || c.after, goal = by && places(by).map(i => svc[i]).find(s => !ks.includes(s.k)); if (!ks.length) return out.length ? out : none(); if (by && !goal) return no('{} is not in this service.', nameOf(by));
      const its = ks.map(k => svc.find(s => s.k === k)); keep(() => { svc = svc.filter(s => !ks.includes(s.k)); svc.splice(goal ? svc.indexOf(goal) + (c.after ? 1 : 0) : c.at === 'start' ? 0 : c.at === 'end' ? svc.length : c.at - 1, 0, ...its); }); last = its[its.length - 1]; now = ks;
      return [...out, yes('Moved: {}.', its.map(s => '“' + (s.title || I18N.t('Countdown')) + '”').join(', '))];
    },
    reverse() { if (svc.length < 2) return no('There is nothing to turn round.'); keep(() => svc.reverse()); return yes('The order of the service is reversed.'); },
    swap: c => { if (!c.b) { const l = places(c.a); return l.length === 2 ? DO.swap({ a: { k: svc[l[0]].k }, b: { k: svc[l[1]].k } }) : no('I am not sure what you mean by that. Please give its name.'); } if (c.either && !places(c.b).length) return DO.replace({ a: c.a, items: [c.b] }); return swapTwo(c); },
    replace: c => onOne(c.a, async i => {
      const me = svc[i], instead = x => ({ t: called(x), raw: true, do: () => DO.replace({ a: { k: me.k }, items: [{ id: x.x.id, kind: x.kind, name: x.title }] }) });
      if (!c.items.length) {   // "swap the second song": for what? Songs that fit, or a name typed next
        asked = me.k; const l = svcT(me) === 'song' ? await alike(me.id) : []; return pick(l.length ? 'What should take the place of “{}”? Press one, or type a name.' : 'What should take the place of “{}”? Type a name.', [me.title || I18N.t('Countdown')], l.map(s => instead({ x: s, kind: 'song', title: s.title, author: s.author })));
      }
      if (c.items.length === 1 && c.items[0].name && !c.items[0].id) { const r = find(c.items[0]); if (!r.hit && r.some.length) return pick(r.some.length === 1 ? 'Did you mean this by “{}”?' : 'Which “{}” do you mean?', [c.items[0].name], r.some.map(instead)); }
      const old = svc[i], n = svc.length, out = await DO.add({ items: c.items, at: i + 1 }); if (svc.length === n) return out;   // nothing takes its place yet, so it stays
      keep(() => svc.splice(svc.indexOf(old), 1)); return [yes('Removed “{}”.', old.title), ...out];
    }),
    clear() { const n = svc.length; if (!n) return yes('The service is already empty.'); svc = []; svcAt = -1; renderLive(); return yes('Emptied the service: {} items taken out.', n); },
    listen: async c => { if (!Listen.can) return no(window.Extras && Extras.can ? 'Listening is not added yet. Open Settings, AI, and press Add under Listening.' : 'This computer cannot listen yet.'); if (c.subs) { const s = await Listen.subs(c.on); return !c.on ? yes('Subtitles are off.') : s === 'none' ? no('No screen shows subtitles yet. Under Screens, add a Lower third, or tick Live subtitles in a screen’s Edit.') : s ? yes('Subtitles are on. They show what is said, except over songs.') : no('Listening did not start, so there are no subtitles.'); } await Listen.turn(c.on); return yes(c.on ? 'AI control is on. It shows what it hears over Live.' : 'AI control is off.'); },
    refuse: c => c.why === 'service' ? no('I never delete a whole service. Open Service, press ⋯ beside it and choose Delete.') : no('I can take things out of a service, but I never delete them from your library. Right-click a song to delete it.'),
    leave: () => yes('All right, nothing was changed.'),
    note: c => onOne(c.item, i => { svc[i].note = c.text.slice(0, 500); last = svc[i]; renderLive(); return yes('Note beside “{}”: {}', svc[i].title || I18N.t('Countdown'), svc[i].note); }),
    async rename(c) { const was = Services.open && Services.open.name; if (!await Services.relabel({ name: c.name.slice(0, 120) })) return no('No service is open.'); const uid = Services.open.uid; undos.push(() => (Services.open || {}).uid === uid ? Services.relabel({ name: was }) : false); return yes('This service is now called “{}”.', Services.open.name); },
    async redate(c) { const was = Services.open && Services.open.day; if (!await Services.relabel({ day: c.day })) return no('No service is open.'); const uid = Services.open.uid; undos.push(() => (Services.open || {}).uid === uid ? Services.relabel({ day: was }) : false); return yes('“{}” is now on {}.', Services.open.name, longDay(c.day)); },
    async addFrom(c) {
      const uid = Services.open && Services.open.uid; return asList(settle(await from(c.from, '', async (s, items) => {
        if (s.uid === uid) return [no('That is the service that is open.')]; const l = items.filter(x => isKind(x, c.kind) && !(['song', 'pres'].includes(svcT(x)) && svc.some(y => svcT(y) === svcT(x) && y.id === x.id))); if (!l.length) return [no('“{}”, {}, has nothing that is not here already.', s.name, dayName(s))];
        l.forEach(x => insert(x, svc.length)); return [yes('From “{}”, {}:', s.name, dayName(s)), ...l.map(x => yes('Added “{}”.', x.title || I18N.t('Countdown')))];
      })));
    },
    async undo(c = {}) { if (c.n > 1) { let k = 0; for (; k < c.n && undos.length; k++) if (await undos.pop()() === false) return no('The service has been changed since, so nothing was undone.'); return k ? yes('Undone: the last {} changes.', k) : no('There is nothing to undo.'); } const f = undos.pop(); if (!f) return no('There is nothing to undo.'); return await f() === false ? no('The service has been changed since, so nothing was undone.') : yes('Undone.'); },
    nothing: () => yes('You are welcome.'),

    // ---- the screens
    async live(c) {
      const o = c.item; if (o.ref) { const p = await passage(o.ref); if (p.bad) return p.bad; go({ presId: p.item.id }); last = p.item; return yes('“{}” is live.', p.item.title); }
      const l = o.it && !last ? [] : places(o); if (l.length === 1) { goItem(l[0], 0); last = svc[l[0]]; return yes('“{}” is live.', svc[l[0]].title || I18N.t('Countdown')); }
      if (o.it || o.nth) return no('{} is not in this service.', nameOf(o)); const r = find(o), send = x => { go({ [x.kind === 'song' ? 'songId' : x.kind === 'pres' ? 'presId' : 'mediaId']: x.x.id }); last = itemFor(x.x, x.kind); return yes('“{}” is live.', x.title); };
      if (r.hit) return send(r.hit); return r.some.length ? pick('Which “{}” do you mean?', [o.name], r.some.map(x => ({ t: called(x), raw: true, do: () => send(x) }))) : no('“{}” is not in your library.', o.name);
    },
    section(c) {
      const s = cur ? SL(cur) : [], w = Commands.norm(c.name), names = s.map(x => Commands.norm(x.name)), fits = i => names[i] === w || names[i].startsWith(w + ' ') && !/\d/.test(w) || !/\d/.test(w) && secKinds(s[i].name).includes(c.name), first = i => fits(i) && (!i || names[i - 1] !== names[i]);
      if (!cur || kind(cur) !== 'song') return no('No song is live, so there is no {} to go to.', c.name); const l = s.map((_, i) => i).filter(first), i = l.find(i => i > idx) ?? l[0];
      if (i === undefined) return no('The live song has no {}.', c.name); go({ slide: i, blank: false }); return yes('Now at {}.', s[i].name);
    },
    slide(c) {
      if (!cur) return no('Nothing is live yet.'); const n = kind(cur) === 'media' ? 1 : SL(cur).length; if (c.by) { c.by > 0 ? next() : prev(); return yes(c.by > 0 ? 'Next.' : 'Back.'); }
      if (c.to > n) return no('There are only {} slides.', n); go({ slide: c.to - 1, blank: false }); return yes('Now at slide {}.', c.to);
    },
    item(c) { const n = near((svcAt < 0 ? c.by > 0 ? -1 : svc.length : svcAt) + c.by, c.by); if (!svc[n]) return no(c.by > 0 ? 'That was the last item in the service.' : 'That was the first item in the service.'); goItem(n, 0); return yes('“{}” is live.', svc[n].title || I18N.t('Countdown')); },
    async screen(c) { if (c.to === 'desktop' && !window.lamp) return no('Desktop works only in the LAMP app.'); await setMode(c.to); return yes({ black: 'The screens are black.', clear: 'The words are hidden. The background carries on.', show: 'The words are showing again.', desktop: 'Your desktop is showing.' }[c.to]); },
    projector(c) { if (!window.lamp) return no('The projector window opens only in the LAMP app.'); if ($('#out').classList.contains('on') !== c.on) $('#out').click(); return yes(c.on ? 'The main screen is open.' : 'The main screen is closed.'); },
    lines(c) { const e = $('#lps'); if (c.n > 4) return no('A slide can have up to {} lines.', 4); const was = e.value; const set = v => { e.value = String(v); e.onchange({ target: e }); }; set(c.n); undos.push(() => set(was)); return yes(c.n ? 'Songs now show {} lines on each slide.' : 'Songs now follow the slides as they were written.', c.n); },
    fade(c) { const was = $('#fade').value, set = v => { $('#fade').value = v; $('#fade').onchange({ target: $('#fade') }); }; set(Math.min(10, c.secs)); undos.push(() => set(was)); return yes('Slides now fade for {} seconds.', Math.min(10, c.secs)); },
    countdown(c) { go({ timer: { mins: Math.min(600, c.mins), until: c.until, title: '' } }); return c.until ? yes('The countdown to {} is on the main screen.', c.until) : yes('A countdown of {} minutes is on the main screen.', c.mins); },
    talk(c) { if (c.add) { go({ talk: { add: c.add * 60 } }); return yes(c.add > 0 ? 'The speaker has {} more minutes.' : 'The speaker has {} minutes less.', Math.abs(c.add)); } if (c.until) { if (!Chords.soonAt(c.until)) return say({ text: 'That time has passed, or is more than five hours away.' }); go({ talk: { until: c.until } }); return yes('The speaker’s timer finishes at {}.', c.until); }
      go({ talk: { ...(c.mins ? { mins: c.mins } : {}), ...(c.on !== undefined ? { on: c.on } : {}), ...(c.reset ? { reset: true } : {}) } }); if (c.mins) localStorage.gtalk = c.mins; return c.reset ? yes('The speaker’s timer is back at the start.') : c.on === false ? yes('The speaker’s timer is paused.') : c.mins ? yes(c.on ? 'The speaker’s timer is running: {} minutes.' : 'The speaker’s timer is set to {} minutes.', c.mins) : yes('The speaker’s timer is running.'); },

    // ---- the band
    async metro(c) {
      const { metro: m } = await api('/api/live');
      if (!m.bpm) {
        if (!cur || kind(cur) !== 'song') return no('The metronome follows the live song. Send a song live first.'); const s = await api('/api/songs/' + cur.id); if (!c.bpm) return no('“{}” has no tempo yet. Say, for example: set the metronome to 72.', cur.title);
        return pick('“{}” has no tempo yet.', [cur.title], [{ t: I18N.t('Give it {} BPM').replace('{}', c.bpm), do: async () => { await post('/api/songs/bulk', { ids: [s.id], set: { tempo: String(c.bpm), ...(s.timesig ? {} : { timesig: '4/4' }) } }); undos.push(() => restore(s)); load(); go({ metro: { on: true } }); return yes('“{}” is now at {} BPM.', s.title, c.bpm); } }]);
      }
      const o = {}; if (c.bpm) o.bpm = c.bpm; if (c.by) o.bpm = m.bpm + c.by; if (o.bpm && (o.bpm < 30 || o.bpm > 240)) return no('The metronome goes from {} to {} BPM.', 30, 240); if (c.sig) o.sig = c.sig; if (c.on !== undefined) o.on = c.on;
      go({ metro: o }); undos.push(() => go({ metro: { bpm: m.bpm, sig: m.sig, on: m.on } })); return c.on !== undefined ? yes(c.on ? 'The metronome is on.' : 'The metronome is off.') : c.sig ? yes('The metronome counts {}.', c.sig) : yes(m.on ? 'The metronome is at {} BPM.' : 'The metronome is set to {} BPM. It is off.', o.bpm);
    },
    loop(c) { if (!cur || kind(cur) !== 'song') return no('No song is live.'); if (c.on && !idx && (SL(cur)[0] || {}).empty) return no('The song has not begun yet.'); go({ loop: c.on }); undos.push(() => go({ loop: !c.on })); return yes(c.on ? 'This part repeats until you say “stop looping”, or go to another part.' : 'The song carries on after this part.'); },
    async countin() { if (!cur || kind(cur) !== 'song') return no('No song is live.'); const { metro: m } = await api('/api/live'); if (!m.bpm) return no('“{}” has no tempo yet. Say, for example: set the metronome to 72.', cur.title); go({ countin: true }); return yes('Counting in on the phones.'); },
    async bandkey(c) { if (Sunday.practising) return no('The band’s key is left alone while you practise.'); const r = await post('/api/md', c.home ? { home: true } : { by: c.by }); if (r.error) return no(r.error); undos.push(() => { post('/api/md', { chart: true }); }); return yes('The whole band changes key with the next part. Their phones show it now.'); },
    async message(c) {
      if (!c.text) return no('What should the message say?'); if (Sunday.practising) return no('Messages are not sent while you practise.'); const { screens } = await api('/api/msg'); let to = ['phones', ...screens.filter(s => s.type === 'stage').map(s => s.id)];
      if (c.all) to = ['main', 'phones', ...screens.map(s => s.id)]; else { let p = {}; try { p = JSON.parse(localStorage.gmsgto || '{}'); } catch {} const own = Object.keys(p).filter(k => p[k] && k !== 'main' && (k === 'phones' || screens.some(s => s.id === k))); if (own.length) to = own; }
      await post('/api/msg', { text: c.text, to, secs: +(localStorage.gmsgs || 10), color: localStorage.gmsgc || 'yellow' }); undos.push(() => { post('/api/msg', { text: '' }); });
      return !c.all && !phones && to.length === 1 ? yes('Sent: “{}”. No phones are connected, so nobody may see it.', c.text) : yes(c.all ? 'On every screen: “{}”' : 'Sent to the band: “{}”', c.text);
    },
    async unmessage() { await post('/api/msg', { text: '' }); return yes('The message is gone.'); },

    // ---- songs
    async key(c) {
      if (c.items) { const out = [], seen = new Set(); for (const o of spread(c.items.map(o => o.all && !o.it ? { ...o, kind: 'song' } : o))) { const s = o.k && svc[places(o)[0]]; if (s && (svcT(s) !== 'song' || seen.has(s.id))) continue; if (s) seen.add(s.id); out.push(await DO.key({ item: o, key: o.key || c.key, by: c.by })); } return out.length ? out : none(); }
      return onSong(c.item, async s => { if (c.by) { const to = keyBy(s.key, c.by); if (!to) return no('“{}” has no key yet, so it cannot go up or down by steps.', s.title); c = { ...c, key: to }; } const r = await tool('lamp_transpose_song', { id: s.id, to_key: c.key }); if (r.error) return no('“{}”: {}', s.title, r.error); undos.push(() => restore(s)); load(); return r.result.note && !r.result.semitones ? yes('“{}” is already in {}.', s.title, c.key) : yes('“{}” is now in {}.', s.title, c.key); });
    },
    async tempo(c) { return onSong(c.item, async s => { if (c.bpm < 30 || c.bpm > 240) return no('The metronome goes from {} to {} BPM.', 30, 240); await post('/api/songs/bulk', { ids: [s.id], set: { tempo: String(c.bpm) } }); undos.push(() => restore(s)); load(); return yes('“{}” is now at {} BPM.', s.title, c.bpm); }); },
    async tag(c) { return onSong(c.item, async s => { const add = c.tags.map(t => t[0].toUpperCase() + t.slice(1)); await post('/api/songs/bulk', { ids: [s.id], add: add.join(',') }); undos.push(() => restore(s)); load(); return yes('“{}” now has the themes {}.', s.title, add.join(', ')); }); },
    themes() { Themes.open(); return yes('I have suggested themes for your songs. Check them, then press Save.'); },
    async background(c) {
      const l = [...bgs, ...media.filter(m => m.type === 'image' || m.type === 'video')], r = Commands.match(c.name.replace(/\.\w{3,4}$/, ''), l.map(x => ({ x, title: x.name.replace(/\.\w{3,4}$/, '') }))), was = gset.bg, set = async x => { await setBg(x.id); undos.push(() => { setBg(was); }); return yes('“{}” is now the background for songs.', x.name); };
      return r.hit ? set(r.hit.x) : r.some.length ? pick('Which “{}” do you mean?', [c.name], r.some.map(x => ({ t: x.title, raw: true, do: () => set(x.x) }))) : { ...no('There is no background called “{}”.', c.name), buttons: [{ t: 'Show my backgrounds', do: () => { const b = $('#rail [data-v=bg]'); if (b) b.click(); } }] };
    },
    async welcome(c) { const r = await welcome(); if (r.bad) return r.bad; const it = r.item; last = it; if (c.add) insert(it, svc.length); return yes(c.add ? 'Made “{}” with three slides and added it to the service.' : 'Made “{}” with three slides. It is in Presentations.', 'Welcome'); },
    async web(c) { return web(c.item, false); },
    async find(c) {
      if (c.item) {
        if (c.item.ref) return pick('{} is a Bible passage.', [c.item.ref], [{ t: 'Add it to the service', do: () => DO.add({ items: [c.item] }).then(l => l[0]) }, { t: 'Show it now', do: () => DO.live(c) }]);
        const r = c.item.name ? find(c.item) : {}, l = r.hit ? [r.hit] : r.some || []; if (l.length) { last = itemFor(l[0].x, l[0].kind); listed = l.filter(x => x.kind === 'song').map(x => x.x); return offer(l.length === 1 ? 'Yes, “{}” is in your library.' : 'These are in your library. Press one to add it to the service.', l, l.length === 1 ? [l[0].title] : []); }
        return pick('“{}” is not in your library.', [c.item.name || ''], [{ t: 'Find it on the web', do: () => web(c.item, false) }]);
      }
      const l = c.key ? await api('/api/songs?key=' + encodeURIComponent(c.key)) : await byTheme(c.about); listed = l; if (!l.length) return no(c.key ? 'You have no songs in {}.' : 'You have no songs about {}.', c.key || c.about);
      return offer(l.length > 8 ? 'You have {} songs that fit. These are the first eight. Press one to add it to the service.' : 'You have {} songs that fit. Press one to add it to the service.', l.map(x => ({ x, kind: 'song', title: x.title, author: x.author })), [l.length]);
    },
    async history(c) {
      const h = await api('/api/history'), date = d => new Date(d + 'T12:00').toLocaleDateString(document.documentElement.lang || 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (c.item) return onSong(c.item, s => { const r = h.find(x => x.id === s.id); return r ? yes(r.n > 1 ? 'You last used “{}” on {}. That makes {} times.' : 'You used “{}” once, on {}.', s.title, date(r.last), r.n) : yes('“{}” has not been used yet since LAMP began keeping a history.', s.title); });
      if (c.unused) { const d = new Date(); d.setDate(d.getDate() - 56); const since = d.toLocaleDateString('en-CA'), used = new Set(h.filter(x => x.last >= since).map(x => x.id)), l = lib.songs.filter(s => !used.has(s.id)); listed = l; return l.length ? offer('{} songs have not been used in the last eight weeks. Press one to add it to the service.', l.map(x => ({ x, kind: 'song', title: x.title, author: x.author })), [l.length]) : yes('Every song has been used in the last eight weeks.'); }
      return h.length ? h.slice(0, 8).map(r => yes('“{}”, {}', r.title, date(r.last))) : yes('No songs have been used yet. A song counts after a minute on the screens.');
    },
    tell(c) {
      if (c.about === 'then') return from(c.from, '', async (s, items) => { const l = items.filter(x => svcT(x) !== 'head' && svcT(x) !== 'timer'); return [yes('“{}”, {}:', s.name, dayName(s)), ...l.map(x => yes('{}', x.title))]; }).then(r => asList(settle(r)));
      if (c.about === 'live') return cur ? yes(blank ? '“{}” is live, but the screens are black.' : clr ? '“{}” is live, but the words are hidden.' : '“{}” is live, at slide {}.', cur.title || cur.name || I18N.t('Countdown'), idx + 1) : yes('Nothing is live yet.');
      if (c.about === 'next') { const n = near((svcAt < 0 ? -1 : svcAt) + 1, 1); return svc[n] ? yes('Next in the service: “{}”.', svc[n].title || I18N.t('Countdown')) : yes('Nothing comes after this in the service.'); }
      return svc.length ? svc.map((s, i) => yes('{}. {}', i + 1, s.title || I18N.t('Countdown'))) : yes('The service is empty.');
    },
    check: c => HelpDesk.check(c.about),
  };
  // "add it in G at 72": the song that was just added gets that key and tempo
  async function tuned(o) { if (!last || svcT(last) !== 'song' || !o.key && !o.bpm) return []; const item = { id: last.id }, s = lib.songs.find(x => x.id === last.id) || {}, out = []; if (o.key && s.key !== o.key) out.push(await DO.key({ item, key: o.key })); if (o.bpm && +s.tempo !== o.bpm) out.push(await DO.tempo({ item, bpm: o.bpm })); return out; }
  const asList = r => r.hold ? [r.hold] : r;
  async function welcome() { const r = await tool('lamp_create_presentation', { title: 'Welcome', slides: ['Welcome', 'We are so glad you are here', 'Please find a seat. We will begin shortly.'] }); if (r.error) return { bad: no('That did not work: {}', r.error) }; await loadPres(); return { item: presItem({ id: r.result.id, title: 'Welcome' }) }; }
  // songs that could stand in for this one: the same theme first, then the ones not used for longest. Never one that is in the service already
  async function alike(id) {
    const me = lib.songs.find(s => s.id === id) || {}, tag = String(me.tags || '').split(',')[0].trim(), h = new Map((await api('/api/history')).map(x => [x.id, x.last])), rest = lib.songs.filter(s => !svc.some(x => svcT(x) === 'song' && x.id === s.id)).sort((a, b) => (h.get(a.id) || '') < (h.get(b.id) || '') ? -1 : 1), same = tag ? await api('/api/songs?theme=' + encodeURIComponent(tag)) : [];
    return [...rest.filter(s => same.some(x => x.id === s.id)), ...rest.filter(s => !same.some(x => x.id === s.id))].slice(0, 4);
  }
  // a list whose names can be pressed to add them
  const offer = (text, l, names) => ({ ok: null, text, names, buttons: l.slice(0, 8).map(x => ({ t: '+ ' + called(x), raw: true, stay: true, do: () => { insert(itemFor(x.x, x.kind), svc.length); return yes('Added “{}”.', x.title); } })) });
  const restore = async s => { await post('/api/songs', s); load(); };
  async function onSong(o, act) {
    if (o && o.k) { const s = svc[places(o)[0]]; return s && svcT(s) === 'song' ? act(await api('/api/songs/' + s.id)) : no('{} is not a song.', s ? s.title || I18N.t('Countdown') : ''); } if (o && o.id && !o.name) return act(await api('/api/songs/' + o.id));
    if (o && o.it) { const id = last && svcT(last) === 'song' ? last.id : cur && kind(cur) === 'song' ? cur.id : 0; return id ? act(await api('/api/songs/' + id)) : no('I am not sure what you mean by that. Please give its name.'); }
    if (o && o.nth) return onOne(o, async i => svcT(svc[i]) === 'song' ? act(await api('/api/songs/' + svc[i].id)) : no('{} is not a song.', svc[i].title)); if (!o || !o.name) return no('I am not sure what you mean by that. Please give its name.');
    const r = find({ ...o, kind: 'song' }), on = async x => { last = songItem(x.x); return act(await api('/api/songs/' + x.x.id)); }; return r.hit ? on(r.hit) : r.some.length ? pick('Which “{}” do you mean?', [o.name], r.some.map(x => ({ t: called(x), raw: true, do: () => on(x) }))) : no('“{}” is not in your songs.', o.name);
  }
  // songs with that theme first, then those whose words are about it, then those that contain it; not used lately comes first in each
  async function byTheme(about) {
    const q = about.replace(/^(?:the|a|an|our|my) /i, '').trim(), fast = /^(fast|upbeat|lively|joyful fast)$/i.test(q), slow = /^(slow|quiet|gentle)$/i.test(q); if (fast || slow) return api('/api/songs?' + (fast ? 'min=105' : 'max=80'));
    const [h, body, tagged, words] = await Promise.all([api('/api/history'), api('/api/songs/words'), api('/api/songs?theme=' + encodeURIComponent(q)), api('/api/songs?q=' + encodeURIComponent(q))]), used = new Map(h.map(x => [x.id, x.last])), by = l => [...l].sort((a, b) => (used.get(a.id) || '') < (used.get(b.id) || '') ? -1 : (used.get(a.id) || '') > (used.get(b.id) || '') ? 1 : 0);
    const t = Themes.named(q), about2 = t ? body.filter(s => Themes.suggest(s).includes(t)).map(s => lib.songs.find(x => x.id === s.id)).filter(Boolean) : []; return [...new Map([...by(tagged), ...by(about2), ...by(words)].map(s => [s.id, s])).values()];
  }

  // what a button of maybe() says
  const means = o => { const n = o.items ? o.items.map(nameOf).join(', ') : o.item ? nameOf(o.item) : '', [t, ...x] = { add: ['Add “{}” to the service', n], remove: ['Take “{}” out of the service', n], live: ['Show “{}” now', n], message: ['Send the band: “{}”', o.text], metro: o.bpm ? ['Set the metronome to {}', o.bpm] : [o.by > 0 ? 'Make the metronome faster' : 'Make the metronome slower'],
    talk: ['Start the speaker’s timer: {} minutes', o.mins], screen: [o.to === 'black' ? 'Make the screens black' : 'Show the words again'], find: ['Find songs about {}', o.about], addTheme: ['Add songs about {} to the service', o.about], check: ['Check for problems'] }[o.do]; return say({ text: t, names: x }); };
  const svcList = () => svc.map(s => ({ title: s.title || '' }));
  // one after the other. left: collects what nobody understood
  async function each(cmds, left = []) {
    const lines = [];
    for (let i = 0; i < cmds.length; i++) {
      const c = cmds[i]; if (!c.do || !DO[c.do]) { left.push(c); continue; }
      now = []; try { const r = await DO[c.do](c, cmds.slice(i + 1).filter(x => x.do)); if (r && r.hold) { lines.push(r.hold); left.push(...cmds.slice(i + 1).filter(x => !x.do)); break; } lines.push(...[].concat(r).filter(Boolean)); lib.svc = svcList(); } catch (e) { lines.push(no('That did not work: {}', String(e.message || e))); } if (now.length) them = now;
    }
    return lines;
  }
  // ---- everything in one message, with one Undo
  async function run(cmds) {
    lib = await library(); const left = [], had = undos.length, wait = asked; asked = null; mem = rememberService();
    if (wait && cmds.length === 1 && svc.some(s => s.k === wait)) {   // the answer to "what should take its place?"
      const c = cmds[0], name = String(c.said || '').replace(/^(?:with|use|for|to|by|maybe|how about|let'?s (?:do|use))\s+/i, '').replace(/[.!?\s]+$/, ''), o = c.do === 'find' && c.item && (c.item.name || c.item.ref) ? c.item : c.do === 'add' && c.items.length === 1 && !c.at && !c.before && !c.after && !/\badd\b/i.test(c.said) ? c.items[0] : !c.do && name.split(/\s+/).length < 9 ? { name } : null, r = o && o.name ? find(o) : {};
      if (o && (o.ref || r.hit || (r.some || []).length)) cmds = [{ do: 'replace', a: { k: wait }, items: [o], said: c.said }];
    }
    const lines = await each(cmds, left);
    return finish(lines, left, had, cmds.some(c => c.do === 'undo'));
  }
  function finish(lines, left, had, undid) {
    if (undid) return { lines, left }; const mine = undos.splice(had); if (mem.done()) mine.push(mem.undo); if (!mine.length) return { lines, left };
    const all = async () => { let ok = true; for (const f of [...mine].reverse()) if (await f() === false) ok = false; return ok; }; undos.push(all); if (undos.length > 20) undos.shift();
    return { lines, left, undo: async () => { const i = undos.indexOf(all); if (i < 0) return no('That has already been undone.'); undos.splice(i, 1); return await all() ? yes('Undone.') : no('The service has been changed since, so nothing was undone.'); } };
  }
  // one of the buttons under an answer
  async function press(b) {
    lib = await library(); mem = rememberService(); const had = undos.length; let l; try { l = [].concat(await b.do(b)).filter(Boolean); } catch (e) { l = [no('That did not work: {}', String(e.message || e))]; }
    return finish(l, [], had);
  }
  const LIVE = new Set(['live', 'section', 'slide', 'item', 'screen', 'projector', 'countdown']), seen = c => LIVE.has(c.do) || c.do === 'message' && !!c.all;   // what the congregation sees
  return { passage, run, press, library, pasted, say, seen, no, forget: () => { last = wanted = asked = null; listed = []; them = []; } };
})();
