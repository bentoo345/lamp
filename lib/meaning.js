// Song search by meaning: "slow songs about trusting God in a storm", "something for Good Friday". The exact search (search.js) comes first; these are the songs close to it.
// It works without the internet and without AI: from the themes a song has or its words point to (public/themes.js), and from the words themselves, where a rare word counts for more.
// ask(): an AI turns the request into themes and words, and the same search uses them. The AI is told the request only, never what is in the library.
const T = require('../public/themes'), { norm } = require('./search');
const STOP = new Set(('a an the and or of to in on at by for from with about into as is are was be been it its this that these those there where when who which what how we us our you your i me my he his him she her they them their do does did can could will would should have has had not no so but if then than some any all more most other another same like just only very really '
  + 'song songs hymn hymns music sing singing sung find show give need want looking look something anything one ones goes go says say saying line lyrics words word title called named remember think please good nice key tempo bpm').split(' '));
const SLOW = /\b(slow|slower|quiet|gentle|soft|calm|reflective|ballad)\b/, FAST = /\b(fast|faster|upbeat|lively|energetic|uptempo|up tempo)\b/;
const stem = w => w.length > 5 ? w.replace(/(?:ing|ed|es|s|ly)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// what somebody asks for -> { themes: { Trust: 3 }, words: ['storm'], slow, fast, key }
function read(q) {
  const raw = String(q || '').slice(0, 300), low = ' ' + norm(raw) + ' ', themes = T.meant(low), k = /\b(?:in|key of|key)\s+(?:the key of\s+)?([A-G](?:#|b)?m?)(?![\w#])(?!\s+[a-z])/.exec(raw);
  return { themes, words: [...new Set(low.trim().split(' '))].filter(w => w.length > 2 && !STOP.has(w) && !SLOW.test(w) && !FAST.test(w)), slow: SLOW.test(low), fast: FAST.test(low), key: k ? k[1] : '' };
}

// makes the search for one state of the library. rows: { id, title, tags, body, tempo, key, more } (more = the words in other languages)
function index(rows) {
  const songs = rows.map(r => ({ ...r, t: ' ' + norm(r.title) + ' ', all: ' ' + norm(r.title + ' ' + r.author + ' ' + r.tags) + ' ' + norm(r.body) + ' ' + norm(r.more) + ' ', has: T.scores(r), tags: String(r.tags || '').split(',').map(x => T.named(x) || '').filter(Boolean) }));
  // the line of the song that the word is in
  const line = (s, re) => (s.body + '\n' + (s.more || '')).split('\n').map(l => l.replace(/\{tr\d?:|\{c:[^}]*\}|\[[^\]]*\]|[{}]/g, '').trim()).find(l => l && re.test(' ' + norm(l) + ' ')) || '';
  function find(w, not = new Set(), max = 12) {
    const N = songs.length || 1, words = (w.words || []).map(x => { const n = norm(x), re = n && new RegExp(' ' + n.split(' ').map(y => esc(stem(y)) + '[\\p{L}\\p{N}]*').join(' '), 'u'); if (!re) return null; const df = songs.filter(s => re.test(s.all)).length; return df ? { re, x: Math.min(3.5, Math.log(1 + N / df)) } : null; }).filter(Boolean), out = [];
    for (const s of songs) {
      if (not.has(s.id) || w.key && s.key !== w.key) continue; const bpm = parseFloat(s.tempo) || 0; if (bpm && (w.slow && bpm > 95 || w.fast && bpm < 95)) continue;
      let n = 0, why = [], hit = 0, said = '';
      for (const [t, x] of Object.entries(w.themes || {})) { const a = s.tags.includes(t) ? 4 : Math.min(3.5, (s.has[t] || 0) / 4); if (a >= 1) { n += a * Math.min(3, x) / 2; why.push(t); hit++; } }
      for (const { re, x } of words) if (re.test(s.all)) { n += x * (re.test(s.t) ? 2 : 1); hit++; said = said || line(s, re); }
      if (!hit || n < 1.6) continue; if (bpm && (w.slow || w.fast)) n += 1;
      out.push({ id: s.id, n: n + hit * .3, why: [...why.slice(0, 2), ...(said ? ['“' + said.slice(0, 60) + '”'] : [])].join(' · ') });
    }
    out.sort((a, b) => b.n - a.n); return out.filter(x => x.n >= out[0].n * .45).slice(0, max);
  }
  return { find };
}
// enough was said to look for the meaning: a theme, or two words that matter
const worth = w => Object.keys(w.themes).length > 0 || w.words.length > 1;

const RULES = `You help to find songs in a church's song library. You get what somebody typed; it may be a mood, an occasion, a Bible passage or half-remembered words, in any language.
Reply only with JSON: {"themes":[...],"words":[...]}
- themes: up to 3 that fit, only from this list: ${T.names.join(', ')}.
- words: up to 10 single words or very short phrases that such songs are likely to contain, in English and, if the request is in another language, in that one too. Correct misspelt words. No common words such as God, Lord or song.`;
const SHAPE = { props: [{ name: 'themes', max: 3, items: { enum: T.names } }, { name: 'words', max: 10, items: {} }] };   // for Apple's model
async function ask(q, say) {
  const r = await say({ system: RULES, text: String(q || '').slice(0, 300), shape: SHAPE, max: 250 }); if (r.error) return r; let j; try { j = JSON.parse(/\{[\s\S]*\}/.exec(r.text)[0]); } catch { return { error: 'The AI’s answer could not be read. Try again.' }; }
  const l = x => (Array.isArray(x) ? x : []).map(String), own = read(q), themes = {}; l(j.themes).slice(0, 3).forEach((t, i) => { const n = T.named(t); if (n) themes[n] = 3 - i * .5; });
  return { by: r.by, want: { ...own, themes: { ...own.themes, ...themes }, words: [...new Set([...own.words, ...l(j.words).slice(0, 10).map(x => norm(x)).filter(x => x && !STOP.has(x))])]} };
}
// the AI that is set up in LAMP; without one, Apple's model where the Mac has it
async function engines(db) {
  const g = require('./gemini'), l = require('./localllm'), have = { gemini: !!g.cfg(db).key, local: await l.ready(db) };
  return (l.cfg(db).prefer === 'local' ? ['local', 'gemini'] : ['gemini', 'local']).filter(x => have[x]).map(x => x === 'gemini' ? p => g.say(db, p) : Object.assign(p => l.say(p), { own: true }));   // own: on this computer
}
module.exports = { engines, read, index, worth, ask };
