// Gemini free-tier usage and limits (v0.16).
// Google does not let an app ask how much free allowance is left, and no longer publishes the free limits. So LAMP counts what it sends,
// learns each model's limits from Google's own "too many requests" (429) replies, remembers which models are paused until when,
// and uses that to go straight to a backup model. Limits are per project AND per model, and daily limits reset at midnight Pacific time.
const PT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const pacificDay = (t = Date.now()) => PT.format(new Date(t));
function nextReset(now = Date.now()) {   // the moment the Pacific date next changes
  const day = pacificDay(now); let t = now - (now % 3600000);
  for (let i = 0; i < 27 && pacificDay(t + 3600000) === day; i++) t += 3600000;   // the hour in which it changes...
  for (let i = 0; i < 61 && pacificDay(t) === day; i++) t += 60000;              // ...and the minute
  return t;
}

let DB = null, S = null; const recent = [];   // recent: times of this session's requests, for the "last minute" count
function load(db) {
  DB = db;
  if (!S) { const s = db.setGet('geminiUsage', {}) || {}; S = { day: '', models: {}, limits: {}, paused: {}, last: null, ...s }; }
  const now = Date.now(), d = pacificDay(now);
  if (S.day !== d) { S.day = d; S.models = {}; }
  for (const m of Object.keys(S.paused)) if (S.paused[m].until <= now) delete S.paused[m];
  return S;
}
const save = () => { try { DB.setSet('geminiUsage', S); } catch (e) {} };

// what Google says when it refuses: which limit, its size, how long to wait
function limitInfo(json) {
  const e = (json && json.error) || {}; let retry = 0, viol = null;
  for (const d of e.details || []) {
    const t = String(d['@type'] || '');
    if (/RetryInfo/.test(t)) retry = parseFloat(d.retryDelay) || 0;
    if (/QuotaFailure/.test(t) && !viol) viol = (d.violations || [])[0] || null;
  }
  if (!retry) { const m = /retry in ([\d.]+)\s*s/i.exec(e.message || ''); if (m) retry = +m[1]; }
  const id = (viol && viol.quotaId) || '', kind = /PerDay/i.test(id) ? 'day' : /PerMinute/i.test(id) ? 'minute' : retry >= 600 ? 'day' : 'minute';
  const value = viol && viol.quotaValue !== undefined && viol.quotaValue !== '' ? Number(viol.quotaValue) : null;
  return { retry, kind, value, model: (viol && viol.quotaDimensions && viol.quotaDimensions.model) || '', zero: value === 0 };
}

// every HTTP answer from Google goes through here
function record(db, model, r) {
  load(db); const m = S.models[model] || (S.models[model] = { req: 0, ok: 0, limited: 0, err: 0, tin: 0, tout: 0 });
  m.req++; recent.push(Date.now()); while (recent.length && recent[0] < Date.now() - 60000) recent.shift();
  if (r.status === 200) { m.ok++; const u = (r.json && r.json.usageMetadata) || {}; m.tin += u.promptTokenCount || 0; m.tout += (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0); }
  else if (r.status === 429) {
    m.limited++; const i = limitInfo(r.json), now = Date.now();
    const until = i.zero ? now + 86400000 : i.kind === 'day' ? nextReset(now) : now + Math.max(10, Math.min(i.retry || 60, 600)) * 1000;
    S.paused[model] = { until, kind: i.zero ? 'none' : i.kind };
    const lm = i.model || model; (S.limits[lm] || (S.limits[lm] = {}))[i.kind === 'day' ? 'day' : 'min'] = i.value;
    if (lm !== model && i.value !== null) { /* Google named another model (an alias): both are paused */ S.paused[lm] = S.paused[model]; }
    S.last = { at: now, model, kind: i.kind, zero: i.zero, retry: i.retry };
  } else if (r.status >= 400 && r.status !== 404) m.err++;
  save();
}
const isPaused = (db, model) => { load(db); const p = S.paused[model]; return !!p && p.until > Date.now(); };
function pauseModel(db, model, ms) { load(db); S.paused[model] = { until: Date.now() + ms, kind: 'minute' }; save(); }

// the order to try models in: the chosen one, then the other Flash models (Flash-Lite first, newest first), each has its own free counters
const ver = id => { const m = /gemini-(\d+(?:\.\d+)?)/.exec(id); return m ? parseFloat(m[1]) : 0; };
const ok = id => /flash/i.test(id) && !/image|tts|live|audio|preview|exp|thinking|latest$/i.test(id);
function candidates(primary, known, max = 4) {
  const list = [primary], pool = (known || []).filter(ok).filter(x => x !== primary);
  pool.sort((a, b) => (/lite/i.test(b) - /lite/i.test(a)) || ver(b) - ver(a));
  for (const m of pool) if (list.length < max) list.push(m);
  if (list.length === 1 && !/lite/i.test(primary)) list.push('gemini-flash-lite-latest');   // nothing known yet: at least the usual lighter model
  return list;
}
// the model with the biggest free allowance: the newest Flash-Lite that is not a preview
const suggest = known => (known || []).filter(x => /flash-lite/i.test(x) && ok(x)).sort((a, b) => ver(b) - ver(a))[0] || '';

const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function waitText(until, now = Date.now()) { const s = Math.ceil((until - now) / 1000); return s < 90 ? 'about ' + Math.max(s, 5) + ' seconds' : s < 3600 ? 'about ' + Math.ceil(s / 60) + ' minutes' : 'until ' + clock(until) + ' (when the daily limit resets)'; }
function exhausted(db, cands) {   // the message when every model is paused
  load(db); const ps = cands.map(m => S.paused[m]).filter(Boolean).sort((a, b) => a.until - b.until);
  if (!ps.length) return 'The free limit is used up for the moment. Try again in a minute.';
  return 'Every model I can use is at its free limit right now. The first to come back will be ready in ' + waitText(ps[0].until) + '. Settings, AI, Usage shows the details.';
}

function snapshot(db) {
  load(db); const now = Date.now(), models = {};
  for (const m of new Set([...Object.keys(S.models), ...Object.keys(S.paused), ...Object.keys(S.limits)])) {
    const u = S.models[m] || { req: 0, ok: 0, limited: 0, err: 0, tin: 0, tout: 0 }, p = S.paused[m];
    models[m] = { ...u, limit: S.limits[m] || null, paused: p ? { until: p.until, kind: p.kind } : null };
  }
  recent.splice(0, recent.length - recent.filter(t => t > now - 60000).length);
  return { day: S.day, resetsAt: nextReset(now), lastMinute: recent.length, total: Object.values(S.models).reduce((a, b) => a + b.req, 0), models, last: S.last };
}
function reset(db) { load(db); S.models = {}; S.paused = {}; S.last = null; recent.length = 0; save(); }

module.exports = { pacificDay, nextReset, limitInfo, record, isPaused, pauseModel, candidates, suggest, exhausted, waitText, snapshot, reset, load };
