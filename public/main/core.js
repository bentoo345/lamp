// Helpers, what is live and what is loaded, the cards that songs, slides and media are drawn on, and the left rail.
// These files are plain scripts that share one set of names. Order (operator.html): core, songs, live, settings, song-editor, library, slides, bible, start.
const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)],
  // this window is on another computer, which has joined the one LAMP runs on (server/desks.js): it may show, plan and add, and the rest is hidden (views.css) or refused
  AWAY = !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname),
  api = (u, o) => fetch(u, o).then(async r => { const j = await r.json(); if (AWAY && r.status === 403 && o && o.method && o.method !== 'GET') toast('That can only be done on the main computer.', 1); return j; }).then(j => {
    if (o && o.method && /^\/api\/(songs|pres)/.test(u)) { cache.clear(); setTimeout(redraw); if (window.Folders && o.method === 'POST' && j && j.id && /^\/api\/(songs|pres)$/.test(u) && !JSON.parse(o.body).id) Folders.born(u.slice(5), j.id) }
    return j
  }),
  E = Chords.esc;
// buttons in the page that close a window or open a file picker, by its id (no code in the page's attributes: server/guard.js)
addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-shut],[data-press]'); if (!b) return; const x = document.getElementById(b.dataset.shut || b.dataset.press); if (b.dataset.shut) x.close(); else x.click(); });
let songs = [],
  svc = JSON.parse(localStorage.gset || '[]'),
  pv = null,
  pvs = 0,
  pvChords = localStorage.gpvc !== '0',
  cur = null,
  idx = 0,
  blank = false,
  clr = false,
  desk = false,
  svUid = '',   // the service that what is live came from, and its key there; both empty when it came from the library
  lvPart = '',
  baseBg = null,   // the background behind it when it has none of its own (from the server)
  bgAt = 0,
  phones = 0,
  ws,
  editing = null,
  lastChord = '',
  info = {},
  secs = [],
  act = -1,
  tgt = null,
  media = [],
  allm = [],
  mediaIn = false,
  bgs = [],
  pres = [],
  gset = { bg: null, songBg: {}, styles: {} },
  vid = { play: true, loop: false, mute: false },
  bgNow = null,
  pe = null,
  fadeS = 0;
const LPS = () => localStorage.glps === undefined ? 2 : +localStorage.glps;
Chords.lps = LPS();
let lc = { k: '', t: 0 };
const dbl = k => {
  const n = Date.now(), r = lc.k === k && n - lc.t < 400;
  lc = { k, t: r ? 0 : n };
  return r
};
const keyOf = k => k ? 'Key of ' + k : '', sub = s => [s.author, keyOf(s.key)].filter(Boolean).join(' · ');
const first = Chords.starts;   // title only on the first block of a section
const kind = x => !x ? '' : x.slides ? 'pres' : x.file ? 'media' : 'song',
  same = (a, b) => !!a && !!b && kind(a) === kind(b) && a.id === b.id,
  isK = (x, k, id) => !!x && kind(x) === k && x.id === id;
const SL = x => !x ? [] : kind(x) === 'song' ? Chords.live(x.body) : kind(x) === 'pres' ? x.slides : [x], ttl = x => x ? (x.title || x.name || '') : '';
const mById = id => allm.find(m => m.id === +id) || null;
const ytImg = m => `https://i.ytimg.com/vi/${encodeURIComponent(m.file)}/mqdefault.jpg`;
const ytFrame = m => `<iframe class="mb" src="https://www.youtube.com/embed/${encodeURIComponent(m.file)}?enablejsapi=1&autoplay=1&mute=1&controls=0&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&cc_load_policy=0&loop=1&playlist=${encodeURIComponent(m.file)}" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
// preview players: captions off once they start
addEventListener('load', e => {
  const f = e.target;
  if (f.tagName !== 'IFRAME') return;
  const say = o => f.contentWindow && f.contentWindow.postMessage(JSON.stringify(o), '*');
  [300, 800, 1500, 3000, 6000, 10000].forEach(ms => setTimeout(() => {
    say({ event: 'listening', id: 1, channel: 'widget' });
    for (const m of['captions', 'cc']) say({ event: 'command', func: 'unloadModule', args: [m] })
  }, ms))
}, true);
const monBg = (b, c, play) => b ? (b.type === 'youtube' ? (play ? ytFrame(b) : `<img class="mb ${c||''}" src="${ytImg(b)}">`) : b.type === 'image' ? `<img class="mb ${c||''}" src="/media/${E(b.file)}"${play ? '' : ' loading="lazy"'}>` : play ? `<video class="mb ${c||''}" src="/media/${E(b.file)}" autoplay loop muted playsinline></video>` : `<video class="mb ${c||''}" src="/media/${E(b.file)}#t=0.1" preload="metadata" muted></video>`) : '';
// the same choice as the server's effBg. `dflt`: what is in a service (x.part = its key there) has the background planned there; anything else has the default one
const itemOf = x => x && x.part ? svc.find(s => s.k === x.part) : undefined;   // its item in the open service
const tabOf = p => kind(p) !== 'pres' || p.timer ? 'songs' : p.bible ? 'bible' : 'pres';
const bgPlan = (p, i) => Chords.bgOf({ tab: tabOf(p), song: kind(p) === 'song' ? p.id : 0, ...(i >= 0 && tabOf(p) !== 'pres' ? { sv: { items: svc, bg: window.Services && Services.open && Services.open.bg }, i } : {}) }, gset, mById).bg;
const dflt = p => mById(bgPlan(p, itemOf(p) ? svc.indexOf(itemOf(p)) : -1));
const effBgOf = (s, p, i) => {   // i: which slide it is, for a song: one put on a slide goes on until the next
  const m = i >= 0 && kind(p) === 'song' && Chords.slideBg(SL(p), i, (gset.slideBg || {})[p.id], mById);
  if (m) return mById(m.bg);
  if (s.img) return null;
  for (const x of[s.bg, p && p.bg]) if (x != null && x !== '') return x === 'none' ? null : mById(x);
  if (s.els && !s.clear) return null;
  return !p ? null : p === cur ? baseBg : dflt(p)
};
// a moving background on a card is one still picture, made once for each file; the live card moves with the projector (mirror)
const stills = new Map(), stillBg = b => b && b.type === 'video' ? `<img class="mb" data-still="${E(b.file)}" alt="">` : monBg(b);
function paintStills() {
  $$('img[data-still]:not([src])').forEach(i => {
    const f = i.dataset.still, u = stills.get(f);
    if (u) i.src = u;
    else if (u === undefined) {
      stills.set(f, '');
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.src = '/media/' + f + '#t=0.1';
      v.onloadeddata = () => setTimeout(() => {
        const c = document.createElement('canvas');
        c.width = 480;
        c.height = Math.round(480 * v.videoHeight / v.videoWidth) || 270;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => {
          if (b) stills.set(f, URL.createObjectURL(b));
          v.removeAttribute('src');
          v.load();
          paintStills()
        }, 'image/jpeg', .8)
      }, 120)
    }
  })
}
const slideMon = (s, p) => {
  if (s.els) return `<div class="mon">${s.clear?stillBg(effBgOf(s,p)):''}${Chords.picture(s,idFile(p),16/9)}</div>`;
  const im = s.img ? (mById(s.img) || s.im || null) : null;
  return `<div class="mon">${im?(im.type==='video'?`<video class="mb ct" src="/media/${E(im.file)}${s.hold&&s.stops&&s.stops.length>1?'#t='+s.stops[0]+'" preload="auto" muted':'" preload="auto" muted data-end'}></video>`:monBg(im,'ct')):stillBg(effBgOf(s,p))}${s.img?'':`<div class="in">${Chords.textHtml(s)}</div>`}</div>`
};
const idFile = p => id => {
  const m = mById(id);
  return m ? '/media/' + m.file : Chords.files(p)(id)
};
const pcard = (s, i, cls, p) => `<div class="card${cls}" data-i="${i}" style="--c:#aab3c5"><i class="chip">${p&&p.timer?I18N.t('Countdown'):'Slide '+(i+1)}</i>${slideMon(s,p)}</div>`;
const mcard = (m, cls, play) => `<div class="card${cls}" data-i="0" style="--c:#aab3c5"><i class="chip">${E(m.name)}</i><div class="mon">${monBg(m,'ct',play)}</div></div>`;
const setHtml = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; el._l = null } };
// the same for a list of elements: only the ones that changed are made again, so a new song does not redraw the whole service
const setList = (el, l) => {
  const was = el._l;
  if (was && was.length === l.length && el.children.length === l.length) l.forEach((h, i) => {
    if (h === was[i]) return;
    const t = document.createElement('template');
    t.innerHTML = h;
    el.children[i].replaceWith(t.content.firstElementChild)
  });
  else el.innerHTML = l.join('');
  el._l = l;
  el._h = null
};
const svcT = s => s.t || 'song',
  svcSub = s => svcT(s) === 'song' ? ['Song', keyOf(s.key)].filter(Boolean).join(' · ') : svcT(s) === 'media' ? 'Media' : svcT(s) === 'timer' ? 'Countdown' + (s.until ? ' · until ' + s.until : ' · ' + (+s.mins || 5) + ' min') : svcT(s) === 'track' ? s.sub : s.sub === 'Bible' ? 'Bible' : 'Presentation';
const svcIdx = () => cur && lvPart ? svc.findIndex(s => s.k === lvPart) : -1;   // where in the open service what is live came from
const notSvc = (t, id) => s => !(svcT(s) === t && s.id === id);
const svcKeep = f => {
  const was = svc[svcAt];
  svc = svc.filter(f);
  svcAt = svc.indexOf(was)
};   // the item that is live stays current wherever it moves
const once = f => {
  let busy = false;
  return async e => {
    if (busy) return;
    busy = true;
    try { return await f(e) } finally { busy = false }
  }
};   // a double-click counts as one click
// every lyric card uses the same font size; only a line too long for the column is narrowed, so line counts stay true
let fontsIn = 0;
if (document.fonts) document.fonts.addEventListener('loadingdone', () => { fontsIn++; fitCards('#pvgrid'); fitCards('#lvgrid') });
const fitCards = g => {
  $$(g + ' .card').forEach(el => {
    const f = el.closest('.fi'), s = f && svc[+f.dataset.s];
    const it = g === '#pvgrid' ? pv : !s || matches(s, cur) ? cur : itemData(svcT(s), s.id);
    if (!it) return;
    const st = styleFor(it), ly = el.querySelector('.ly');
    if (ly) { Chords.textStyle(ly, { ...st, color: '', shadow: true }); return }   // a list, not a picture: white words would vanish on a light card
    const b = st && el.querySelector('.mon .in');
    if (!b || b.classList.contains('full')) return;
    if (!b.classList.contains('tx')) { b.classList.add('tx'); b.innerHTML = `<div>${b.innerHTML}</div>`}
    const key = JSON.stringify(st) + b.clientWidth + ':' + fontsIn;   // measured once, and again when the style, the width or the fonts change
    if (b._fit === key) return;
    b._fit = key;
    Chords.textStyle(b, st);
    Chords.fitLines(b, 5.06 * Chords.styleSize(st), .8, 'cqw')
  })
};   // v0.8: cards keep their natural size; a long line simply wraps onto a second row (no squeezing)
// ---- service items: loaded once, for thumbnails and the whole-service view
const cache = new Map();
let svcAt = +(localStorage.gsat ?? -1), lvStep = 0, flowOn = localStorage.gflow !== '0';
function itemData(t, id) {
  if (t === 'media') return mById(id);
  if (t === 'head' || t === 'track') return null;
  if (t === 'timer') {
    const s = svc.find(x => x.k === id);
    return s ? { id: 't' + id, title: s.title, part: id, timer: { k: id }, bg: s.bg, slides: [Chords.cdSlide(s.title, 0, s.until || Chords.left((+s.mins || 5) * 60000), s)] } : null
  }
  const k = t + ':' + id;
  if (!cache.has(k)) {
    cache.set(k, null);
    api(`/api/${t==='song'?'songs':'pres'}/${id}`).then(r => { cache.set(k, r && r.id ? r : false); redraw() })
  }
  return cache.get(k) || null
}
let rdT;
const redraw = () => { clearTimeout(rdT); rdT = setTimeout(renderLive, 30) };
const matches = (s, x) => !!s && !!x && (svcT(s) === 'timer' ? !!x.timer && x.timer.k === s.k : !x.timer && svcT(s) === kind(x) && s.id === x.id);
// a song laid out in the order it is sung (src = as written); planOf = the order planned for it in this service
const asPart = (x, s) => x && x.id ? { ...x, part: s.k } : x;   // something in the library, as it is used in this service
const inPlan = (s, order, lang) => s && typeof s.body === 'string' ? { ...Chords.plan(s, order, lang), langs: s.langs } : s,
  planOf = (id, what = 'order') => { const s = svc.find(x => svcT(x) === 'song' && x.id === id && x[what]); return s ? s[what] : null };
const presThumb = id => { const x = itemData('pres', id); return `<div class="tm">${x && x.slides[0] ? slideMon(x.slides[0], x) : '<div class="mon"></div>'}</div>` };
const ACT = [['chorus', 'Chorus (again: next chorus)', 'chorus', 'c'], ['pre', 'Pre-Chorus', 'pre-chorus', 'p'], ['bridge', 'Bridge', 'bridge', 'b'], ['tag', 'Tag', 'tag', 't'], ['post', 'Post-Chorus', 'post-chorus', 'h'], ['intro', 'Intro, Interlude, Instrumental, Turnaround (again: next one)', 'intro|interlude|instrumental|turnaround', 'i'], ['ending', 'Ending', 'ending', 'e'], ['outro', 'Outro, Other (again: next one)', 'outro|other', 'o'], ['again', 'Start this section again', '', 'r'], ['clear', 'Clear (no words, background stays)', '', '0'], ['black', 'Black screen', '', '.']];
const DEFK = Object.fromEntries(ACT.map(a => [a[0], a[3]]));
const HK = () => {
  let o = {};
  try { o = JSON.parse(localStorage.ghk || '{}') } catch (e) {}
  const own = o.keys || {}, mine = ACT.map(a => own[a[0]]);
  return { sec: 1, nav: 1, tags: 1, scrTags: 0, ...o, keys: Object.fromEntries(ACT.map(a => [a[0], a[0] in own ? own[a[0]] : mine.includes(a[3]) ? '' : a[3]])) }
};   // a key you chose is never taken over by a newer default
// what a section is, without its number: "Chorus / Bridge 2" is both a chorus and a bridge
const secKinds = n => (n || '').toLowerCase().split(/\s*[\/&+]\s*/).map(x => x.trim().replace(/\s*\d+[a-z]?$/, '').replace(/^(pre|post)[- ]?chorus$/, '$1-chorus'));
const putHK = h => { localStorage.ghk = JSON.stringify(h) };
const secMap = h => {
  const m = {};
  ACT.forEach(([id, , nm]) => { if (nm && h.keys[id]) m[h.keys[id]] = nm });
  return m
};
const keyName = k => !k ? '—' : k === '.' ? '.' : k.toUpperCase();
// brings something into view up and down only: with large text the window can be scrolled sideways, and that is left alone
const inView = (el, how) => { const w = document.scrollingElement, x = w.scrollLeft; el.scrollIntoView(how); w.scrollLeft = x; };
// asks whether to carry on with changes that were not saved because LAMP or the computer stopped (the song editor, the slide editor)
const askLeft = (title, at) => { const v = [title || 'Untitled', new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })]; let n = 0; return askYesNo(I18N.t('There are unfinished changes to “{}” from {}. Carry on with them?').replace(/\{(\d?)\}/g, (_, i) => v[i ? i - 1 : n++]) + '\n\nCancel opens it as it was last saved, and the unfinished changes are deleted.'); };
const flats = s => /\[[^\]]*[A-G]b/.test((s.lines || []).join('\n'));   // a chord written Bb is shown as Bb, not A#
const card = (s, i, cls, show, lab = true, hk = false, x = null) => `<div class="card${cls}${lab?'':' cont'}${s.empty?' mt':''}" data-i="${i}" style="--c:${Chords.color(s.name)}">${lab?`<i class="chip">${E(s.empty?I18N.t(s.name):s.name)}</i>${hk&&tagOf(s.name,hk)?`<b class="hkt2" title="Hotkey">${E(tagOf(s.name,hk))}</b>`:''}`:''}${x&&window.View&&View.one?`<div class="mon">${stillBg(effBgOf(s,x,i))}<div class="in tx"><div>${Chords.html(s,0,show,flats(s),'',true)}</div></div></div>`:`<div class="ly">${Chords.html(s,0,show,flats(s),'',true)}</div>`}</div>`;   // x: the song, for the views that draw each slide as a picture

const url = () => info.ips && info.ips[0] ? `http://${info.ips[0]}:${info.port}` : '';
// Clock: redraw just after each new second starts (a plain 1 s timer can lag by most of a second)
let clkT;
function tick() {
  clearTimeout(clkT);
  $('#clk').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', ...(window.genClock ? { hour12: window.genClock === '12' } : {}) });
  clkT = setTimeout(tick, 1000 - Date.now() % 1000 + 5)
}
tick();
document.addEventListener('visibilitychange', tick);
addEventListener('focus', tick);
// Battery level of this computer (hidden on a computer without one)
if (!navigator.getBattery) {
  const poll = () => fetch('/api/battery').then(r => r.json()).then(b => {
    const el = $('#bat');
    el.hidden = !b;
    if (!b) return;
    const p = Math.round(b.level * 100);
    el.querySelector('b').style.width = p + '%';
    el.lastChild.textContent = p + '%' + (b.charging ? ' ⚡\uFE0E' : '');
    el.classList.toggle('chg', b.charging);
    el.classList.toggle('low', !b.charging && p <= 20);
    el.title = 'Battery ' + p + '%' + (b.charging ? ', charging' : '')
  }).catch(() => {});
  poll();
  setInterval(poll, 60000)
}
if (navigator.getBattery) navigator.getBattery().then(b => {
  const show = () => {
    const p = Math.round(b.level * 100), el = $('#bat');
    el.hidden = false;
    el.querySelector('b').style.width = p + '%';
    el.lastChild.textContent = p + '%' + (b.charging ? ' ⚡\uFE0E' : '');
    el.classList.toggle('chg', b.charging);
    el.classList.toggle('low', !b.charging && p <= 20);
    el.title = 'Battery ' + p + '%' + (b.charging ? ', charging' : '')
  };
  ['levelchange', 'chargingchange'].forEach(n => b.addEventListener(n, show));
  show()
}).catch(() => {});
const TRASH = '<svg width="14" height="15" viewBox="0 0 14 15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 3.5h12M5 3.5V1.500h4v2M2.5 3.5l.7 10h7.6l.7-10M5.5 6v5M8.500 6v5"/></svg>';
document.addEventListener('loadedmetadata', e => {
  const v = e.target;
  if (v.dataset && 'end' in v.dataset) v.currentTime = Math.max(0, v.duration - .05)
}, true);
// ---- left rail
$('#rail').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.id === 'ask_btn') return;
  if (b.dataset.v === 'settings') return openSettings();
  const V = window.View && View.split;   // there the service has its own place, always open
  if (V && b.dataset.v === 'serv') return Services.dock();
  if (V && View.library(b.dataset.v)) return;
  $$('#rail button').forEach(x => x.classList.toggle('on', x === b));
  for (const k of['songs', ...(V ? [] : ['serv']), 'bible', 'pres', ...(V && View.side ? [] : ['bg']), 'media', 'music', 'msg']) $('#v_' + k).hidden = k !== b.dataset.v;
  if (b.dataset.v === 'pres' && !$('#v_canva').hidden) cvOpen();
  if (b.dataset.v === 'bible') bOpen();
  if (window.Services) Services.tab(b.dataset.v)
};
function presSub(k) {
  $$('#psub button').forEach(b => b.classList.toggle('on', b.dataset.s === k));
  $('#v_mine').hidden = k !== 'mine';
  $('#v_canva').hidden = k !== 'canva';
  if (k === 'canva') cvOpen()
}
$('#psub').onclick = e => { const b = e.target.closest('button'); if (b) presSub(b.dataset.s) };
