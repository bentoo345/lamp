#!/usr/bin/env node
// LAMP MCP server (v0.13): lets Claude, Gemini or any other MCP client look at and run LAMP.
// It speaks MCP over stdin/stdout (one JSON message per line) and talks to the running LAMP app on this computer.
// No dependencies. Settings, Connect to AI in LAMP gives the exact lines to paste into each assistant.
// Never write anything but JSON to stdout: it is the channel to the assistant.
// chords.js is a browser file; load it in its own sandbox so nothing leaks into the app that also uses this file
const sandbox = { window: {} };
require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'chords.js'), 'utf8'), sandbox);
const C = sandbox.window.Chords, VERSION = require('../package.json').version;

let base = process.env.LAMP_URL || '';
const HEAD = { 'Content-Type': 'application/json', 'X-LAMP-Client': 'mcp' };
// the in-app helper (gemini.js) runs these same tools inside LAMP: it points them at its own server and says it is not an outside assistant
const use = (url, client) => { base = url; HEAD['X-LAMP-Client'] = client; };
async function find() {   // LAMP picks the first free port from 8000
  if (base) return base;
  for (let p = 8000; p <= 8020; p++) {
    try { const j = await (await fetch(`http://127.0.0.1:${p}/api/info`, { signal: AbortSignal.timeout(700) })).json(); if (j && j.port === p) return (base = `http://127.0.0.1:${p}`); } catch {}
  }
  throw new Error('LAMP is not running. Open the LAMP app on this computer, then try again.');
}
async function api(path, method = 'GET', body) {
  const b = await find(); let r;
  try { r = await fetch(b + path, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) }); }
  catch { if (!process.env.LAMP_URL) base = ''; throw new Error('Lost contact with LAMP. Check that the LAMP app is still open.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'LAMP answered with an error (' + r.status + ').');
  return j;
}

// ---- what is on screen, in plain words (slide numbers start at 1 for the assistant)
const plain = l => C.parseLine(l).map(x => x.t).join('');
function slidesOf(type, d, lps) {
  if (type === 'countdown') return [{ section: '', text: '[time left]' }];
  if (type === 'song') return C.live(d.body || '', lps).map(s => ({ section: s.name, text: s.lines.map(plain).join('\n') }));
  if (type === 'presentation') return (d.slides || []).map(s => ({ section: '', text: s.text || (s.els && C.richText(s)) || (s.img ? '[picture]' : '') }));
  return [{ section: '', text: '' }];
}
async function itemData(it) {
  if (!it) return null;
  if (it.type === 'song') { const s = await api('/api/songs/' + it.id); return it.order ? { ...s, body: C.arrange(s.body || '', it.order) } : s; }   // sung in the order of the service
  if (it.type === 'presentation') return api('/api/pres/' + it.id);
  return {};
}
async function status() {
  const s = await api('/api/live');
  if (!s.item) return { live: null, black: s.blank, fade_seconds: s.fade, lines_per_slide: s.lps, note: 'Nothing is live.' };
  const sl = slidesOf(s.item.type, await itemData(s.item), s.lps), cur = sl[s.slide] || {}, nx = sl[s.slide + 1];
  return {
    live: s.item, slide: s.slide + 1, of: sl.length, section: cur.section || undefined, words: cur.text || '', next_slide_words: nx ? nx.text : undefined,
    black: s.blank, cleared: s.clear, fade_seconds: s.fade, lines_per_slide: s.lps,
    ...(s.item.type === 'media' ? { video: s.vid } : {}), ...(s.metro && s.metro.on ? { metronome_bpm: s.metro.bpm } : {}),
  };
}
const go = m => api('/api/go', 'POST', m);
async function move(n) {   // n = 0-based slide in the live item
  const s = await api('/api/live');
  if (!s.item) throw new Error('Nothing is live. Use lamp_go_live first.');
  const total = slidesOf(s.item.type, await itemData(s.item), s.lps).length;
  if (n < 0 || n >= total) throw new Error(`There is no slide ${n + 1}; this item has ${total}.`);
  await go({ slide: n }); return status();
}

// ---- keys. A song's key label can be wrong (a chart copied from a website is often in a different key from the one asked for), so the key is read from the chords themselves.
const ROOT = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
function parseKey(k) {   // "E", "f#", "Bbm", "C minor" -> {root, minor, n, label} or null
  const m = /^\s*([A-Ga-g])([#b\u266f\u266d]?)\s*(m|min|minor)?\s*$/.exec(String(k || '')); if (!m) return null;
  const root = m[1].toUpperCase() + (m[2] === '\u266f' ? '#' : m[2] === '\u266d' ? 'b' : m[2]); if (ROOT[root] === undefined) return null;
  return { root, minor: !!m[3], n: ROOT[root], label: root + (m[3] ? 'm' : '') };
}
function chartKey(body, stated) {   // the key the chords are written in; the stated key is used only if the chords agree with it
  const g = parseKey(C.guessKey(body)); if (!g) return null;
  const s = parseKey(stated); return s && (s.minor ? (s.n + 3) % 12 === g.n : s.n === g.n) ? s : g;
}
function shiftKey(body, from, to) {   // move every chord from one key to another by the shortest way; checks the result
  const f = parseKey(from), t = parseKey(to); if (!f || !t) return { body, note: 'That is not a key LAMP understands.' };
  if (f.minor !== t.minor) return { body, note: 'The chart is in ' + f.label + ', a ' + (f.minor ? 'minor' : 'major') + ' key, so it was not moved to ' + t.label + '.' };
  let n = (t.n - f.n + 12) % 12; if (n > 6) n -= 12; if (!n) return { body, semitones: 0 };
  const out = C.transposeText(body, n, C.useFlat(f.label, n)), now = parseKey(C.guessKey(out));
  return { body: out, semitones: n, checked: !!now && (t.minor ? (t.n + 3) % 12 === now.n : t.n === now.n) };
}
const keys = { parseKey, chartKey, shiftKey };
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
const KEYS = { key: 'key', author: 'author', tempo: 'tempo', tags: 'tags', ccli: 'ccli', timesig: 'timesig' };

const str = (d, extra) => ({ type: 'string', description: d, ...extra }), num = d => ({ type: 'number', description: d }), bool = d => ({ type: 'boolean', description: d });
const TOOLS = [
  { name: 'lamp_status', description: 'What is on the screens right now: the live song, presentation or media, the slide number, its words, the next slide, and whether the screen is black.', schema: {}, run: status },
  { name: 'lamp_search_songs', description: 'Search the song library by words in the title, artist, theme or lyrics (typos are forgiven). Leave the query empty to list songs filtered by key or theme.',
    schema: { query: str('Words to look for'), key: str('Only songs in this key, e.g. G'), theme: str('Only songs with this theme'), limit: num('How many to return (default 20)') },
    run: async a => { const q = new URLSearchParams({ q: a.query || '', ...(a.key ? { key: a.key } : {}), ...(a.theme ? { theme: a.theme } : {}) }); const r = await api('/api/songs?' + q); return { found: r.length, songs: r.slice(0, Math.min(+a.limit || 20, 100)) }; } },
  { name: 'lamp_get_song', description: 'Read one song: its details and its full text as ChordPro (chords in [brackets], sections as {c: Verse 1}, a blank line starts a new slide).',
    schema: { id: num('Song id from lamp_search_songs') }, req: ['id'], run: async a => { const s = await api('/api/songs/' + (+a.id || 0)); if (!s.id) throw new Error('No song with id ' + a.id); return s; } },
  { name: 'lamp_list', description: 'List what is in LAMP: presentations (with slide counts), media (videos and pictures) or Bible versions.',
    schema: { what: str('What to list', { enum: ['presentations', 'media', 'bibles'] }) }, req: ['what'],
    run: async a => {
      if (a.what === 'presentations') return { presentations: (await api('/api/pres')).map(p => ({ id: p.id, title: p.title, slides: p.n })) };
      if (a.what === 'media') return { media: (await api('/api/media')).filter(m => m.scope === 'media').map(m => ({ id: m.id, name: m.name, type: m.type })) };
      if (a.what === 'bibles') return { versions: (await api('/api/bible/status')).versions.map(v => v.ver) };
      throw new Error('what must be presentations, media or bibles');
    } },
  { name: 'lamp_bible', description: 'Look up a Bible passage by reference (John 3:16-18, Ps 23, 1 Cor 13) or search the Bible for words. Set show to true to put a passage live. Only works if the operator has imported a Bible.',
    schema: { reference: str('A reference such as "Romans 8:28-31", or words to search for'), version: str('Bible version, e.g. ESV (default: the first one imported)'), show: bool('Put the passage live now') }, req: ['reference'],
    run: async a => {
      const q = new URLSearchParams({ q: a.reference, ...(a.version ? { ver: a.version } : {}) }), r = await api('/api/bible/search?' + q);
      if (r.kind === 'empty') throw new Error('No Bible has been imported into LAMP yet (Bible tab, Import).');
      if (r.kind === 'text') return { matches: (r.results || []).slice(0, 12).map(v => `${v.book} ${v.chapter}:${v.verse} ${v.text}`) };
      if (r.kind === 'book') return { book: r.book, chapters: r.chapters, note: 'Add a chapter or verse, e.g. "' + r.book + ' 1".' };
      if (r.kind !== 'passage') throw new Error(r.msg || 'Passage not found.');
      const out = { reference: r.ref, version: r.ver, text: r.verses.map(v => `${v.verse} ${v.text}`).join(' ') };
      if (a.show) { const p = await api('/api/bible/passage', 'POST', { ver: r.ver, bookId: r.bookId, verses: r.verses.map(v => [v.chapter, v.verse]), per: 'auto' }); await go({ presId: p.id }); out.live = true; out.slides = p.n; }
      return out;
    } },
  { name: 'lamp_go_live', description: 'Put a song, presentation or media item on the screens (starting at slide 1, or the slide given). A song without an intro starts on an empty slide.',
    schema: { type: str('What kind of item', { enum: ['song', 'presentation', 'media'] }), id: num('Its id from lamp_search_songs or lamp_list'), slide: num('Slide number to start on (default 1)') }, req: ['type', 'id'],
    run: async a => {
      const id = +a.id, t = a.type;
      if (t === 'song') { const s = await api('/api/songs/' + id); if (!s.id) throw new Error('No song with id ' + id); await go({ songId: id }); }
      else if (t === 'presentation') { const s = await api('/api/pres/' + id); if (!s.id) throw new Error('No presentation with id ' + id); await go({ presId: id }); }
      else if (t === 'media') { if (!(await api('/api/media')).some(m => m.id === id && m.scope === 'media')) throw new Error('No media item with id ' + id); await go({ mediaId: id }); }
      else throw new Error('type must be song, presentation or media');
      return a.slide > 1 ? move(Math.round(a.slide) - 1) : status();
    } },
  { name: 'lamp_slide', description: 'Move within the live item: next, previous, a slide number, or a section of a song by name (Chorus, Verse 2, Bridge). Moving past the last slide is refused.',
    schema: { action: str('What to do', { enum: ['next', 'previous', 'goto', 'section'] }), number: num('Slide number for goto (starts at 1)'), section: str('Section name for section, e.g. "Chorus" or "Verse 2"') }, req: ['action'],
    run: async a => {
      const s = await api('/api/live'); if (!s.item) throw new Error('Nothing is live. Use lamp_go_live first.');
      if (a.action === 'next') return move(s.slide + 1);
      if (a.action === 'previous') return move(s.slide - 1);
      if (a.action === 'goto') return move(Math.round(+a.number) - 1);
      if (a.action === 'section') {
        const sl = slidesOf(s.item.type, await itemData(s.item), s.lps), q = norm(a.section);
        let i = sl.findIndex(x => norm(x.section) === q); if (i < 0) i = sl.findIndex(x => norm(x.section).startsWith(q)); if (i < 0) i = sl.findIndex(x => norm(x.section).includes(q));
        if (i < 0) throw new Error('No section called "' + a.section + '". Sections: ' + [...new Set(sl.map(x => x.section).filter(Boolean))].join(', '));
        return move(i);
      }
      throw new Error('action must be next, previous, goto or section');
    } },
  { name: 'lamp_display', description: 'Screen controls: black out the screens (black), hide the words but keep the background (clear), set the cross-fade time in seconds (fade, 0 to 10) or how many lines of a song go on each slide (lines_per_slide, 0 = as written).',
    schema: { black: bool('true = black screen, false = show'), clear: bool('true = hide words, false = show them'), fade: num('Cross-fade seconds'), lines_per_slide: num('0 to 8') },
    run: async a => { const m = {}; if (a.black !== undefined) m.blank = !!a.black; if (a.clear !== undefined) m.clear = !!a.clear; if (a.fade !== undefined) m.fade = +a.fade; if (a.lines_per_slide !== undefined) { m.lps = +a.lines_per_slide; m.slide = 0; } if (!Object.keys(m).length) throw new Error('Give at least one of black, clear, fade, lines_per_slide.'); await go(m); return status(); } },
  { name: 'lamp_video', description: 'Control the live video from the Media tab: play or pause, loop, mute, or restart.',
    schema: { play: bool('true = play, false = pause'), loop: bool('Repeat the video'), mute: bool('Mute the projector'), restart: bool('Start again from the beginning') },
    run: async a => { const s = await api('/api/live'); if (!s.item || s.item.type !== 'media') throw new Error('No media item is live.'); const v = {}; for (const k of ['play', 'loop', 'mute', 'restart']) if (a[k] !== undefined) v[k] = !!a[k]; await go({ vid: v }); return status(); } },
  { name: 'lamp_save_song', description: 'Add a new song, or change an existing one when id is given (fields you leave out are kept). Needs "Let assistants add and edit songs" ticked in LAMP, Settings, AI. Body is ChordPro: {c: Verse 1} headings, chords in [brackets] before the syllable, a blank line for each new slide. Never invent lyrics you do not have the right to use.',
    schema: { id: num('Song id to change; leave out to add a new song'), title: str('Title'), body: str('Lyrics and chords as ChordPro'), key: str('Key, e.g. G'), author: str('Artists, separated by commas'), tempo: str('Beats per minute'), timesig: str('Time signature, e.g. 4/4'), tags: str('Themes, separated by commas'), ccli: str('CCLI number') },
    run: async a => {
      let old = {}; if (a.id) { old = await api('/api/songs/' + (+a.id)); if (!old.id) throw new Error('No song with id ' + a.id); }
      else if (!a.title || !a.body) throw new Error('A new song needs a title and a body.');
      const s = { id: old.id, title: old.title, body: old.body, key: old.key, author: old.author, tempo: old.tempo, timesig: old.timesig, tags: old.tags, ccli: old.ccli };
      for (const k of ['title', 'body', ...Object.keys(KEYS)]) if (a[k] !== undefined) s[k] = String(a[k]);
      const r = await api('/api/songs', 'POST', s); return { saved: true, id: r.id, title: s.title, created: !old.id };
    } },
  { name: 'lamp_transpose_song', description: 'Change the key of a song already in the library: every chord is moved and the key label updated. It reads the key the chords are really written in, so it also repairs a song whose key label does not match its chords (asking for the key it is labelled as then fixes nothing, so ask for the key it should be in). Needs "Let assistants add and edit songs" ticked in LAMP, Settings, AI, for outside assistants.',
    schema: { id: num('Song id'), to_key: str('The key to put it in, e.g. E, Bb or F#m') }, req: ['id', 'to_key'],
    run: async a => {
      const s = await api('/api/songs/' + (+a.id || 0)); if (!s.id) throw new Error('No song with id ' + a.id);
      const want = parseKey(a.to_key); if (!want) throw new Error('"' + a.to_key + '" is not a key. Use a letter such as E, Bb or F#m.');
      const from = chartKey(s.body, s.key); if (!from) throw new Error('This song has no chords, so there is nothing to transpose.');
      const r = shiftKey(s.body, from.label, want.label); if (r.note) throw new Error(r.note);
      if (!r.semitones && s.key === want.label) return { title: s.title, now: want.label, note: 'Already in ' + want.label + ': the chords and the key label both match, so nothing was changed.' };
      await api('/api/songs', 'POST', { id: s.id, title: s.title, body: r.body, key: want.label, author: s.author, tempo: s.tempo, timesig: s.timesig, tags: s.tags, ccli: s.ccli });
      return { title: s.title, chords_were_in: from.label, label_was: s.key || '(none)', now: want.label, semitones: r.semitones, checked: r.semitones ? r.checked : true, note: r.semitones ? undefined : 'The chords were already in ' + want.label + '; only the key label was corrected.' };
    } },
  { name: 'lamp_create_presentation', description: 'Make a new presentation of text slides (announcements, sermon points, a welcome). It always adds a new one; it never overwrites. Needs "Let assistants add and edit" ticked in LAMP, Settings, AI.',
    schema: { title: str('Presentation title'), slides: { type: 'array', items: { type: 'string' }, description: 'The text of each slide, in order' } }, req: ['title', 'slides'],
    run: async a => { if (!Array.isArray(a.slides) || !a.slides.length) throw new Error('Give at least one slide.'); const r = await api('/api/pres', 'POST', { title: String(a.title), slides: a.slides.slice(0, 200).map(t => ({ text: String(t), img: null, bg: null })) }); return { saved: true, id: r.id, title: a.title, slides: a.slides.length }; } },
];

const INSTRUCTIONS = 'LAMP is worship presentation software running on the operator\'s computer. You can search songs, put a song, presentation, Bible passage or video on the projector, move between slides and sections, and black out the screen. The operator is usually running a live service: confirm before changing what is on the screens unless they have clearly asked, never change a song without being asked, and say what you did in one short sentence. Slide numbers start at 1.';
const tools = TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: { type: 'object', properties: t.schema, ...(t.req ? { required: t.req } : {}) } }));
const say = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');

async function handle(m) {
  const id = m.id;
  if (id === undefined || id === null) return;   // notifications need no answer
  try {
    if (m.method === 'initialize') return say({ id, result: { protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'lamp', version: VERSION }, instructions: INSTRUCTIONS } });
    if (m.method === 'ping') return say({ id, result: {} });
    if (m.method === 'tools/list') return say({ id, result: { tools } });
    if (m.method === 'tools/call') {
      const t = TOOLS.find(x => x.name === (m.params || {}).name);
      if (!t) return say({ id, error: { code: -32602, message: 'Unknown tool: ' + (m.params || {}).name } });
      try { const out = await t.run((m.params && m.params.arguments) || {}); return say({ id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } }); }
      catch (e) { return say({ id, result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] } }); }
    }
    say({ id, error: { code: -32601, message: 'Method not found: ' + m.method } });
  } catch (e) { say({ id, error: { code: -32603, message: String(e.message || e) } }); }
}

if (require.main === module) {
  const rl = require('readline').createInterface({ input: process.stdin });
  rl.on('line', line => { if (!line.trim()) return; let m; try { m = JSON.parse(line); } catch { return say({ id: null, error: { code: -32700, message: 'Parse error' } }); } handle(m); });
  rl.on('close', () => process.exit(0));
  process.on('unhandledRejection', e => process.stderr.write('LAMP MCP: ' + (e && e.message || e) + '\n'));
}
module.exports = { TOOLS, handle, use, C, keys };
