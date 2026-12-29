// Apple's on-device model (macOS 27, /usr/bin/fm). It reads requests that commands.js could not, and writes translations.
// It never does anything itself: it can only name actions from the list below, and each is a button to press in the chat. It does not answer questions: even with the
// right part of the guide in front of it, it got them wrong (v2.11.0), so the guide itself is shown.
const fs = require('fs'), os = require('os'), path = require('path');
const DEF = { prefer: 'gemini', model: '' };
const cfg = db => { const c = { ...DEF, ...db.setGet('llm', {}) }; return { prefer: c.prefer, model: c.model === 'apple' ? 'apple' : '' }; };
function save(db, b) {
  const c = cfg(db);
  if (b.prefer === 'gemini' || b.prefer === 'local') c.prefer = b.prefer;
  if (typeof b.model === 'string') c.model = b.model === 'apple' ? 'apple' : '';
  db.setSet('llm', c); return c;
}
const FAIL = 'Apple’s model did not answer. It needs macOS 27, Apple Intelligence turned on, and "sudo fm license" run once in Terminal.';
const fm = (args, ms = 90000) => new Promise(ok => require('child_process').execFile('/usr/bin/fm', ['respond', '--model', 'system', '--no-stream', ...args], { timeout: ms }, (e, out) => ok(e || !out.trim() ? '' : out.trim())));

// a loosely worded request -> [{ do, what }], only from this list
const ACTIONS = ['add_to_service', 'remove_from_service', 'show_now', 'set_metronome_bpm', 'message_to_band', 'black_screen', 'show_words', 'find_songs_about', 'add_songs_about', 'something_is_broken', 'none'];
const SCHEMA = { title: 'Plan', type: 'object', additionalProperties: false, required: ['actions'], 'x-order': ['actions'], properties: { actions: { type: 'array', items: { title: 'Action', type: 'object', additionalProperties: false, required: ['do', 'what'], 'x-order': ['do', 'what'], properties: { do: { type: 'string', enum: ACTIONS }, what: { type: 'string' } } } } } };
const READ = 'You turn a request into a list of actions for worship software. One action for each thing asked; two songs are two actions. what = the song title, Bible reference, number or message exactly as written, with nothing added. Leave out anything that was not asked. Use none when no action fits.';
function planned(out, text) {   // only actions on the list, and only names and numbers that were really in the request
  let l; try { l = JSON.parse(out).actions; } catch { return []; } const plain = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), said = ' ' + plain(text) + ' ';
  return (Array.isArray(l) ? l : []).filter(a => a && ACTIONS.includes(a.do) && a.do !== 'none').map(a => ({ do: a.do, what: String(a.what || '').trim().slice(0, 200) }))
    .filter(a => ['black_screen', 'show_words', 'something_is_broken'].includes(a.do) || a.what && said.includes(' ' + plain(a.what) + ' ') && (a.do !== 'set_metronome_bpm' || /^\d{2,3}( ?bpm)?$/i.test(a.what)) && (a.do === 'message_to_band' || plain(a.what) !== said.trim())).slice(0, 8);
}
async function plan(text) {
  const f = path.join(os.tmpdir(), 'lamp-plan-' + process.pid + '.json'); fs.writeFileSync(f, JSON.stringify(SCHEMA));
  const out = await fm(['--schema', f, '--instructions', READ, String(text).slice(0, 1500)], 30000); return out ? { actions: planned(out, text) } : { error: FAIL };
}

// one question and its answer (used by translate.js)
const say = async ({ system, text }) => { const out = await fm(['--guardrails', 'permissive-content-transformations', '--instructions', system, text]); return out ? { text: out, by: 'Apple’s model' } : { error: 'Apple’s model on this Mac could not do this. Try again, or add a free Gemini key in Settings, AI.' }; };
const status = async () => ({ available: process.platform === 'darwin' && fs.existsSync('/usr/bin/fm') });
module.exports = { cfg, save, status, plan, planned, say };
