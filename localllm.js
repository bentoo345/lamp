// Apple's on-device model (macOS 27, /usr/bin/fm). The chat page keeps its history in Gemini's format.
const DEF = { prefer: 'gemini', model: '' };
const cfg = db => { const c = { ...DEF, ...db.setGet('llm', {}) }; return { prefer: c.prefer, model: c.model === 'apple' ? 'apple' : '' }; };
function save(db, b) {
  const c = cfg(db);
  if (b.prefer === 'gemini' || b.prefer === 'local') c.prefer = b.prefer;
  if (typeof b.model === 'string') c.model = b.model === 'apple' ? 'apple' : '';
  db.setSet('llm', c); return c;
}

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

// one conversation turn on the local model. Returns {content, model, ms, note} or {error}
// Apple's small model cannot be trusted to use tools, so LAMP reads "add <song> by <artist> in G" itself
const ADD = /\badd\s+(?:the\s+song\s+)?(.+?)(?:\s+by\s+(.+?))?(?:\s+in\s+(?:the\s+key\s+of\s+)?([A-G][#b]?m?))?\s*(?:[?.!,]|$)/i;
async function turn(db, { system, contents, decls }) {
  const parts = contents[contents.length - 1]?.parts || [];
  const done = parts.find(p => p.functionResponse?.name === 'web_add_song');
  if (done) { const r = done.functionResponse.response || {}, err = r.error || r.result?.error;
    return { content: { role: 'model', parts: [{ text: err ? 'The song was not added: ' + err : 'The song has been added to Songs. Please check the words and chords.' }] }, model: 'Apple on-device' }; }
  const text = parts.map(p => p.text || '').join(' '), m = ADD.exec(text);
  if (m && decls.some(d => d.name === 'web_add_song') && !/\b(service|order|slide|verse|chorus)\b/i.test(m[1])) {
    const args = { title: m[1].trim(), ...(m[2] && { artist: m[2].trim() }), ...(m[3] && { key: m[3] }) };
    return { content: toContent({ tool_calls: [{ function: { name: 'web_add_song', arguments: args } }] }, new Set(['web_add_song'])), model: 'Apple on-device' };
  }
  const prompt = 'You are the helper inside LAMP, a worship presentation app. Answer briefly in plain words. You cannot change anything in LAMP and must never say that you have.\n\n'
    + contents.slice(-4).flatMap(c => (c.parts || []).filter(p => p.text).map(p => (c.role === 'model' ? 'Assistant: ' : 'User: ') + p.text)).join('\n');
  return new Promise(ok => require('child_process').execFile('/usr/bin/fm', ['respond', '--model', 'system', '--no-stream', prompt.slice(-8000)], { timeout: 90000 },
    (e, out) => ok(e ? { error: 'Apple’s model did not answer. It needs macOS 27, Apple Intelligence turned on, and "sudo fm license" run once in Terminal.' }
      : { content: { role: 'model', parts: [{ text: out.trim() }] }, model: 'Apple on-device' })));
}
const status = async () => ({ available: process.platform === 'darwin' && require('fs').existsSync('/usr/bin/fm') });
module.exports = { cfg, save, status, turn, toMessages, toContent, jsonCalls };
