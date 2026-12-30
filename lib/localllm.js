// LAMP's own AI: the language model that comes with macOS 26 and later on Apple chips, reached through listener/ai.swift. On unless somebody turns it off; no key, nothing to download, nothing leaves the Mac.
// It reads requests that commands.js could not, helps the song search (meaning.js) and drafts translations. LAMP must work without it: other computers do not have it.
// It never does anything itself: it can only name actions from the list below, and each is a button to press in the chat. It does not answer questions: even with the
// right part of the guide in front of it, it got them wrong (v2.11.0, tried again in v2.15.2), so the guide itself is shown.
const fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
const FILE = process.env.LAMP_AI || [path.join(__dirname, '../../lamp-ai'), path.join(__dirname, '../listener/lamp-ai')].find(f => fs.existsSync(f)) || '';   // packed inside the app
const cfg = db => { const c = { prefer: 'gemini', model: 'apple', ...db.setGet('llm', {}) }; return { prefer: c.prefer, model: c.model === 'apple' ? 'apple' : '' }; };
function save(db, b) {
  const c = cfg(db);
  if (b.prefer === 'gemini' || b.prefer === 'local') c.prefer = b.prefer;
  if (typeof b.model === 'string') c.model = b.model === 'apple' ? 'apple' : '';
  db.setSet('llm', c); return c;
}
// { available, why }: why = 'off' (Apple Intelligence is off), 'getting' (macOS is still fetching the model) or 'old'. A yes is remembered, a no for half a minute
let known = null, knownAt = 0;
const status = () => known && (known.available || Date.now() - knownAt < 30000) ? Promise.resolve(known) : new Promise(ok => {
  const done = s => { known = s; knownAt = Date.now(); ok(s); }; if (process.platform !== 'darwin' && !process.env.LAMP_AI || !FILE) return done({ available: false, why: 'old' });
  execFile(FILE, ['status'], { timeout: 10000 }, (e, out) => { try { const s = JSON.parse(out); done({ available: !!s.available, why: String(s.why || '') }); } catch { done({ available: false, why: 'old' }); } });
});
const ready = async db => !!cfg(db).model && (await status()).available;

// the helper starts with the first question and goes after three quiet minutes. ask({ system, text, shape, max }) -> { out } or { error }
let child = null, n = 0, quiet = null; const waiting = new Map();
function shut() { const c = child; child = null; clearTimeout(quiet); if (c) { try { c.stdin.end(); } catch {} c.kill(); } for (const f of waiting.values()) f({ error: 'failed' }); waiting.clear(); }
function helper() {
  if (child) return child; const c = child = spawn(FILE, [], { stdio: ['pipe', 'pipe', 'ignore'] }); let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
  c.stdout.on('data', d => { const l = (rest + d).split('\n'); rest = l.pop(); for (const x of l) try { const m = JSON.parse(x), f = waiting.get(m.id); if (f) { waiting.delete(m.id); f(m); } } catch {} });
  const gone = () => { if (child === c) shut(); }; c.on('error', gone); c.on('exit', gone); return c;
}
const ask = (q, ms = 90000) => new Promise(ok => {
  if (!FILE) return ok({ error: 'failed' }); const id = ++n, late = setTimeout(() => { if (waiting.has(id)) shut(); }, ms); clearTimeout(quiet);
  waiting.set(id, m => { clearTimeout(late); if (!waiting.size) { clearTimeout(quiet); quiet = setTimeout(shut, 180000); quiet.unref(); } ok(m); }); helper().stdin.write(JSON.stringify({ ...q, id }) + '\n');
});
process.on('exit', () => { if (child) child.kill(); });

// a loosely worded request -> [{ do, what }], only from this list
const ACTIONS = ['add_to_service', 'remove_from_service', 'show_now', 'set_metronome_bpm', 'message_to_band', 'black_screen', 'show_words', 'find_songs_about', 'add_songs_about', 'something_is_broken', 'none'];
const SHAPE = { props: [{ name: 'actions', max: 8, items: { props: [{ name: 'do', enum: ACTIONS }, { name: 'what' }] } }] };
const READ = 'You turn a request into a list of actions for worship software. One action for each thing asked; two songs are two actions. what = the song title, Bible reference, number or message exactly as written, with nothing added. Leave out anything that was not asked. Use none when no action fits.';
function planned(out, text) {   // only actions on the list, and only names and numbers that were really in the request
  let l; try { l = JSON.parse(out).actions; } catch { return []; } const plain = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), said = ' ' + plain(text) + ' ';
  return (Array.isArray(l) ? l : []).filter(a => a && ACTIONS.includes(a.do) && a.do !== 'none').map(a => ({ do: a.do, what: String(a.what || '').trim().slice(0, 200) }))
    .filter(a => ['black_screen', 'show_words', 'something_is_broken'].includes(a.do) || a.what && said.includes(' ' + plain(a.what) + ' ') && (a.do !== 'set_metronome_bpm' || /^\d{2,3}( ?bpm)?$/i.test(a.what)) && (a.do === 'message_to_band' || plain(a.what) !== said.trim())).slice(0, 8);
}
async function plan(text) {
  const r = await ask({ system: READ, text: String(text).slice(0, 1500), shape: SHAPE, max: 400 }, 30000); return r.out ? { actions: planned(r.out, text) } : { error: 'Apple’s model did not answer.' };
}

// one question and its answer (used by translate.js and meaning.js). Apple's filter is stricter when the answer must have a shape ("a song for a funeral" was refused), so it is then asked once more without
async function say({ system, text, shape, max }) {
  let r = await ask({ system, text, shape, max }); if (shape && r.error && r.error !== 'language') r = await ask({ system, text, max });
  return r.out ? { text: r.out, by: 'Apple’s model' } : { error: 'Apple’s model on this Mac could not do this. Try again, or add a free Gemini key in Settings, AI.' };
}
// a talk: are the words about the next slide and not the one showing? The question is asked twice, with the slides the other way round, and both answers must agree: alone, or worded as "stay or next?",
// it moved too soon in 3 of 19 made-up cases, together in 1. Used by AI control, only with this model: what is said in the room goes nowhere
const WHICH = 'Two slides of a talk and what the speaker just said. Which slide do the words explain? Answer neither if they fit no slide well.', AB = { props: [{ name: 'answer', enum: ['A', 'B', 'neither'] }] };
async function ahead({ now, next, said }) {
  const flat = (s, n) => String(s || '').replace(/\s*\n\s*/g, '. ').replace(/\s+/g, ' ').trim().slice(0, n), x = flat(now, 600) || '(a picture)', y = flat(next, 600), t = flat(said, 500); if (!y || !t) return { next: false };
  const which = async (a, b) => (/"answer": ?"(\w+)"/.exec((await ask({ system: WHICH, text: `Slide A: ${a}\nSlide B: ${b}\nSpeaker: "${t}"`, shape: AB, max: 20 }, 8000)).out || '') || [])[1];
  return { next: await which(x, y) === 'B' && await which(y, x) === 'A' };
}

// slides from notes or a subject: [{ title, points }]. A draft, opened in the editor. Any engine: say({ system, text, shape, max })
const WRITE = n => `You make slides for a church from the notes or subject you are given. Up to ${n} slides.
- Each slide: a short title and 1 to 4 points of at most 9 words. Each point says something different.
- Use the words and facts of the notes. Add nothing that is not in them. Leave no part of them out; practical news gets a slide of its own.
- Keep the order of the notes. Keep every time, date, place and name exactly as given, and never make one up.
- Never quote the Bible: name the passage only, such as "Luke 15:11-24", and only if it was given.
- Write in the language of the notes.
Reply only with JSON: {"slides":[{"title":"...","points":["...","..."]}]}`;
async function slides(engines, { notes, n }) {
  n = Math.max(1, Math.min(12, Math.round(+n) || 5)); const text = String(notes || '').trim().slice(0, 6000), errs = []; if (!text) return { error: 'Type your notes or a subject first.' }; if (!engines.length) return { error: 'First set up AI in Settings, AI.' };
  const clean = (s, k) => String(s || '').replace(/\*\*|^[\s•\-–*]+/g, '').replace(/\s+/g, ' ').trim().slice(0, k);
  for (const say of engines) {
    const r = await say({ system: WRITE(n), text, max: 1500 })   /* no shape: with one, Apple's model gave up on a page of notes */; if (r.error) { errs.push(r.error); continue; } let l; try { l = JSON.parse(/\{[\s\S]*\}/.exec(r.text)[0]).slides; } catch { errs.push('The AI’s answer could not be read. Try again.'); continue; }
    const seen = new Set(), out = (Array.isArray(l) ? l : []).slice(0, n).map(s => ({ title: clean(s && s.title, 80), points: (Array.isArray(s && s.points) ? s.points : []).map(p => clean(p, 140)).filter(p => { const k = p.toLowerCase(); if (!p || seen.has(k) || k === clean(s.title, 80).toLowerCase()) return false; seen.add(k); return true; }).slice(0, 4) })).filter(s => s.title || s.points.length);
    if (out.length) return { slides: out, by: r.by }; errs.push('The AI’s answer could not be read. Try again.');
  }
  return { error: errs[0] };
}
module.exports = { slides, ahead, ask, cfg, save, status, ready, plan, planned, say };
