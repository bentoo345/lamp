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
// Common requests are carried out step by step by LAMP itself, one tool result at a time
const NUMBERS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const THEME = /\badd\s+(?:(\d+|a|one|two|three|four|five|six)\s+)?songs?\s+(?:about|on)\s+(.+?)(?=\s+(?:to|into|in)\b|[?.!,]|$)/i;
const VERSE = /\b(?:add|put)\s+(?:the\s+(?:verse\s+)?)?((?:[1-3]\s?)?[a-z]+(?:\s+of\s+[a-z]+)?\s+\d+\s?:\s?\d+(?:\s?-\s?\d+)?)/i;
const WELCOME = /\b(?:create|make|add)\b.*\bwelcome\b/i;
function plan(text, done, can) {
  const say = t => ({ text: t }), call = (name, args) => ({ calls: [{ name, args }] });
  const last = done[done.length - 1], err = last && last.response?.error, res = last?.response?.result || last?.response || {};
  const theme = THEME.exec(text), verse = VERSE.exec(text), welcome = WELCOME.test(text);
  if (!theme && !verse && !welcome) return null;
  if (!['service_add', 'lamp_create_presentation', 'lamp_search_songs'].every(n => can.has(n))) return null;
  if (err) return say('That did not work: ' + err);
  if (theme) {
    const n = NUMBERS[(theme[1] || '').toLowerCase()] || +theme[1] || 3, about = theme[2].trim();
    if (!last) return call('lamp_search_songs', { theme: about });
    if (last.name === 'lamp_search_songs') {
      const found = (res.songs || []).slice(0, n);
      if (found.length) return { calls: found.map(x => ({ name: 'service_add', args: { type: 'song', id: x.id } })) };
      if (done.length === 1) return call('lamp_search_songs', { query: about });
      return say(`I found no songs about ${about} in your library.`);
    }
    const added = done.filter(d => d.name === 'service_add').length;
    return say(`Added ${added} song${added === 1 ? '' : 's'} about ${about} to the service.` + (added < n ? ' The library had no more that matched.' : ''));
  }
  const toService = /\bservice\b/i.test(text) && !/\b(don'?t|do not|no need)\b[^.]*\bservice\b/i.test(text);
  if (!last) return verse ? call('lamp_bible', { reference: verse[1] })
    : call('lamp_create_presentation', { title: 'Welcome', slides: ['Welcome', 'We are so glad you are here', 'Please find a seat. We will begin shortly.'] });
  if (last.name === 'lamp_bible') return res.text ? call('lamp_create_presentation', { title: `${res.reference} (${res.version})`, slides: [`${res.text}\n\n${res.reference} (${res.version})`] }) : say('I could not find that passage.');
  if (last.name === 'lamp_create_presentation' && toService) return call('service_add', { type: 'presentation', id: res.id });
  return say(last.name === 'service_add' ? 'Done. It is at the end of the service.' : 'Done. The new presentation is in your presentations.');
}
// Apple's small model cannot be trusted to use tools, so LAMP reads "add <song> by <artist> in G" itself
const ADD = /\badd\s+(?:the\s+song\s+)?(.+?)(?:\s+by\s+(.+?))?(?:\s+in\s+(?:the\s+key\s+of\s+)?([A-G][#b]?m?))?\s*(?:[?.!,]|$)/i;
// What happened to a song import, in words
function outcome(response = {}) {
  const r = response.result || response, err = response.error || r.error;
  if (err) return 'The song was not added: ' + err + ' You can paste a chord page link here.';
  return r.added === false ? (r.note || 'Nothing was added.') : 'The song has been added to Songs. Please check the words and chords.';
}
async function turn(db, { system, contents, decls }) {
  const parts = contents[contents.length - 1]?.parts || [];
  let at = contents.length - 1;
  while (at > 0 && !(contents[at].role === 'user' && (contents[at].parts || []).some(p => p.text))) at--;
  const asked = (contents[at]?.parts || []).map(p => p.text || '').join(' ');
  const before = contents.slice(0, at).filter(c => c.role === 'user').flatMap(c => (c.parts || []).map(p => p.text || '')).reverse();
  if (asked.trim().split('\n').length >= 6 && decls.some(d => d.name === 'web_import_song')) {   // a pasted chord chart
    const reply = t => ({ content: { role: 'model', parts: [{ text: t }] }, model: 'Apple on-device' });
    const got = parts.find(p => p.functionResponse?.name === 'web_import_song');
    if (got) return reply(outcome(got.functionResponse.response));
    const named = before.map(t => t.split('\n').length < 6 && ADD.exec(t.replace(/https?:\/\/\S+/g, ''))).find(Boolean);
    if (!named) return reply('First tell me the song, like: add How Great Is Our God in E. Then paste the chart.');
    const args = { title: named[1].trim(), text: asked, ...(named[3] && { key: named[3] }) };
    return { content: toContent({ tool_calls: [{ function: { name: 'web_import_song', arguments: args } }] }, new Set(['web_import_song'])), model: 'Apple on-device' };
  }
  const link = /https?:\/\/[^\s<>"]+/.exec(asked);
  if (link && decls.some(d => d.name === 'web_import_song')) {
    const reply = t => ({ content: { role: 'model', parts: [{ text: t }] }, model: 'Apple on-device' });
    const got = parts.find(p => p.functionResponse?.name === 'web_import_song');
    if (got) {
      const r = got.functionResponse.response || {};
      if (/\(403\)/.test(r.error || r.result?.error || '')) {   // the site turns apps away: let the operator copy it
        require('./platform')(link[0]);
        return reply('That site does not let apps read its pages, so I opened it in your browser. Copy the chart there and paste it here.');
      }
      return reply(outcome(got.functionResponse.response));
    }
    // the song's name may be in this message or an earlier one
    const said = contents.filter(c => c.role === 'user').flatMap(c => (c.parts || []).map(p => p.text || '')).reverse();
    const named = said.map(t => ADD.exec(t.replace(/https?:\/\/\S+/g, ''))).find(Boolean);
    if (!named) return reply('Send the song’s name with the link, like: add How Great Is Our God in E https://…');
    const args = { url: link[0], title: named[1].trim(), ...(named[3] && { key: named[3] }) };
    return { content: toContent({ tool_calls: [{ function: { name: 'web_import_song', arguments: args } }] }, new Set(['web_import_song'])), model: 'Apple on-device' };
  }
  const step = plan(asked, contents.slice(at + 1).flatMap(c => (c.parts || []).map(p => p.functionResponse).filter(Boolean)), new Set(decls.map(d => d.name)));
  if (step) return { content: step.calls ? toContent({ tool_calls: step.calls.map(c => ({ function: { name: c.name, arguments: c.args } })) }, new Set(decls.map(d => d.name)))
    : { role: 'model', parts: [{ text: step.text }] }, model: 'Apple on-device' };
  const done = parts.find(p => p.functionResponse?.name === 'web_add_song');
  const failed = done && (done.functionResponse.response?.error || done.functionResponse.response?.result?.error);
  const wanted = failed && ADD.exec(asked);
  if (wanted) {   // search sites block programs, not people
    require('./platform')('https://www.google.com/search?q=' + encodeURIComponent([wanted[1], wanted[2], 'chords'].filter(Boolean).join(' ')));
    return { content: { role: 'model', parts: [{ text: 'I could not read a chart by myself, so I opened a search in your browser. Open a chord page, copy the chart (or the page’s address) and paste it here. I will add it' + (wanted[3] ? ' in ' + wanted[3] : '') + '.' }] }, model: 'Apple on-device' };
  }
  if (done) return { content: { role: 'model', parts: [{ text: outcome(done.functionResponse.response) }] }, model: 'Apple on-device' };
  const text = parts.map(p => p.text || '').join(' '), m = ADD.exec(text);
  if (!m && /^\s*(?:can you |could you |please )?(add|create|make|put|remove|move|delete)\b/i.test(text))
    return { content: { role: 'model', parts: [{ text: 'With Apple’s model I can add a song from the web, add songs about a theme to the service, add a Bible verse and make a welcome slideshow. For anything else, use Gemini (Settings, AI).' }] }, model: 'Apple on-device' };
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
// one question and its answer (used by translate.js)
const say = ({ system, text }) => new Promise(ok => require('child_process').execFile('/usr/bin/fm', ['respond', '--model', 'system', '--no-stream', '--guardrails', 'permissive-content-transformations', '--instructions', system, text], { timeout: 90000 },
  (e, out) => ok(e || !out.trim() ? { error: 'Apple’s model on this Mac could not do this. Try again, or add a free Gemini key in Settings, AI.' } : { text: out.trim(), by: 'Apple’s model' })));
const status = async () => ({ available: process.platform === 'darwin' && require('fs').existsSync('/usr/bin/fm') });
module.exports = { cfg, save, status, turn, say, toMessages, toContent, jsonCalls };
