// The in-app assistant (v0.14): talks to Google's Gemini API from this computer. The key lives in LAMP's own database, never in the repository.
// The browser page (public/assistant.js) runs the conversation; this file builds each request, keeps the key out of the page, and runs the tools that live on the server.
const https = require('https'), fs = require('fs'), path = require('path'), mcp = require('./mcp.js'), web = require('./webimport.js'), q = require('./geminiquota.js');

const HOST = 'generativelanguage.googleapis.com', DEFAULT_MODEL = 'gemini-flash-lite-latest', LITE = 'gemini-flash-lite-latest';   // Flash-Lite has by far the biggest free allowance   // aliases Google keeps pointing at the current models; Settings lets Ben pick another
let electronNet; try { electronNet = require('electron').net; } catch (e) {}   // honours the Mac's proxy, VPN and certificates, which plain Node does not (same lesson as canva.js)
const TEST = process.env.LAMP_GEMINI_URL ? new URL(process.env.LAMP_GEMINI_URL) : null;   // only the tests set this (a stand-in Google on this machine)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const why = e => (e && ((e.cause && (e.cause.code || e.cause.message)) || e.code || e.message)) || 'unknown';

// last resort: plain https over IPv4 (Node's default fetch failed on some networks in v0.8.4)
function viaHttps(method, p, key, data, ms) {
  return new Promise((ok, no) => {
    const r = (TEST ? require('http') : https).request({ host: TEST ? TEST.hostname : HOST, ...(TEST ? { port: TEST.port } : { family: 4 }), path: p, method, timeout: ms, headers: { 'x-goog-api-key': key, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) } }, res => {
      let b = ''; res.setEncoding('utf8'); res.on('data', d => b += d); res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} ok({ status: res.statusCode, json: j }); });
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    r.on('error', no); if (data) r.write(data); r.end();
  });
}
// one request, three ways in turn: the app's own network stack, Node's fetch, then IPv4 https. An answer from Google (any status) ends the search.
async function call(method, p, key, body) {
  const url = (TEST ? TEST.origin : 'https://' + HOST) + p, data = body ? JSON.stringify(body) : undefined, headers = { 'x-goog-api-key': key, ...(data ? { 'Content-Type': 'application/json' } : {}) };
  const viaFetch = (f, ms) => async () => { const r = await f(url, { method, headers, body: data, signal: AbortSignal.timeout(ms) }); const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j }; };
  const tries = [];
  if (!TEST && electronNet && electronNet.fetch) tries.push(viaFetch((u, o) => electronNet.fetch(u, o), 40000));
  tries.push(viaFetch(fetch, 40000), () => viaHttps(method, p, key, data, 45000));
  let last;
  for (const t of tries) { try { return await t(); } catch (e) { last = e; } }
  throw last;
}
// a sentence a worship leader can act on
function friendly(status, j, e) {
  if (e) return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|ENETUNREACH|EHOSTUNREACH|UND_ERR|timeout|abort|fetch failed|net::/i.test(why(e) + ' ' + (e.name || '')) ? 'Could not reach Google (' + why(e) + '). The Mac must be online, and a VPN, proxy or firewall that blocks generativelanguage.googleapis.com will stop it. An offline hotspot for phones is fine, but the assistant will not work on it.' : 'Could not reach Google: ' + why(e);
  const m = (j && j.error && j.error.message) || '';
  if (status === 400 && /API key/i.test(m)) return 'Google did not accept the key. Paste it again in Settings, AI.';
  if (status === 401 || status === 403) return 'Google refused the request (' + (m || status) + '). Check the key in Settings, AI, and that it is allowed in your country.';
  if (status === 404) return 'That model is not available to this key. Press Test in Settings, AI and pick one from the list.';
  if (status === 429) return 'The free limit is used up for the moment, even on the lighter model. Wait a minute and try again.';
  if (status >= 500) return 'Google is overloaded right now (' + status + ') and did not recover after a few tries. This is common on the free tier; try again in a minute.';
  return m || 'Google answered with an error (' + status + ').';
}

const cfg = db => ({ key: '', model: DEFAULT_MODEL, live: false, models: [], ...db.setGet('gemini', {}) });
const publicCfg = db => { const c = cfg(db); return { hasKey: !!c.key, keyTail: c.key ? c.key.slice(-4) : '', model: c.model, live: !!c.live }; };
function save(db, b) {
  const c = cfg(db);
  if (typeof b.key === 'string') c.key = b.key.trim();   // empty string removes it
  if (typeof b.model === 'string' && /^[\w.\-]{1,80}$/.test(b.model)) c.model = b.model;
  if ('live' in b) c.live = !!b.live;
  db.setSet('gemini', c); return publicCfg(db);
}
async function models(db) {   // also proves the key works
  const c = cfg(db); if (!c.key) return { error: 'Paste your Gemini key first.' };
  try {
    const t0 = Date.now(), { status, json } = await call('GET', '/v1beta/models?pageSize=200', c.key);
    if (status !== 200) return { error: friendly(status, json) };
    const ids = (json.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name).replace(/^models\//, ''))
      .filter(n => /^gemini/.test(n) && !/image|tts|live|audio|embed|robot|computer|imagen|veo|thinking-exp/i.test(n));
    ids.sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || (/lite/.test(b) - /lite/.test(a)) || a.localeCompare(b));
    db.setSet('gemini', { ...c, models: ids });   // the backup models are chosen from this list
    return { models: ids, model: c.model, ms: Date.now() - t0, suggested: q.suggest(ids) };
  } catch (e) { return { error: friendly(0, null, e) }; }
}

// ---- tools. Server-side ones are mcp.js's; the page runs the service and background ones because the service order lives in the page.
const LIVE_TOOLS = new Set(['lamp_go_live', 'lamp_slide', 'lamp_display', 'lamp_video']);   // change what the congregation sees
const CLIENT_TOOLS = [
  { name: 'service_get', description: 'Read the service order (the list of items for this service) and which item is current.' },
  { name: 'lamp_command', description: 'Do things in LAMP. Give one or more short, plain commands; LAMP finds the songs itself, so use names, not ids, and put names in double quotes. You get back what really happened to each. Examples: add "Morning Light" to the service | add John 3:16-18 after "Morning Light" | remove "Morning Light" | move "Morning Light" to the top | move item 3 to position 1 | replace item 2 with "Evening Song" | add a heading called Worship | add a 5 minute countdown to the service | add 3 songs about grace | make Sunday\'s service from last week\'s | swap the first two songs | add a note to "Morning Light": start softly | rename this service to Carols | clear the service | set the metronome to 72 | tell the band last chorus twice | start a 30 minute timer | change "Morning Light" to the key of G | tag "Morning Light" as communion | use "Blue waves" as the background | undo. When the operator allows changes to the screens: show "Morning Light" | go to the chorus | next slide | black screen | show the words.', parameters: { type: 'object', properties: { commands: { type: 'array', items: { type: 'string' }, description: 'The commands, in order' } }, required: ['commands'] } },
  { name: 'make_background', description: 'Design a new background picture and add it to the Backgrounds tab. You write it as SVG: viewBox="0 0 1920 1080", gradients, soft shapes, light rays, subtle patterns. No text. Use shapes, gradients and attributes only: no <style>, <use>, <a>, <image>, scripts, links or fonts. Keep it dark or mid-tone enough that white words stay readable.', parameters: { type: 'object', properties: { name: { type: 'string', description: 'Short name' }, svg: { type: 'string', description: 'The complete <svg>...</svg> markup' } }, required: ['name', 'svg'] } },
];
const WEB_TOOLS = [
  { name: 'web_add_song', description: 'Add a song that is not in the library: searches the web for a chord chart or lyrics, reads the best page and saves it as a NEW song. One call does everything, trying several pages. LAMP reads and converts the page itself; you never type the lyrics. Reports the first lines so you can check it is the right song. Never overwrites a song.', parameters: { type: 'object', properties: { title: { type: 'string', description: 'Song title' }, artist: { type: 'string', description: 'Artist or band, if known' }, key: { type: 'string', description: 'ONLY the key the operator asked for, e.g. E. LAMP works out the key the chart is written in and moves the chords to this key. Leave out if they did not ask for a key.' } }, required: ['title'] } },
  { name: 'web_import_song', description: 'Read one web page the operator pasted a link to and save the chord chart or lyrics on it as a NEW song in the library. LAMP reads and converts the page itself; you never type the lyrics. Reports the first lines so you can check it is the right song. Does not overwrite an existing song.', parameters: { type: 'object', properties: { url: { type: 'string', description: 'Page address from web_find_song' }, title: { type: 'string', description: 'Song title as the operator asked for it' }, artist: { type: 'string', description: 'Artist, if known' }, key: { type: 'string', description: 'ONLY the key the operator asked for, e.g. E. LAMP works out the key the chart is written in and moves the chords to this key. Leave out if they did not ask for a key.' } }, required: ['url', 'title'] } },
];
function declarations(live) {
  const t = mcp.TOOLS.filter(x => live || !LIVE_TOOLS.has(x.name)).map(x => {
    let props = x.schema;
    if (!live && x.name === 'lamp_bible') { props = { ...props }; delete props.show; }
    const keys = Object.keys(props);
    return { name: x.name, description: x.description, ...(keys.length ? { parameters: { type: 'object', properties: props, ...(x.req ? { required: x.req } : {}) } } : {}) };
  });
  return [...t, ...WEB_TOOLS, ...CLIENT_TOOLS];
}
const searchModels = c => [(c.models || []).find(m => /^gemini-2\.5-flash-lite/.test(m)), (c.models || []).find(m => /^gemini-2\.5-flash$/.test(m))].filter(Boolean);   // free Google Search grounding is only offered on the 2.5 Flash models (and not on new projects, it seems)
async function groundedSearch(db, a) {   // backup: Google Search through Gemini. Counted separately, so a refusal never pauses the chat models.
  const c = cfg(db), title = String(a.title || '').trim().slice(0, 120), ms = searchModels(c);
  if (!c.key) throw new Error('no Gemini key'); if (!ms.length) throw new Error('no Gemini model with free Google Search (press Test in Settings, AI)');
  const body = { contents: [{ role: 'user', parts: [{ text: `Find web pages that show the chords and lyrics (or at least the lyrics) of the song "${title}"${a.artist ? ' by ' + String(a.artist).slice(0, 80) : ''}. Prefer pages where the chords are written above the words.` }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 1 } };
  const r = await generate(db, c, body, ms, ' (web search)');
  if (r.exhausted) throw new Error('Gemini web search is at its limit');
  if (r.err) throw new Error(friendly(0, null, r.err));
  if (r.status !== 200) throw new Error('Gemini web search is not available on this key (' + (((r.json || {}).error || {}).message || r.status).toString().slice(0, 120) + ')');
  const gm = (((r.json.candidates || [])[0]) || {}).groundingMetadata || {}, seen = new Set(), pages = [];
  for (const ch of gm.groundingChunks || []) { const w = ch.web; if (!w || !w.uri || seen.has(w.uri) || /youtube|youtu\.be|spotify|apple\.com|amazon|facebook|instagram|tiktok|pinterest|wikipedia/i.test((w.title || '') + w.uri)) continue; seen.add(w.uri); pages.push({ site: w.title || 'web page', title: '', url: w.uri }); if (pages.length >= 6) break; }
  if (!pages.length) throw new Error('Gemini web search found nothing');
  return pages;
}
async function pagesFor(db, a) {   // plain web search first (no AI, no allowance), Gemini's search second
  const title = String(a.title || '').trim().slice(0, 120); if (!title) throw new Error('Give the song title.');
  try { return await web.searchSong(title, a.artist ? String(a.artist).slice(0, 80) : ''); }
  catch (e1) { try { return await groundedSearch(db, a); } catch (e2) { throw new Error(String(e1.message || e1) + ' (' + String(e2.message || e2) + '). The operator can paste a link to a chord page instead.'); } }
}
async function addSong(db, base, a) {   // search and import in one go, trying up to four pages here, so the model needs one step instead of five
  const title = String(a.title || '').trim(); if (!title) return { error: 'Give the song title.' };
  const dup = await web.findDup(base, title); if (dup) return { result: dup };
  let pages; try { pages = await pagesFor(db, a); } catch (e) { return { error: String(e.message || e) }; }
  const tried = [];
  for (const p of pages.slice(0, 4)) { const r = await web.importSong(base, { ...a, url: p.url, searched: true }); if (r.result) return { result: { ...r.result, ...(tried.length ? { pages_tried: tried.length + 1 } : {}) } }; tried.push((p.site || 'page') + ': ' + r.error); }
  return { error: 'None of the pages found could be read as a song (' + tried.join('; ') + '). The operator can paste a link to a chord page, or add the song by hand or from a SongSelect PDF.' };
}
async function runTool(db, base, name, args, live) {
  if (name === 'web_add_song') return addSong(db, base, args || {});
  if (name === 'web_import_song') return web.importSong(base, args || {});
  const t = mcp.TOOLS.find(x => x.name === name);
  if (!t) return { error: 'Unknown tool ' + name };
  if (!live && LIVE_TOOLS.has(name)) return { error: 'Changing what is on the screens is switched off for the assistant (Settings, AI).' };
  if (!live && name === 'lamp_bible') args = { ...args, show: false };
  mcp.use(base, 'chat');
  try { return { result: await t.run(args || {}) }; } catch (e) { return { error: String(e.message || e) }; }
}

// ---- what the model is told
const RULES = `You are the helper built into LAMP, worship presentation software on the operator's Mac. You help people learn the app and, when asked, do jobs in it for them.
How to behave:
- Answer questions about using LAMP from the USER GUIDE below. If the guide does not say, say you are not sure; never invent buttons or features. Point to where things are (the left rail, Settings, right-click menus).
- Be brief and plain: short paragraphs or a few numbered steps. British spelling. No headings.
- Use tools only when the operator asks you to do something. Looking things up (search, read a song, read the service) is fine; changing things only on request. After acting, say what you did in one short sentence.
- To change the service, the metronome, messages, the speaker's timer, keys, themes or backgrounds, use lamp_command. Send every part of a request in one call, and report each result truthfully, including the parts that failed. LAMP has already carried out the clear parts of a request before you see the rest.
- Songs: LAMP finds them by name. Never type out song lyrics from memory. When a song the operator wants is not in the library, call web_add_song (one call searches, reads and saves it), then add it to the service if they asked. If they pasted a link to a chord page, use web_import_song with that link. Say which website it came from, say its first line so they can check it is the right song, and ask them to open it and check the words and chords. Mention once per chat that most songs are copyrighted and should be covered by the church's licence (for example CCLI); public-domain hymns are fine. One song per request: do not bulk-copy a catalogue. Only save lyrics yourself when the operator typed or pasted them. Keys: a song's key label must match its chords. If the operator asks for a key, pass it as the key field of web_add_song or web_import_song (LAMP moves the chords) or use lamp_transpose_song for a song already in the library; never change a key label with lamp_save_song, and if the result says the chart was moved, tell them so. Chords go in [brackets] before the syllable, section headings as {c: Verse 1}, a blank line starts a new slide.
- Slide and service positions start at 1.\n- Be economical: the operator's free allowance counts every request. Do several independent jobs together by calling several tools in one step, and keep replies short.
- Backgrounds: you cannot make photographs. You can design abstract backgrounds (gradients, soft light, shapes, textures) as SVG with make_background; offer that when asked for a background, and keep text out of them.
- If a tool is refused or fails, say why in plain words and suggest the next step.
USER GUIDE:
`;

// Gemini 3 models think before answering, which is slow for a helper like this: ask for low thinking. Older models use a budget instead, and some reject both; remember what each model accepts.
const think = {};
async function attempt(db, model, key, body, tag = '') {
  for (let m = think[model] || 0; m < 3; m++) {
    const gc = { ...body.generationConfig, ...(m === 0 ? { thinkingConfig: { thinkingLevel: 'low' } } : m === 1 ? { thinkingConfig: { thinkingBudget: 0 } } : {}) };
    let r; try { r = await call('POST', `/v1beta/models/${encodeURIComponent(model)}:generateContent`, key, { ...body, generationConfig: gc }); } catch (e) { return { err: e }; }
    q.record(db, model + tag, r);   // counted for Settings, AI, Usage (web-search requests under their own name)
    if (r.status === 400 && m < 2 && /think/i.test((r.json.error || {}).message || '')) { think[model] = m + 1; continue; }
    if (r.status === 200) think[model] = m;
    return r;
  }
}
// Each model has its own free allowance. When one is used up (429), or missing (404), go straight to the next; models already known to be paused are skipped.
// "Busy" (5xx) and dropped connections get one more try first.
async function generate(db, c, body, only, tag = '') {
  const cands = only || q.candidates(c.model, c.models); let last;
  for (const model of cands) {
    if (q.isPaused(db, model + tag)) continue;
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      const r = await attempt(db, model, c.key, body, tag); last = r;
      if (r.status === 200) return { ...r, model, note: model !== c.model ? 'The free allowance for ' + c.model + ' is used up or it was busy, so this answer came from ' + model + '.' : '' };
      if (r.status === 429) break;
      if (r.status === 404) { q.pauseModel(db, model + tag, 86400000); break; }
      if (r.err || r.status >= 500) { if (!tryNo) { await sleep(1200); continue; } break; }
      return r;   // a real problem (key, request): another model will not help
    }
  }
  if (cands.every(m => q.isPaused(db, m + tag))) return { status: 429, json: {}, exhausted: q.exhausted(db, cands.map(m => m + tag)) };
  return last || { status: 429, json: {} };
}

// ---- keep each request small: the free allowance counts requests, and tokens per minute
const STOP = new Set('the and for with how what where when does can you your this that are from have has was will would could should into about there their them they not but all any one use using make get'.split(' '));
let SECTIONS = null;
function sections() {   // the guide cut into topics (## and ###)
  if (SECTIONS) return SECTIONS;
  try {
    const r = fs.readFileSync(path.join(__dirname, '../docs/GUIDE.md'), 'utf8'), body = r.slice(r.indexOf('## Features')).replace(/!\[[^\]]*\]\([^)]*\)/g, '');
    let parent = ''; SECTIONS = body.split(/\n(?=#{2,3} )/).map(t => { const h = /^(#{2,3}) (.*)/.exec(t) || [, '##', '']; if (h[1] === '##') parent = h[2]; return { title: (h[1] === '###' ? parent + ' › ' : '') + h[2], text: t, top: h[2] === 'Features' }; })
      .filter(s => !/^(Requirements|Install and run|Updating|Your data|AI assistants)/.test(s.title) && !/^Install and run/.test(s.title));
  } catch (e) { SECTIONS = [{ title: 'LAMP', top: true, text: 'LAMP shows songs (with chords on musicians\' phones), Bible passages, presentations, backgrounds and videos on the projector. Left rail: Songs, Service, Bible, Presentations, Backgrounds, Media, Settings. Click a song to preview it, double-click to send it live. The Service tab is the order of the service.' }]; }
  return SECTIONS;
}
const words = t => [...new Set((String(t).toLowerCase().match(/[a-z]{3,}/g) || []).map(w => w.replace(/s$/, '')).filter(w => !STOP.has(w)))];
function guideFor(question, n = 3, cap = 5000) {   // Features always, plus the few topics that match the question
  const S = sections(), ws = words(question), pick = S.filter(s => s.top);
  const scored = S.filter(s => !s.top).map(s => { const low = s.text.toLowerCase(), tl = s.title.toLowerCase(); let n = 0; for (const w of ws) { if (tl.includes(w)) n += 4; n += Math.min((low.split(w).length - 1), 3); } return { s, n }; }).filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, n);
  for (const x of (scored.length ? scored : S.filter(s => /^Using LAMP/.test(s.title)).slice(0, 2).map(s => ({ s })))) pick.push(x.s);
  return pick.map(s => s.text.slice(0, cap)).join('\n');
}
// the few lines of the guide that answer a question best, for when there is no AI model. A word that is rare in the guide counts for more
let LINES = null;
const ALSO = { bigger: 'size', larger: 'size', smaller: 'size', big: 'size', small: 'size', click: 'metronome', preacher: 'speaker', pastor: 'speaker', laptop: 'computer', crash: 'backup', crashes: 'backup', lost: 'deleted', ppt: 'powerpoint', pptx: 'powerpoint', wifi: 'network', lyrics: 'words', colour: 'colour', color: 'colour' };   // words people use -> words the guide uses
function help(question, n = 2) {
  if (!LINES) LINES = sections().filter(s => !/^(LAMP AI|Songs from the web|One-|Releasing|Credits|Licence|Automatic)/.test(s.title)).flatMap(s => s.text.replace(/^#+ .*$/gm, '').split(/\n(?=\s*(?:[-*]|\d+\.) )|\n\s*\n/).filter(t => !/^\s*(?:#|\||!\[)/.test(t) && t.trim().length > 30).map(t => { const text = t.replace(/^\s*(?:[-*]|\d+\.) /, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim(); return { title: s.top ? '' : s.title.replace(/^.* › /, ''), text, ws: new Set(words(s.title + ' ' + text)), head: new Set(words((s.top ? '' : s.title) + ' ' + (/^\*\*([^*]+)\*\*/.exec(text) || [, ''])[1])) }; }));
  const ws = words(String(question).toLowerCase().replace(/\b(?:words?|lyrics|text|letters)\b(?=.*\b(?:big|small|larg)|.*\bsize)|\b(?:big|small|larg)\w*(?= (?:words|lyrics|text|letters))/g, 'text size').replace(/[a-z]+/g, w => ALSO[w] || w)).filter(w => !/^(lamp|please|help|want|need|know|work|tell)$/.test(w)); if (!ws.length) return [];
  const rare = w => Math.log(1 + LINES.length / (1 + LINES.filter(l => l.ws.has(w)).length)), all = ws.reduce((t, w) => t + rare(w), 0);
  const l = LINES.map(x => ({ x, n: ws.reduce((t, w) => t + (x.ws.has(w) ? rare(w) * (x.head.has(w) ? 1.5 : 1) : 0), 0) / all })).filter(r => r.n >= .5 && (ws.length > 1 || r.x.head.has(ws[0]))).sort((a, b) => b.n - a.n || a.x.text.length - b.x.text.length);
  return l.filter(r => r.n >= l[0].n * .85).slice(0, n).map(r => ({ title: r.x.title, text: r.x.text.slice(0, 700) }));
}
const ACTION = /https?:\/\/|\b(add|put|make|create|find|search|move|remove|delete|clear|transpose|change|set|send|play|import|write|draw|design|arrange|reorder|swap|list|rename|save|fix|black|next|previous|go|show|open|generate|build|load|yes|ok|okay)\b/i;
const wantsTools = text => !text || text.length < 25 || ACTION.test(text);   // a plain how-to question needs no tools, and tool definitions are about 3,000 tokens
const lastText = contents => { for (let i = contents.length - 1; i >= 0; i--) { const t = (contents[i].parts || []).filter(p => p.text).map(p => p.text).join(' '); if (contents[i].role === 'user' && t) return t; } return ''; };

async function geminiTurn(db, c, contents, asked, mid, ctx) {
  const body = { systemInstruction: { parts: [{ text: RULES + guideFor(asked) + (ctx ? '\nRight now: ' + ctx : '') }] }, contents, ...(mid || wantsTools(asked) ? { tools: [{ functionDeclarations: declarations(c.live) }] } : {}), generationConfig: { temperature: 0.4 } };
  const t0 = Date.now(), r = await generate(db, c, body);
  if (r.exhausted) return { error: r.exhausted };
  if (r.err) return { error: friendly(0, null, r.err) };
  if (r.status !== 200) return { error: friendly(r.status, r.json) };
  const cand = (r.json.candidates || [])[0];
  if (!cand || !cand.content || !(cand.content.parts || []).length) {
    const why = (r.json.promptFeedback && r.json.promptFeedback.blockReason) || (cand && cand.finishReason) || 'no answer';
    return { content: { role: 'model', parts: [{ text: /SAFETY|BLOCK/i.test(why) ? 'Google’s safety filter stopped that answer. Try rewording it.' : 'I could not produce an answer (' + why + '). Try asking again.' }] }, note: r.note, model: r.model };
  }
  return { content: { ...cand.content, role: 'model' }, note: r.note, ms: Date.now() - t0, model: r.model };   // content is sent back untouched on the next turn: Gemini 3 needs its thought signatures returned exactly
}

async function chat(db, b) {
  const c = cfg(db); if (!c.key) return { error: 'Add a free Gemini key first: Settings, AI.' };
  let contents = Array.isArray(b.contents) ? b.contents.slice(-60) : [];
  while (contents.length && !(contents[0].role === 'user' && (contents[0].parts || []).some(p => p.text))) contents.shift();   // history must start at a person's words
  if (!contents.length) return { error: 'Nothing to send.' };
  const last = contents[contents.length - 1], mid = last.role === 'user' && (last.parts || []).some(p => p.functionResponse);
  return geminiTurn(db, c, contents, lastText(contents), mid, String(b.ctx || '').slice(0, 600));
}
// one question and its answer, without tools or the guide (used by translate.js)
async function say(db, { system, text }) {
  const r = await generate(db, cfg(db), { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { temperature: 0.7 } });
  if (r.exhausted) return { error: r.exhausted }; if (r.err) return { error: friendly(0, null, r.err) }; if (r.status !== 200) return { error: friendly(r.status, r.json) };
  const cand = (r.json.candidates || [])[0], out = ((cand && cand.content && cand.content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
  return out ? { text: out, by: 'Gemini' } : { error: 'Gemini gave no answer. Try again.' };
}
const usage = db => ({ ...q.snapshot(db), model: cfg(db).model, suggested: q.suggest(cfg(db).models) });

module.exports = { help, usage, resetUsage: db => q.reset(db), groundedSearch, pagesFor, addSong, guideFor, wantsTools, friendly, cfg, publicCfg, save, models, chat, say, runTool, declarations, DEFAULT_MODEL };
