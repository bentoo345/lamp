// The in-app assistant (v0.14): talks to Google's Gemini API from this computer. The key lives in LAMP's own database, never in the repository.
// The browser page (public/assistant.js) runs the conversation; this file builds each request, keeps the key out of the page, and runs the tools that live on the server.
const https = require('https'), fs = require('fs'), path = require('path'), mcp = require('./mcp.js');

const HOST = 'generativelanguage.googleapis.com', DEFAULT_MODEL = 'gemini-flash-latest';   // an alias Google keeps pointing at the current Flash model; the model list in Settings lets Ben pick another
// IPv4 only: Node's default fetch failed on some networks before (v0.8.4)
const TEST = process.env.LAMP_GEMINI_URL ? new URL(process.env.LAMP_GEMINI_URL) : null;   // only the tests set this (a stand-in Google on this machine)
function call(method, p, key, body) {
  return new Promise((ok, no) => {
    const data = body ? JSON.stringify(body) : null;
    const r = (TEST ? require('http') : https).request({ host: TEST ? TEST.hostname : HOST, ...(TEST ? { port: TEST.port } : { family: 4 }), path: p, method, timeout: 60000, headers: { 'x-goog-api-key': key, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) } }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} ok({ status: res.statusCode, json: j }); });
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    r.on('error', no); if (data) r.write(data); r.end();
  });
}
// a sentence a worship leader can act on
function friendly(status, j, e) {
  if (e) return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|ENETUNREACH|EHOSTUNREACH/.test(e.code || '') ? 'Could not reach Google. The assistant needs this Mac to be online (an offline hotspot for phones is fine, but the assistant will not work on it).' : 'Could not reach Google: ' + (e.code || e.message);
  const m = (j && j.error && j.error.message) || '';
  if (status === 400 && /API key/i.test(m)) return 'Google did not accept the key. Paste it again in Settings, AI.';
  if (status === 401 || status === 403) return 'Google refused the request (' + (m || status) + '). Check the key in Settings, AI, and that it is allowed in your country.';
  if (status === 404) return 'That model is not available to this key. Press Test in Settings, AI and pick one from the list.';
  if (status === 429) return 'The free limit is used up for the moment. Wait a minute and try again, or pick another model in Settings, AI.';
  if (status >= 500) return 'Google is busy right now. Try again in a moment.';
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
    const { status, json } = await call('GET', '/v1beta/models?pageSize=200', c.key);
    if (status !== 200) return { error: friendly(status, json) };
    const ids = (json.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name).replace(/^models\//, ''))
      .filter(n => /^gemini/.test(n) && !/image|tts|live|audio|embed|robot|computer|imagen|veo|thinking-exp/i.test(n));
    ids.sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || (/lite/.test(b) - /lite/.test(a)) || a.localeCompare(b));
    return { models: ids, model: c.model };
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
function declarations(live) {
  const t = mcp.TOOLS.filter(x => live || !LIVE_TOOLS.has(x.name)).map(x => {
    let props = x.schema;
    if (!live && x.name === 'lamp_bible') { props = { ...props }; delete props.show; }
    const keys = Object.keys(props);
    return { name: x.name, description: x.description, ...(keys.length ? { parameters: { type: 'object', properties: props, ...(x.req ? { required: x.req } : {}) } } : {}) };
  });
  return [...t, ...CLIENT_TOOLS];
}
async function runTool(db, base, name, args, live) {
  const t = mcp.TOOLS.find(x => x.name === name);
  if (!t) return { error: 'Unknown tool ' + name };
  if (!live && LIVE_TOOLS.has(name)) return { error: 'Changing what is on the screens is switched off for the assistant (Settings, AI).' };
  if (!live && name === 'lamp_bible') args = { ...args, show: false };
  mcp.use(base, 'chat');
  try { return { result: await t.run(args || {}) }; } catch (e) { return { error: String(e.message || e) }; }
}

// ---- what the model is told
function guide() {
  try { const r = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8'); const i = r.indexOf('## For developers'); return r.slice(r.indexOf('## Features'), i > 0 ? i : undefined).replace(/!\[[^\]]*\]\([^)]*\)/g, ''); }
  catch { return 'LAMP shows songs (with chords on musicians\' phones), Bible passages, presentations, backgrounds and videos on the projector. Left rail: Songs, Service, Bible, Presentations, Backgrounds, Media, Settings. Click a song to preview it, double-click to send it live. The Service tab is the order of the service.'; }
}
const RULES = `You are the helper built into LAMP, worship presentation software on the operator's Mac. You help people learn the app and, when asked, do jobs in it for them.
How to behave:
- Answer questions about using LAMP from the USER GUIDE below. If the guide does not say, say you are not sure; never invent buttons or features. Point to where things are (the left rail, Settings, right-click menus).
- Be brief and plain: short paragraphs or a few numbered steps. British spelling. No headings.
- Use tools only when the operator asks you to do something. Looking things up (search, read a song, read the service) is fine; changing things only on request. After acting, say what you did in one short sentence.
- Songs: find them with lamp_search_songs before adding to the service. Only save lyrics the operator gives you; do not write out copyrighted lyrics from memory. Chords go in [brackets] before the syllable, section headings as {c: Verse 1}, a blank line starts a new slide.
- Slide and service positions start at 1.
- Backgrounds: you cannot make photographs. You can design abstract backgrounds (gradients, soft light, shapes, textures) as SVG with make_background; offer that when asked for a background, and keep text out of them.
- If a tool is refused or fails, say why in plain words and suggest the next step.
USER GUIDE (the app's README):
`;
const system = (ctx) => RULES + guide() + (ctx ? '\nRight now: ' + ctx : '');

async function chat(db, b) {
  const c = cfg(db); if (!c.key) return { error: 'Add your Gemini key first: Settings, AI.' };
  let contents = Array.isArray(b.contents) ? b.contents.slice(-60) : [];
  while (contents.length && !(contents[0].role === 'user' && (contents[0].parts || []).some(p => p.text))) contents.shift();   // history must start at a person's words
  if (!contents.length) return { error: 'Nothing to send.' };
  const body = { systemInstruction: { parts: [{ text: system(String(b.ctx || '').slice(0, 600)) }] }, contents, tools: [{ functionDeclarations: declarations(c.live) }], generationConfig: { temperature: 0.4 } };
  try {
    const { status, json } = await call('POST', `/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, c.key, body);
    if (status !== 200) return { error: friendly(status, json) };
    const cand = (json.candidates || [])[0];
    if (!cand || !cand.content || !(cand.content.parts || []).length) {
      const why = (json.promptFeedback && json.promptFeedback.blockReason) || (cand && cand.finishReason) || 'no answer';
      return { content: { role: 'model', parts: [{ text: /SAFETY|BLOCK/i.test(why) ? 'Google’s safety filter stopped that answer. Try rewording it.' : 'I could not produce an answer (' + why + '). Try asking again.' }] } };
    }
    return { content: { ...cand.content, role: 'model' } };   // sent back untouched on the next turn: Gemini 3 needs its thought signatures returned exactly
  } catch (e) { return { error: friendly(0, null, e) }; }
}

module.exports = { cfg, publicCfg, save, models, chat, runTool, declarations, DEFAULT_MODEL };
