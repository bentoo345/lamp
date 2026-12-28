// A song in another language that can be sung to the same tune: the AI set up in LAMP (Gemini, or Apple's model on this Mac) is told how many
// syllables each line has, and lines whose length does not fit are sent back once. It is a draft: the song editor lets the person change it.
const gemini = require('./gemini'), llm = require('./localllm');
const LANGS = { zh: 'Simplified Chinese (Mandarin)', 'zh-Hant': 'Traditional Chinese (Mandarin, as used in Taiwan)', ms: 'Malay (Bahasa Melayu)', id: 'Indonesian', ta: 'Tamil', vi: 'Vietnamese', km: 'Khmer', en: 'English', hi: 'Hindi', ja: 'Japanese', ko: 'Korean', fil: 'Filipino (Tagalog)', th: 'Thai', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese' };

// Apple's small model writes nonsense in the others, and does not say so
const APPLE = ['zh', 'zh-Hant', 'ms', 'id', 'vi', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'pt'];
// a language with its own script must come back in it
const SCRIPT = { zh: 'Han', 'zh-Hant': 'Han', ta: 'Tamil', km: 'Khmer', hi: 'Devanagari', ja: 'Han}\\p{Script=Hiragana}\\p{Script=Katakana', ko: 'Hangul', th: 'Thai' };
const written = (lang, t) => new RegExp(SCRIPT[lang] ? `[\\p{Script=${SCRIPT[lang]}}]` : '\\p{Script=Latin}', 'u').test(t);

// about how many syllables a line has; 0 = cannot tell (scripts such as Khmer and Thai)
const INDIC = [[0x0900, 0x097f, 0x094d], [0x0b80, 0x0bff, 0x0bcd]];   // Hindi, Tamil: first and last letter, and the sign that takes a letter's vowel away
function syllables(t) {
  t = String(t).normalize('NFC').toLowerCase(); let n = 0;
  if (/[\p{Script=Khmer}\p{Script=Thai}]/u.test(t)) return 0;
  n += (t.match(/[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).filter(c => !/[ゃゅょャュョっッ]/.test(c)).length;
  for (const [a, z, stop] of INDIC) for (const c of t) { const p = c.codePointAt(0); if (p < a || p > z) continue; if (/\p{L}/u.test(c)) n++; else if (p === stop) n--; }
  for (const w of t.match(/[\p{Script=Latin}\p{M}'’]+/gu) || []) {
    const x = w.normalize('NFD').replace(/[^a-z]/g, ''), v = (x.match(/[aeiouy]+/g) || []).length; if (!x) continue;
    n += Math.max(1, v - (/^[a-z]+$/.test(w) && v > 1 && /[^aeiouyl]e$/.test(x) ? 1 : 0));   // a silent e, as in "grace"
  }
  return Math.max(0, n);
}
const near = (a, b) => !a || !b || Math.abs(a - b) <= Math.max(1, Math.round(a * .2));

const RULES = (lang, title) => `You translate songs sung in church so that they can be sung to the same melody.
Translate into ${lang}. Song: "${title}".
- Keep the meaning of each line, and of the verse as a whole. Use the words that Christians who speak the language use, natural and singable, not word for word.
- The number in brackets is how many syllables the line is sung on. Match it, or come within one. Put a stress or a long vowel where the original has one.
- Lines that rhyme may rhyme again when it costs no meaning.
- Write your own translation. Do not copy a published one.
Reply only with the lines, each with its number, as "1. words". One line for each line. No brackets, notes or explanations.`;
const read = (text, lines, lang) => { const got = new Map(); for (const l of String(text).split('\n')) { const m = /^\W*(\d+)\s*[.):．、]\s*(.+)$/.exec(l.trim()); if (m) got.set(+m[1], m[2].replace(/^[(（][^)）]*\d[^)）]*[)）]\s*|\s*[(（]\s*\d+[^)）]*[)）]$/g, '').replace(/\*\*/g, '').replace(/[{}[\]]/g, '').trim()); } return lines.map((_, i) => { const t = got.get(i + 1) || ''; return written(lang, t) ? t : ''; }); };

// b = { title, lang, sections: [{ label, lines }] } -> { sections: [[line, …], …], by, off } (off = lines that are still clearly longer or shorter), or { error }
async function translate(db, b, engines = { gemini: p => gemini.say(db, p), local: llm.say }) {
  const lang = LANGS[b.lang], title = String(b.title || '').slice(0, 200), secs = (Array.isArray(b.sections) ? b.sections : []).slice(0, 60).map(s => ({ label: String(s.label || '').slice(0, 60), lines: (Array.isArray(s.lines) ? s.lines : []).slice(0, 60).map(l => String(l).replace(/\s+/g, ' ').trim().slice(0, 300)) }));
  if (!lang) return { error: 'Choose a language first.' }; if (!secs.some(s => s.lines.some(Boolean))) return { error: 'This song has no words to translate yet.' };
  const have = { gemini: !!gemini.cfg(db).key, local: !!llm.cfg(db).model }, able = (await llm.status()).available; if (!have.gemini && !have.local) have.local = able;   // free and on this Mac: nothing to set up
  const small = have.local && !APPLE.includes(b.lang); if (small) have.local = false;
  const order = (llm.cfg(db).prefer === 'local' ? ['local', 'gemini'] : ['gemini', 'local']).filter(p => have[p]), errs = [];
  if (!order.length) return { error: small ? 'Apple’s model does not know this language well enough. Add a free Gemini key in Settings, AI, or paste a translation.' : 'To translate, first set up AI in Settings, AI: a free Gemini key is enough.' };
  for (const p of order) {
    // a line that comes back is translated once, so that it is always sung the same. Apple's model is small: it gets one section at a time
    const done = new Map(), jobs = p === 'gemini' ? [secs] : secs.map(s => [s]); let error = '', by = '';
    const ask = async (job, lines, extra = '') => { let k = 0, last = ''; const out = []; for (const s of job) for (const l of s.lines) if (lines.includes(l) && !out.some(o => o.l === l)) out.push({ l, s: s.label });
      const text = out.map(o => { const head = o.s !== last ? `\n[${last = o.s}]\n` : ''; return head + `${++k}. (${syllables(o.l) || '?'}) ${o.l}`; }).join('\n'), r = await engines[p]({ system: RULES(lang, title), text: text.trim() + extra });
      if (r.error) return r; by = r.by; const ls = out.map(o => o.l); return { ls, got: read(r.text, ls, b.lang) }; };
    for (const job of jobs) {
      const want = [...new Set(job.flatMap(s => s.lines))].filter(l => l && !done.has(l)); if (!want.length) continue;
      const r = await ask(job, want); if (r.error) { error = r.error; break; } r.ls.forEach((l, i) => { if (r.got[i]) done.set(l, r.got[i]); });
      const bad = want.filter(l => !done.has(l) || !near(syllables(l), syllables(done.get(l)))); if (!bad.length) continue;
      const again = await ask(job, bad, '\n\nEarlier versions of these lines were too long or too short:\n' + bad.map((l, i) => `${i + 1}. ${done.has(l) ? done.get(l) + ' (' + syllables(done.get(l)) + ' syllables)' : '(missing)'}`).join('\n') + '\nWrite them again with the right number of syllables.');
      if (!again.error) again.ls.forEach((l, i) => { const t = again.got[i], far = x => Math.abs(syllables(x) - syllables(l)); if (t && (!done.has(l) || far(t) < far(done.get(l)))) done.set(l, t); });
    }
    const all = [...new Set(secs.flatMap(s => s.lines).filter(Boolean))];
    if (!error && all.some(l => !done.has(l))) error = 'The answer had lines missing. Try again.';
    if (!error) return { sections: secs.map(s => s.lines.map(l => done.get(l) || '')), by, off: all.filter(l => !near(syllables(l), syllables(done.get(l)))).length };
    errs.push(error);
  }
  return { error: errs.join(' ') };
}
module.exports = { translate, syllables, LANGS };
