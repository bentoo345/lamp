// Local model (v0.17): runs the assistant on this Mac through Ollama (ollama.com). No usage limits, no account, works with no internet.
// The chat page keeps its conversation in Gemini's format; this file converts it to Ollama's, and the answer back, so the page does not change.
const http = require('http'), https = require('https'), os = require('os'), { execFile } = require('child_process');

const DEF = { prefer: 'gemini', url: 'http://127.0.0.1:11434', model: '' };
const cfg = db => ({ ...DEF, ...db.setGet('llm', {}) });
function save(db, b) {
  const c = cfg(db);
  if (b.prefer === 'gemini' || b.prefer === 'local') c.prefer = b.prefer;
  if (typeof b.model === 'string' && /^[\w.:\/\-]{0,120}$/.test(b.model)) c.model = b.model.trim();
  if (typeof b.url === 'string') { try { const u = new URL(b.url.trim() || DEF.url); if (/^https?:$/.test(u.protocol)) c.url = u.origin; } catch (e) {} }
  db.setSet('llm', c); return c;
}

// plain http(s) to Ollama (normally on this Mac, port 11434)
function req(base, method, p, body, ms = 15000) {
  return new Promise((ok, no) => {
    const u = new URL(p, base), data = body ? JSON.stringify(body) : null;
    const r = (u.protocol === 'https:' ? https : http).request(u, { method, timeout: ms, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch (e) {} ok({ status: res.statusCode, json: j, text: b }); });
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }))); r.on('error', no); if (data) r.write(data); r.end();
  });
}

// ---- this Mac, and which model suits it. Bigger models are slower and can make the Mac struggle, so the suggestions are modest.
function hardware() {
  const gb = Math.round(os.totalmem() / 2 ** 30), chip = (os.cpus()[0] || {}).model || '';
  return { gb, chip, recommended: gb >= 12 ? 'qwen3:8b' : 'qwen3:4b', also: gb >= 12 ? ['llama3.1:8b', 'qwen3.5:9b'] : ['llama3.2:3b'] };
}
async function status(db) {
  const c = cfg(db), hw = hardware();
  try {
    const v = await req(c.url, 'GET', '/api/version', null, 2500), t = await req(c.url, 'GET', '/api/tags', null, 5000);
    let loaded = []; try { loaded = ((await req(c.url, 'GET', '/api/ps', null, 3000)).json.models || []).map(m => m.name); } catch (e) {}
    return { running: true, version: v.json.version || '', models: (t.json.models || []).map(m => ({ name: m.name, gb: Math.round(m.size / 1e8) / 10 })), loaded, hw };
  } catch (e) { return { running: false, why: e.code || e.message, hw }; }
}
function start() {   // open the Ollama app (macOS)
  return new Promise(ok => { if (process.platform !== 'darwin') {
    const c = require('child_process').spawn('ollama', ['serve'], { detached: true, stdio: 'ignore', windowsHide: true });
    c.once('error', () => ok({ error: 'Ollama is not installed. Download it from ollama.com first.' }));
    return c.once('spawn', () => { c.unref(); ok({ ok: true }); });
  } execFile('open', ['-a', 'Ollama'], e => ok(e ? { error: 'Ollama is not installed in Applications. Download it from ollama.com first.' } : { ok: true })); });
}

// ---- downloading a model (several GB): runs in the background, the page polls
let PULL = { model: '', status: '', completed: 0, total: 0, done: true, error: '' };
function pull(db, model) {
  if (!PULL.done) return PULL;
  if (!/^[\w.:\/\-]{1,120}$/.test(model || '')) return { ...PULL, error: 'That is not a model name.' };
  const c = cfg(db); PULL = { model, status: 'starting', completed: 0, total: 0, done: false, error: '' };
  const u = new URL('/api/pull', c.url), data = JSON.stringify({ model, stream: true });
  const r = (u.protocol === 'https:' ? https : http).request(u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
    let buf = '';
    res.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; try { const j = JSON.parse(l); if (j.error) PULL.error = String(j.error); else { PULL.status = j.status || PULL.status; if (j.total) { PULL.total = j.total; PULL.completed = j.completed || 0; } } } catch (e) {} } });
    res.on('end', () => { PULL.done = true; if (!PULL.error && /success/.test(PULL.status)) { try { const s = cfg(db); if (!s.model) save(db, { model }); } catch (e) {} } });
  });
  r.on('error', e => { PULL.done = true; PULL.error = e.code === 'ECONNREFUSED' ? 'Ollama is not running. Press Start Ollama first.' : String(e.message || e); }); r.write(data); r.end();
  return PULL;
}
const pullStatus = () => PULL;

// ---- Gemini-format conversation -> Ollama messages
const compact = o => { const s = JSON.stringify(o); return s.length > 6000 ? s.slice(0, 6000) + ' …(shortened)' : s; };
function toMessages(system, contents) {
  const out = [{ role: 'system', content: system }];
  for (const c of contents) {
    const parts = c.parts || [], text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('\n');
    if (c.role === 'model') {
      const calls = parts.filter(p => p.functionCall).map(p => ({ function: { name: p.functionCall.name, arguments: p.functionCall.args || {} } }));
      out.push({ role: 'assistant', content: text, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      const res = parts.filter(p => p.functionResponse);
      if (res.length) for (const p of res) out.push({ role: 'tool', tool_name: p.functionResponse.name, content: compact(p.functionResponse.response) });
      if (text) out.push({ role: 'user', content: text });
    }
  }
  return out;
}
const toTools = decls => decls.map(d => ({ type: 'function', function: { name: d.name, description: d.description, parameters: d.parameters || { type: 'object', properties: {} } } }));

// small models sometimes write the tool call as JSON in their reply instead of using the tool feature: accept that too
function jsonCalls(text, names) {
  const found = [], tries = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => m[1]); tries.push(text);
  for (const t of tries) {
    for (let i = t.indexOf('{'); i >= 0 && i < t.length; i = t.indexOf('{', i + 1)) {
      let depth = 0, j = i; for (; j < t.length; j++) { if (t[j] === '{') depth++; else if (t[j] === '}' && --depth === 0) break; }
      if (j >= t.length) break;
      try { const o = JSON.parse(t.slice(i, j + 1)), name = o.name || o.tool || (o.function && o.function.name), args = o.arguments || o.parameters || o.args || (o.function && o.function.arguments) || {}; if (names.has(name)) found.push({ name, args: typeof args === 'string' ? JSON.parse(args) : args }); } catch (e) {}
    }
    if (found.length) break;
  }
  return found;
}
function toContent(msg, names) {
  const parts = []; let text = String(msg.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const calls = (msg.tool_calls || []).map(t => ({ name: t.function && t.function.name, args: (typeof (t.function && t.function.arguments) === 'string' ? (() => { try { return JSON.parse(t.function.arguments); } catch (e) { return {}; } })() : (t.function && t.function.arguments)) || {} })).filter(t => t.name);
  if (!calls.length && text) { const j = jsonCalls(text, names); if (j.length) { calls.push(...j); text = ''; } }
  if (text) parts.push({ text });
  for (const c of calls) parts.push({ functionCall: { name: c.name, args: c.args } });
  return { role: 'model', parts: parts.length ? parts : [{ text: '(The local model gave no answer. Try asking again.)' }] };
}

function friendly(e, c) {
  if (e && /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ECONNRESET/.test(e.code || '')) return 'Ollama is not running on ' + c.url + '. Open the Ollama app (Settings, AI has a Start Ollama button).';
  if (e && /timeout|ETIMEDOUT/.test(e.code || e.message || '')) return 'The local model took too long to answer. It may still be loading, or the Mac is busy: try again in a minute, or pick a smaller model.';
  return 'Could not reach the local model: ' + ((e && (e.code || e.message)) || 'unknown');
}
// one conversation turn on the local model. Returns {content, model, ms, note} or {error}
function apple(system, contents, decls) {
  const msgs = toMessages(system.slice(0, 5000), contents.slice(-4)).map(m => `${m.role}: ${m.content || ''}`).join('\n\n');
  const tools = decls.length ? '\n\nTo act, reply with only JSON {"name": tool, "arguments": {...}}. Tools: ' + decls.map(d => d.name).join(', ') : '';
  return new Promise(ok => require('child_process').execFile('/usr/bin/fm', ['respond', '--model', 'system', '--no-stream', (msgs + tools).slice(-9000)], { timeout: 90000 },
    (e, out) => ok(e ? { error: 'Apple’s model did not answer. It needs macOS 27, Apple Intelligence turned on, and "sudo fm license" run once in Terminal.' }
      : { content: toContent({ content: out.trim() }, new Set(decls.map(d => d.name))), model: 'Apple on-device' })));
}
async function turn(db, { system, contents, decls }) {
  const c = cfg(db);
  if (c.model === 'apple') return apple(system, contents, decls);
  if (!c.model) return { error: 'No local model chosen yet (Settings, AI).' };
  const names = new Set(decls.map(d => d.name)), t0 = Date.now();
  let body = { model: c.model, messages: toMessages(system, contents), stream: false, think: false, keep_alive: '30m', options: { num_ctx: 8192, temperature: 0.3 }, ...(decls.length ? { tools: toTools(decls) } : {}) }, note = '';
  for (let pass = 0; pass < 3; pass++) {
    let r; try { r = await req(c.url, 'POST', '/api/chat', body, 240000); } catch (e) { return { error: friendly(e, c) }; }
    const msg = String((r.json && r.json.error) || '');
    if (r.status === 404 || /not found/i.test(msg)) return { error: 'The model "' + c.model + '" is not downloaded yet. Use the Download button in Settings, AI.' };
    if (r.status === 400 && /think/i.test(msg) && 'think' in body) { delete body.think; continue; }   // this model has no thinking mode
    if (r.status === 400 && /tool/i.test(msg) && body.tools) { delete body.tools; note = 'This model cannot use tools, so it can only answer questions. For jobs pick qwen3:8b or llama3.1:8b.'; continue; }
    if (r.status !== 200) return { error: 'The local model answered with an error: ' + (msg || r.status) };
    return { content: toContent(r.json.message || {}, names), model: c.model, ms: Date.now() - t0, note };
  }
  return { error: 'The local model did not accept the request.' };
}
module.exports = { cfg, save, status, start, pull, pullStatus, hardware, turn, toMessages, toContent, jsonCalls };
