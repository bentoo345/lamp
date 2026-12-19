// The in-app assistant (v0.14): talks to Google's Gemini API from this computer. The key lives in LAMP's own database, never in the repository.
// The browser page (public/assistant.js) runs the conversation; this file builds each request, keeps the key out of the page, and runs the tools that live on the server.
const https = require('https'), fs = require('fs'), path = require('path'), mcp = require('./mcp.js'), web = require('./webimport.js');

const HOST = 'generativelanguage.googleapis.com', DEFAULT_MODEL = 'gemini-flash-latest', LITE = 'gemini-flash-lite-latest';   // aliases Google keeps pointing at the current models; Settings lets Ben pick another
let electronNet; try { electronNet = require('electron').net; } catch (e) {}   // honours the Mac's proxy, VPN and certificates, which plain Node does not (same lesson as canva.js)
const TEST = process.env.LAMP_GEMINI_URL ? new URL(process.env.LAMP_GEMINI_URL) : null;   // only the tests set this (a stand-in Google on this machine)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const why = e => (e && ((e.cause && (e.cause.code || e.cause.message)) || e.code || e.message)) || 'unknown';

// last resort: plain https over IPv4 (Node's default fetch failed on some networks in v0.8.4)
function viaHttps(method, p, key, data, ms) {
  return new Promise((ok, no) => {
    const r = (TEST ? require('http') : https).request({ host: TEST ? TEST.hostname : HOST, ...(TEST ? { port: TEST.port } : { family: 4 }), path: p, method, timeout: ms, headers: { 'x-goog-api-key': key, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) } }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} ok({ status: res.statusCode, json: j }); });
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

const cfg = db => ({ key: '', model: DEFAULT_MODEL, live: false, ...db.setGet('gemini', {}) });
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
    return { models: ids, model: c.model, ms: Date.now() - t0 };
  } catch (e) { return { error: friendly(0, null, e) }; }
}

// ---- tools. Server-side ones are mcp.js's; the page runs the service and background ones because the service order lives in the page.
const LIVE_TOOLS = new Set(['lamp_go_live', 'lamp_slide', 'lamp_display', 'lamp_video']);   // change what the congregation sees
const CLIENT_TOOLS = [
  { name: 'service_get', description: 'Read the service order (the list of items for this service) and which item is current.' },
  { name: 'service_add', description: 'Add a song, presentation or media item to the service order, at the end or at a position (1 = first).', parameters: { type: 'object', properties: { type: { type: 'string', enum: ['song', 'presentation', 'media'] }, id: { type: 'number', description: 'Id from lamp_search_songs or lamp_list' }, position: { type: 'number', description: 'Where to put it, 1 = first. Leave out for the end.' } }, required: ['type', 'id'] } },
  { name: 'service_move', description: 'Move an item in the service order from one position to another (positions start at 1).', parameters: { type: 'object', properties: { from: { type: 'number' }, to: { type: 'number' } }, required: ['from', 'to'] } },
  { name: 'service_remove', description: 'Remove an item from the service order (it stays in the library).', parameters: { type: 'object', properties: { position: { type: 'number', description: 'Starts at 1' } }, required: ['position'] } },
  { name: 'service_clear', description: 'Empty the whole service order. The operator is asked to confirm.' },
  { name: 'make_background', description: 'Design a new background picture and add it to the Backgrounds tab. You write it as SVG: viewBox="0 0 1920 1080", gradients, soft shapes, light rays, subtle patterns. No text. Use shapes, gradients and attributes only: no <style>, <use>, <a>, <image>, scripts, links or fonts. Keep it dark or mid-tone enough that white words stay readable.', parameters: { type: 'object', properties: { name: { type: 'string', description: 'Short name' }, svg: { type: 'string', description: 'The complete <svg>...</svg> markup' } }, required: ['name', 'svg'] } },
];
const WEB_TOOLS = [
  { name: 'web_find_song', description: 'Search the web for pages that show the chords and lyrics of a song. Returns a short list of pages (site and url). Use this when a song the operator wants is not in the library.', parameters: { type: 'object', properties: { title: { type: 'string', description: 'Song title' }, artist: { type: 'string', description: 'Artist or band, if known' } }, required: ['title'] } },
  { name: 'web_import_song', description: 'Read one web page from web_find_song (or a link the operator gave) and save the chord chart or lyrics on it as a NEW song in the library. LAMP reads and converts the page itself; you never type the lyrics. Reports the first lines so you can check it is the right song. Does not overwrite an existing song.', parameters: { type: 'object', properties: { url: { type: 'string', description: 'Page address from web_find_song' }, title: { type: 'string', description: 'Song title as the operator asked for it' }, artist: { type: 'string', description: 'Artist, if known' }, key: { type: 'string', description: 'ONLY the key the operator asked for, e.g. E. LAMP works out the key the chart is written in and moves the chords to this key. Leave out if they did not ask for a key.' } }, required: ['url', 'title'] } },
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
async function findSong(db, a) {   // Google Search through the same Gemini key. A separate request: Gemini does not allow search together with function calling. Only the page links are used.
  const c = cfg(db), title = String(a.title || '').trim().slice(0, 120); if (!c.key) return { error: 'No Gemini key.' }; if (!title) return { error: 'Give the song title.' };
  const body = { contents: [{ role: 'user', parts: [{ text: `Find web pages that show the chords and lyrics (or at least the lyrics) of the song "${title}"${a.artist ? ' by ' + String(a.artist).slice(0, 80) : ''}. Prefer pages where the chords are written above the words.` }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 1 } };
  const r = await generate(c, body);
  if (r.err) return { error: friendly(0, null, r.err) };
  if (r.status !== 200) return { error: [400, 403, 429].includes(r.status) ? 'Web search is not available on this key right now (' + (((r.json || {}).error || {}).message || r.status) + '). The operator can paste a link to the song instead.' : friendly(r.status, r.json) };
  const gm = (((r.json.candidates || [])[0]) || {}).groundingMetadata || {}, seen = new Set(), pages = [];
  for (const ch of gm.groundingChunks || []) { const w = ch.web; if (!w || !w.uri || seen.has(w.uri) || /youtube|youtu\.be|spotify|apple\.com|amazon|facebook|instagram|tiktok|pinterest|wikipedia/i.test((w.title || '') + w.uri)) continue; seen.add(w.uri); pages.push({ n: pages.length + 1, site: w.title || 'web page', url: w.uri }); if (pages.length >= 6) break; }
  return pages.length ? { result: { pages } } : { error: 'The web search found no usable pages. Try the exact title and artist, or ask the operator to paste a link.' };
}
async function runTool(db, base, name, args, live) {
  if (name === 'web_find_song') return findSong(db, args || {});
  if (name === 'web_import_song') return web.importSong(base, args || {});
  const t = mcp.TOOLS.find(x => x.name === name);
  if (!t) return { error: 'Unknown tool ' + name };
  if (!live && LIVE_TOOLS.has(name)) return { error: 'Changing what is on the screens is switched off for the assistant (Settings, AI).' };
  if (!live && name === 'lamp_bible') args = { ...args, show: false };
  mcp.use(base, 'chat');
  try { return { result: await t.run(args || {}) }; } catch (e) { return { error: String(e.message || e) }; }
}

// ---- what the model is told
function guide() {
  try { const r = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8'), i = r.indexOf('## For developers');
    return r.slice(r.indexOf('## Features'), i > 0 ? i : undefined).split(/\n(?=## )/).filter(s => !/^## (Requirements|Install and run|Updating|Your data|AI assistants)/.test(s)).join('\n').replace(/!\[[^\]]*\]\([^)]*\)/g, ''); }
  catch { return 'LAMP shows songs (with chords on musicians\' phones), Bible passages, presentations, backgrounds and videos on the projector. Left rail: Songs, Service, Bible, Presentations, Backgrounds, Media, Settings. Click a song to preview it, double-click to send it live. The Service tab is the order of the service.'; }
}
const RULES = `You are the helper built into LAMP, worship presentation software on the operator's Mac. You help people learn the app and, when asked, do jobs in it for them.
How to behave:
- Answer questions about using LAMP from the USER GUIDE below. If the guide does not say, say you are not sure; never invent buttons or features. Point to where things are (the left rail, Settings, right-click menus).
- Be brief and plain: short paragraphs or a few numbered steps. British spelling. No headings.
- Use tools only when the operator asks you to do something. Looking things up (search, read a song, read the service) is fine; changing things only on request. After acting, say what you did in one short sentence.
- Songs: find them with lamp_search_songs before adding to the service. Never type out song lyrics from memory. When a song the operator wants is not in the library, use web_find_song, then web_import_song on the best page (prefer pages with chords, try at most three pages), then add it to the service if they asked. Say which website it came from, say its first line so they can check it is the right song, and ask them to open it and check the words and chords. Mention once per chat that most songs are copyrighted and should be covered by the church's licence (for example CCLI); public-domain hymns are fine. One song per request: do not bulk-copy a catalogue. Only save lyrics yourself when the operator typed or pasted them. Keys: a song's key label must match its chords. If the operator asks for a key, pass it as the key field of web_import_song (LAMP moves the chords) or use lamp_transpose_song for a song already in the library; never change a key label with lamp_save_song, and if the result says the chart was moved, tell them so. Chords go in [brackets] before the syllable, section headings as {c: Verse 1}, a blank line starts a new slide.
- Slide and service positions start at 1.
- Backgrounds: you cannot make photographs. You can design abstract backgrounds (gradients, soft light, shapes, textures) as SVG with make_background; offer that when asked for a background, and keep text out of them.
- If a tool is refused or fails, say why in plain words and suggest the next step.
USER GUIDE (the app's README):
`;
const system = (ctx) => RULES + guide() + (ctx ? '\nRight now: ' + ctx : '');

// Gemini 3 models think before answering, which is slow for a helper like this: ask for low thinking. Older models use a budget instead, and some reject both; remember what each model accepts.
const think = {};
async function attempt(model, key, body) {
  for (let m = think[model] || 0; m < 3; m++) {
    const gc = { ...body.generationConfig, ...(m === 0 ? { thinkingConfig: { thinkingLevel: 'low' } } : m === 1 ? { thinkingConfig: { thinkingBudget: 0 } } : {}) };
    let r; try { r = await call('POST', `/v1beta/models/${encodeURIComponent(model)}:generateContent`, key, { ...body, generationConfig: gc }); } catch (e) { return { err: e }; }
    if (r.status === 400 && m < 2 && /think/i.test((r.json.error || {}).message || '')) { think[model] = m + 1; continue; }
    if (r.status === 200) think[model] = m;
    return r;
  }
}
// "busy" (5xx), a dropped connection or the free limit (429) are usually brief: try again, then the lighter Flash-Lite model
async function generate(c, body) {
  const seq = c.model === LITE ? [c.model, c.model, c.model] : [c.model, c.model, LITE]; let last;
  for (let i = 0; i < seq.length; i++) {
    const r = await attempt(seq[i], c.key, body); last = r;
    if (r.status === 200) return { ...r, note: seq[i] !== c.model ? 'Google was busy, so this answer came from ' + seq[i] + '.' : '' };
    if (!(r.err || r.status >= 500 || r.status === 429)) return r;   // a real problem (key, model, request): retrying will not help
    if (r.status === 429) while (i + 1 < seq.length && seq[i + 1] === seq[i]) i++;   // the limit is per model: go straight to the next one
    if (r.status !== 429 && i < seq.length - 1) await sleep(1200 * (i + 1));
  }
  return last;
}

async function chat(db, b) {
  const c = cfg(db); if (!c.key) return { error: 'Add your Gemini key first: Settings, AI.' };
  let contents = Array.isArray(b.contents) ? b.contents.slice(-60) : [];
  while (contents.length && !(contents[0].role === 'user' && (contents[0].parts || []).some(p => p.text))) contents.shift();   // history must start at a person's words
  if (!contents.length) return { error: 'Nothing to send.' };
  const body = { systemInstruction: { parts: [{ text: system(String(b.ctx || '').slice(0, 600)) }] }, contents, tools: [{ functionDeclarations: declarations(c.live) }], generationConfig: { temperature: 0.4 } };
  const t0 = Date.now(), r = await generate(c, body);
  if (r.err) return { error: friendly(0, null, r.err) };
  if (r.status !== 200) return { error: friendly(r.status, r.json) };
  const cand = (r.json.candidates || [])[0];
  if (!cand || !cand.content || !(cand.content.parts || []).length) {
    const why = (r.json.promptFeedback && r.json.promptFeedback.blockReason) || (cand && cand.finishReason) || 'no answer';
    return { content: { role: 'model', parts: [{ text: /SAFETY|BLOCK/i.test(why) ? 'Google’s safety filter stopped that answer. Try rewording it.' : 'I could not produce an answer (' + why + '). Try asking again.' }] }, note: r.note };
  }
  return { content: { ...cand.content, role: 'model' }, note: r.note, ms: Date.now() - t0 };   // content is sent back untouched on the next turn: Gemini 3 needs its thought signatures returned exactly
}

module.exports = { findSong, friendly, cfg, publicCfg, save, models, chat, runTool, declarations, DEFAULT_MODEL };
