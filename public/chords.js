(function (r) {
  const S = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], F = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const I = { C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11 };
  const FLATKEYS = ['F','Bb','Eb','Ab','Db','Gb'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  const BARS = /^(:?\|+:?|\.+|%)$/;   // bar lines, repeat signs and rest dots are dropped on import
  const NCH = /^\(?N\.?C\.?\)?$/i;   // "no chord": never transposed
  const tr = (c, n, fl) => NCH.test(c.trim()) ? c : c.replace(/[A-G][#b]?/g, m => I[m] === undefined ? m : (fl ? F : S)[((I[m] + n) % 12 + 12) % 12]);
  const keyInfo = k => { const m = /^([A-G][#b]?)(m(?!aj))?/.exec(k || ''); return m && I[m[1]] !== undefined ? ((I[m[1]] + (m[2] ? 3 : 0)) % 12) : null; };
  const lent = (c, n, fl) => tr(c, n, fl || /^[A-G]b/.test(c));   // a chord the MD puts in: a flat 6 in G stays Eb, also in a key with sharps
  const moved = (l, a, b) => { const n = I[(/^[A-G][#b]?/.exec(b || '') || [])[0]] - I[(/^[A-G][#b]?/.exec(a || '') || [])[0]]; return n ? l.map(x => ({ ...x, from: tr(x.from, n, useFlat(b, 0)), to: tr(x.to, n, useFlat(b, 0)) })) : l; };   // chords kept at a rehearsal, when the song has been given another key since
  const useFlat = (key, n) => { const i = keyInfo(key); return i !== null && FLATKEYS.includes(F[((i + n) % 12 + 12) % 12]); };
  const diatonic = key => {
    const m = /^([A-G][#b]?)(m(?!aj))?/.exec(key || ''); if (!m || I[m[1]] === undefined) return [];
    const r = (I[m[1]] + (m[2] ? 3 : 0)) % 12, N = FLATKEYS.includes(F[r]) ? F : S;
    const all = [[0,''],[2,'m'],[4,'m'],[5,''],[7,''],[9,'m'],[11,'dim']].map(([d, q]) => N[(r + d) % 12] + q);
    return m[2] ? all.slice(5).concat(all.slice(0, 5)) : all;
  };
  const variations = c => {
    const m = /^([A-G][#b]?)(m(?!aj))?/.exec(c || ''); if (!m || /dim|aug/.test(c)) return [];
    const R = m[1], N = R.includes('b') ? F : S, i = I[R], n = d => N[(i + d) % 12];
    const v = m[2] ? [R+'m', R+'m7', R+'m9', R+'madd9', R+'m6', R+'m/'+n(3), R+'m/'+n(7)]
                   : [R, R+'sus4', R+'sus2', R+'add9', R+'maj7', R+'7', R+'6', R+'/'+n(4), R+'/'+n(7)];
    return v.filter(x => x !== c);
  };
  const REST = /^(maj|min|dim|aug|sus|add|no|m|M|\+|°|ø|\d|#|b|\(|\)|-|,)*$/, IGN = /^([()]+|:?\|+:?|-+|\.+|%|\(?x\d+\)?|N\.?C\.?|\/+)$/i;
  const chordTok = x => { const m = /^([A-G][#b]?)([^\s\/]*)(\/[A-G][#b]?)?$/.exec(x.replace(/^\(|\)$/g, '')); return !!m && REST.test(m[2]); };
  const NUMTOK = /^\(?[b#]?[1-7](?:maj|min|dim|aug|sus|add|no|m|\+|°|ø|\d|\(|\)|-)*(?:\/[b#]?[1-7])?\)?$/;   // Nashville numbers
  const isChordLine = (l, nums) => { const t = l.trim().split(/\s+/), is = nums ? x => NUMTOK.test(x) : chordTok; return l.trim() !== '' && t.some(is) && t.every(x => is(x) || IGN.test(x)); };
  // a sheet is numbered when it has no lettered chord lines but several number lines
  const usesNumbers = text => { const L = text.split('\n'); return !/\[\(?[A-G]/.test(text) && !L.some(l => isChordLine(l)) && (L.filter(l => isChordLine(l, true)).length > 1 || /\[\(?[b#]?[1-7]/.test(text)); };
  // numbers -> letters in the song's key, so transposing, capo and the phones' Numbers view all work
  const STEP = [0, 2, 4, 5, 7, 9, 11];
  function fromNumbers(body, key) {
    const k = keyInfo(key); if (k === null) return body;
    const names = FLATKEYS.includes(F[k]) ? F : S, note = (acc, d) => names[(k + STEP[d - 1] + (acc === 'b' ? 11 : acc === '#' ? 1 : 0)) % 12];
    return body.replace(/\[(\(?)([b#]?)([1-7])([^\]\/]*?)(?:\/([b#]?)([1-7]))?(\)?)\]/g, (m, o, a, d, q, ba, bd, c) => '[' + o + note(a, +d) + q + (bd ? '/' + note(ba, +bd) : '') + c + ']');
  }
  // directions such as (To Chorus), (To Ch. 3), (1.) or (x2) are not lyrics or chords; neither is (N.C.)
  const NOTES = /\(\s*(?:to\s+["“][^()]*|(?:back\s+)?to\s+(?:the\s+)?(?:verse|vs?|chorus|chor|ch|pre[- ]?chorus|pre|pc|post|bridge|br|tag|intro|int|outro|out|ending|end|coda|interlude|refrain|instr\w*|instrumental|turnaround|top|beginning|start|last|next|final)\b\.?[^()]*|\d\s*\.|\d(?:st|nd|rd|th)[^()]*|(?:last|first|final|next)\s*(?:time|x)[^()]*|x\s*\d+|\d+\s*x|repeat[^()]*|rpt[^()]*|(?:v|vs|ch|c|pc|br|b)\s*\d*)\s*\)/gi;
  const NCR = /\(\s*N\.?C\.?\s*\)|\(?(?<![A-Za-z])N\.C\.?(?![A-Za-z])/g;
  const GRP = /(^|\s)(\([^()\[\]]*\))(?=\s|$)/g, blank = m => ' '.repeat(m.length);
  const chordGroup = g => g.slice(1, -1).trim().split(/\s+/).every(t => chordTok(t) || NUMTOK.test(t));   // (Am) or (4) is an alternative chord
  // spaces keep chords over their words. Beside chords, a bracketed note that is not a chord is removed too.
  const dropNotes = t => t.split('\n').map(l => {
    let x = l.replace(NOTES, blank), y = x.replace(NCR, blank);
    if (y !== x) { const o = (y.match(/\(/g) || []).length; for (let c = (y.match(/\)/g) || []).length; c > o; c--) y = y.replace(/\)([^)]*)$/, ' $1'); }   // "(N.C. b65)": the bracket opened by N.C. goes with it
    x = y;
    if (/\|/.test(x) && /^[\s|:.%]+$/.test(x)) return '';   // a line of nothing but bars and repeat signs (what is left of "||: N.C. | N.C. :||")
    const bare = x.replace(GRP, (m, a, g) => a + blank(g));
    if (/\S/.test(bare) && (isChordLine(bare) || isChordLine(bare, true))) x = x.replace(GRP, (m, a, g) => chordGroup(g) ? m : a + blank(g));
    return x === l ? l : x.trimEnd();
  }).join('\n');
  // "Ho -    ly" and "re - [5]deemed": a spaced hyphen between the syllables of one word is removed
  // The hyphen may sit before or after a chord ("a [C]- lone"): close the whole gap and keep the chords. A real hyphen ("life-giving") has no space
  const joinHyphens = s => s.replace(/(?<=[\p{L}'\u2019\]])(?:[ \t]*(?:\[[^\]\n]*\]|[-\u2010\u2011\u2013]))+[ \t]*(?=\p{L})/gu, (gap, at, all) => {
    if (!/[-\u2010\u2011\u2013]/.test(gap.replace(/\[[^\]]*\]/g, '')) || !/\s/.test(gap.replace(/\[[^\]]*\]/g, ''))) return gap;
    const next = all[at + gap.length], prev = all[at - 1];
    return next !== next.toUpperCase() || prev === prev.toUpperCase() ? (gap.match(/\[[^\]]*\]/g) || []).join('') : gap;   // "El - Shaddai" stays
  });
  // a section heading, also a shared one: "VERSE 1", "CHORUS / BRIDGE"
  const HW = '(?:intro|verse|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|tag|outro|ending|interlude|instrumental|refrain|turnaround|coda)(?:\\s*\\d+[a-z]?)?', HEADING = HW + '(?:\\s*[/&+]\\s*' + HW + ')*';
  const HD = new RegExp('^\\s*\\[?\\s*(' + HEADING + '(?:\\s*\\([^)]*\\))?)\\s*\\]?\\s*:?\\s*$', 'i');
  const fixHeaders = t => t.replace(/\r/g, '').replace(/\t/g, '    ').replace(/\u00a0/g, ' ').split('\n').map(l => { const m = HD.exec(l); return m ? '{c: ' + m[1] + '}' : l; }).join('\n');

  // "1A", "1B" become 1, 2 (and later numbers of that section move along)
  function renumber(body) {
    const re = /^\{c: (.*?)\s*\}$/gm, parse = l => /^(.*?)\s*(\d+)([a-z])?$/i.exec(l), type = m => m[1].toLowerCase().replace(/[- ]/g, ''), seen = {}, lettered = {};
    for (const [, l] of body.matchAll(re)) { const m = parse(l); if (!m) continue; const t = type(m), id = (m[2] + (m[3] || '')).toLowerCase(); seen[t] = seen[t] || []; if (!seen[t].includes(id)) seen[t].push(id); if (m[3]) lettered[t] = true; }
    return body.replace(re, (all, l) => { const m = parse(l); return m && lettered[type(m)] ? '{c: ' + m[1] + ' ' + (seen[type(m)].indexOf((m[2] + (m[3] || '')).toLowerCase()) + 1) + '}' : all; });
  }
  // chords-above-lyrics  ->  ChordPro ([G]inline chords)
  function toChordPro(text, nums) {
    const L = fixHeaders(text).split('\n'), out = [];
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      if (!isChordLine(l, nums)) { out.push(l); continue; }
      const nx = L[i + 1], has = nx !== undefined && nx.trim() && !isChordLine(nx, nums) && !nx.startsWith('{');
      const re = /\S+/g, ins = []; let m;
      while ((m = re.exec(l))) if (!NCH.test(m[0]) && !BARS.test(m[0])) ins.push([m.index, m[0]]);
      if (!has) { out.push(ins.map(x => '[' + x[1] + ']').join(' ')); continue; }
      let lyr = nx;
      // charts are often one letter out: a chord over the space before a word, or over its second letter ("s|trength"), belongs to the word
      for (const x of ins) { const c = x[0]; if (/\s/.test(lyr[c] || '') && /\S/.test(lyr[c + 1] || '')) x[0]++; else if (c && /[b-df-hj-np-tv-z]/i.test(lyr[c - 1]) && /[a-z]/i.test(lyr[c] || '') && (c === 1 || /\s/.test(lyr[c - 2]))) x[0]--; }
      ins.reverse().forEach(([c, ch]) => { if (lyr.length < c) lyr = lyr.padEnd(c); lyr = lyr.slice(0, c) + '[' + ch + ']' + lyr.slice(c); });
      out.push(lyr.replace(/\s+$/, '')); i++;
    }
    return out.join('\n');
  }
  function parseLine(s) {
    const segs = [], re = /\[([^\]]+)\]/g; let last = 0, m, chord = '';
    while ((m = re.exec(s))) { if (m.index > last || chord) segs.push({ c: chord, t: s.slice(last, m.index) }); chord = m[1]; last = re.lastIndex; }
    segs.push({ c: chord, t: s.slice(last) }); return segs;
  }
  // ---- a second language: a line {tr: words} goes under the line above it. Older versions of LAMP pass over lines like that.
  // For editing it is one text beside the section: its lines go under the lines with words, slide by slide; "-" leaves a line without.
  const TR = /^\{tr: ?(.*)\}$/, sung = l => !/^\{.*\}$/.test(l) && parseLine(l).some(x => x.t.trim());
  const groups = (lines, ok) => { const out = []; let cur = []; lines.forEach((l, i) => { if (!l.trim()) { if (cur.length) out.push(cur); cur = []; } else if (ok(l)) cur.push(i); }); if (cur.length) out.push(cur); return out; };
  function weave(text, second, as) {
    const T = text.split('\n'), S = String(second || '').replace(/\r/g, '').split('\n'), under = {}; let a = groups(T, sung), b = groups(S, () => true); if (!a.length || !b.length) return text;
    if (a.length !== b.length) { a = [a.flat()]; b = [b.flat()]; }   // the breaks do not match: line by line from the top
    b.forEach((g, k) => g.forEach((i, j) => { const w = S[i].trim(), at = a[k][Math.min(j, a[k].length - 1)]; if (w !== '-') (under[at] = under[at] || []).push('{' + (as || 'tr') + ': ' + w + '}'); }));
    return T.flatMap((l, i) => [l, ...(under[i] || [])]).join('\n');
  }
  function unweave(lines) {   // -> { text, second }
    const T = [], under = {}; for (const l of lines) { const m = TR.exec(l); if (!m) T.push(l); else if (T.length) (under[T.length - 1] = under[T.length - 1] || []).push(m[1]); }
    const second = Object.keys(under).length ? groups(T, sung).map(g => { const o = g.flatMap((i, j) => !under[i] ? ['-'] : j === g.length - 1 ? under[i] : [under[i].join(' ')]); while (o.length > 1 && o[o.length - 1] === '-') o.pop(); return o.join('\n'); }).join('\n\n') : '';
    return { text: T.join('\n').trim(), ...(second ? { second } : {}) };
  }
  // a whole song's second language, pasted as one text: by heading where the headings are the same, otherwise in the order written
  function giveSecond(secs, text) {
    const got = fromWhole(text), heads = /^\s*\[[^\[\]]+\]\s*$/m.test(text), left = [...got], out = secs.map(s => ({ ...s, second: '' }));
    if (heads) {
      out.forEach(s => { const i = left.findIndex(x => x.label.toLowerCase() === s.label.toLowerCase()); if (i >= 0) { s.second = left[i].text; left.splice(i, 1); s.met = 1; } });
      if (got.length === secs.length) out.forEach((s, i) => { if (!s.met && left.includes(got[i])) s.second = got[i].text; });   // headings in the other language
      return out.map(({ met, ...s }) => s);
    }
    const parts = text.replace(/\r/g, '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean), one = parts.length === secs.length;
    for (const s of out) s.second = parts.splice(0, one ? 1 : Math.max(1, groups(s.text.split('\n'), sung).length)).join('\n\n');
    if (parts.length && out.length) out[out.length - 1].second += '\n\n' + parts.join('\n\n');
    return out;
  }
  // ---- which languages a song is shown in: one on its own ('zh'), or one with a second under it ('orig+zh', 'zh+orig', 'zh+ms'). 'orig' = the original, '' = as set in the song (langs in db.js).
  // Musicians with chords on always get the original. {only} at the top of a body: the {tr:} words are shown in place of the original; {swap}: with the original under them; {tr2:} = a second translation
  const plain = l => parseLine(l).map(x => x.t).join('').trim();
  const noTongue = body => String(body || '').split('\n').filter(l => !TR.test(l)).join('\n'), hasTongue = body => String(body || '').split('\n').some(l => TR.test(l));
  // -> [first, second or '']. '1:zh' and '2:zh' are how the first 2.10 wrote it
  function langPair(L, sel, body) {
    L = L || {}; const m = /^([12]):(.+)$/.exec(sel || ''); if (m) return m[1] === '1' ? [m[2], ''] : ['orig', m[2]];
    if (sel) { const [a, b] = String(sel).split('+'); return [a || 'orig', b && b !== a ? b : '']; }
    if (!hasTongue(body)) return ['orig', '']; const on = L.on || '?'; return L.show === 'one' ? [on, ''] : /\+/.test(L.show || '') ? langPair(L, L.show) : ['orig', on];
  }
  function inLang(body, L, sel) {
    L = L || {}; body = String(body || ''); let [a, b] = langPair(L, sel, body); const secs = parseSections(body), woven = hasTongue(body), all = L.t || {}, here = l => woven && (l === L.on || l === '?' || !L.on && !all[l]);
    const words = l => {   // the words of each section in language l, by heading and otherwise in the order written
      if (!l || l === 'orig') return null; if (here(l)) return secs.map(s => s.second || ''); if (!all[l]) return null;
      const left = all[l].map(x => [...x]), out = secs.map(s => { const i = left.findIndex(x => x[0].toLowerCase() === s.label.toLowerCase()); return i >= 0 ? left.splice(i, 1)[0][1] : ''; }); return out.map(w => w || (left.length ? left.shift()[1] : ''));
    };
    let A = words(a), B = words(b); if (!A && a !== 'orig') { a = 'orig'; if (b === 'orig') b = ''; } if (!B && b !== 'orig') b = '';
    if (!A && !B) return { body: noTongue(body) }; const lead = A || B, second = A && B, mode = !A ? '' : b === 'orig' ? 'swap' : 'only';
    return { body: here(A ? a : b) && !second ? body : fromSections(secs.map((s, i) => ({ label: s.label, text: second ? weave(s.text, B[i], 'tr2') : s.text, second: lead[i] }))), mode };
  }
  // the same choice as it is kept with a song: `on` is the language woven into the body, and what LAMP 2.9 shows under the original
  const setPair = (a, b) => ({ on: a !== 'orig' ? a : b && b !== 'orig' ? b : '', show: a === 'orig' ? '' : b ? a + '+' + b : 'one' });
  // the lines of a slide as they are read, when a translation comes first: [{ t, u: [what goes under it] }]
  const said = s => s.lines.flatMap((l, i) => { const w = (s.two || [])[i] || [], under = s.swap ? [plain(l)] : (s.three || [])[i] || []; return w.length ? w.map((t, k) => ({ t, u: k === w.length - 1 ? under : [] })) : under.map(t => ({ t, u: [] })); });
  // a song as it goes live: in the order it is sung (src = as written) and the languages chosen
  function plan(s, order, sel) {
    if (!s) return null; const { langs, ...rest } = s, { body, mode } = inLang(s.body, langs, sel), o = Array.isArray(order) && order.length ? order : null;
    return { ...rest, ...(o ? { order: o, src: body } : {}), ...(sel ? { lang: sel } : {}), body: (mode ? '{' + mode + '}\n' : '') + (o ? arrange(body, o) : body) };
  }
  function slides(text, n) {
    n = n === undefined ? ((r.Chords && r.Chords.lps) || 0) : n;   // lines per slide, 0 = keep as written
    const out = []; let name = '', cur = [], two = [], three = [], again = false, only = false, swap = false;
    const flush = () => {
      if (cur.length) { const per = n > 0 ? n : cur.length;
        for (let i = 0; i < cur.length; i += per) { const at = a => Array.from({ length: Math.min(per, cur.length - i) }, (_, k) => a[i + k] || []), tw = at(two), th = at(three), has = a => a.some(x => x.length); out.push({ name, lines: cur.slice(i, i + per), ...(has(tw) ? { two: tw, ...(only ? { only } : {}), ...(swap ? { swap } : {}), ...(has(th) ? { three: th } : {}) } : has(th) ? { two: th } : {}), ...(again ? { new: true } : {}) }); again = false; } }   // exactly n lines per slide; the last may be shorter
      cur = []; two = []; three = [];
    };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const h = raw.match(/^\{(?:c|comment|sov|start_of_\w+):?\s*(.*)\}$/i);
      if (h) { flush(); name = h[1] || name; continue; }
      if (raw === '{new}') { flush(); again = true; continue; }   // from arrange(): a section starts here, even if the one before has the same name
      if (raw === '{only}' || raw === '{swap}') { only = true; swap = raw === '{swap}'; continue; }
      const t2 = /^\{tr2: ?(.*)\}$/.exec(raw); if (t2) { if (cur.length) (three[cur.length - 1] = three[cur.length - 1] || []).push(t2[1]); continue; }
      const tr = TR.exec(raw); if (tr) { if (cur.length) (two[cur.length - 1] = two[cur.length - 1] || []).push(tr[1]); continue; }
      if (/^\{.*\}$/.test(raw)) continue;
      if (!raw.trim()) { flush(); continue; }
      cur.push(raw);
    }
    flush(); return out;
  }
  // The slides as shown live. A song starts on an empty slide (its background, no words), unless it opens with an intro (or with chords alone, which show no words)
  const live = (text, n) => { const sl = slides(text, n), all = slides(text, 0)[0];
    return all && !/\bintro/i.test(all.name) && all.lines.some(l => parseLine(l).some(x => x.t.trim())) ? [{ name: 'Empty slide', lines: [], empty: true }, ...sl] : sl; };
  // ---- the order a song is sung in. A song is written once; an order is a list of section names, such as ['Verse 1', 'Chorus', 'Verse 2', 'Chorus'].
  // A second section written under the same name is called "Chorus~2".
  const SHORT = { verse: 'V', chorus: 'C', 'pre-chorus': 'Pre-C', 'post-chorus': 'Post-C', bridge: 'B', interlude: 'Int', instrumental: 'Inst', turnaround: 'Turn', refrain: 'Ref', ending: 'End' };
  const TYPED = { i: 'intro', p: 'pre-c', pc: 'post-c', t: 'tag', il: 'int', in: 'inst', ta: 'turn', r: 'ref', e: 'end', o: 'outro', x: 'o', co: 'coda' };   // still understood when typed (the short forms before v2.8.2)
  const OWN = /^(tag|intro|outro|coda)$/;   // written in full. Anything else is an Other section: O1, O2
  // "Pre-Chorus 2" -> "Pre-C2", "Chorus / Bridge" -> "C/B"
  const short = name => String(name || '').replace(/\(.*?\)/g, '').split(/\s*[\/&+]\s*/).map(x => { const m = /^(.*?)\s*(\d+[a-z]?)?$/i.exec(x.trim()); const w = m[1].toLowerCase().replace(/^(pre|post)[- ]?chorus$/, '$1-chorus'); return (SHORT[w] || (!w || OWN.test(w) ? m[1].replace(/\s+/g, '') : 'O')) + (m[2] || ''); }).join('/');
  function parts(text) {   // [{tok, name, code, text}] as written; code is the short form musicians write: V1, C, B
    const out = [], seen = {}, codes = {}; let name = '', cur = [];
    const end = () => { if (cur.some(l => l.trim() && !/^\{.*\}$/.test(l))) { const k = seen[name] = (seen[name] || 0) + 1; out.push({ tok: name + (k > 1 ? '~' + k : ''), name, text: cur.join('\n').replace(/^\n+|\s+$/g, '') }); } cur = []; };
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) { const h = raw.match(/^\{(?:c|comment|sov|start_of_\w+):?\s*(.*)\}$/i); if (h && h[1]) { if (h[1] !== name || !cur.length) end(); else { cur.push(''); continue; } name = h[1]; } else cur.push(raw); }
    end();
    for (const p of out) {
      let c = short(p.name) || 'S', k = 1; if (c === 'O') { while (codes['o' + k]) k++; c = 'O' + k; k = 1; } const base = c; while (codes[c.toLowerCase()]) c = base + "'".repeat(k++); codes[c.toLowerCase()] = 1; p.code = c;
    }
    return out;
  }
  const arrange = (text, order) => { if (!Array.isArray(order) || !order.length) return text; const by = new Map(parts(text).map(p => [p.tok, p]));
    const l = order.map(t => by.get(t)).filter(Boolean); return l.length ? l.map(p => '{new}\n{c: ' + p.name + '}\n' + p.text).join('\n\n') : text; };   // a section that has since gone from the song is passed over
  // "V1 C V2 C B Cx2" -> { order, bad: ['what was not understood'] }
  function readOrder(text, str) {
    const ps = parts(text), order = [], bad = [], code = w => ps.find(p => p.code.toLowerCase() === w), any = w => code(w) || ps.find(p => p.name.toLowerCase().replace(/\s+/g, '') === w) || code(/1$/.test(w) ? w.slice(0, -1) : w + '1');
    const find = w => { w = w.toLowerCase(); const m = /^([a-z]+)(\d+[a-z]?)?$/.exec(w), old = m && TYPED[m[1]]; return any(w) || (old ? any(old + (m[2] || '')) : undefined); };
    for (const w of String(str || '').split(/[\s,;>→]+/).filter(Boolean)) {
      let m = /^[x×*](\d)$/i.exec(w); if (m && order.length) { for (let i = 1; i < +m[1]; i++) order.push(order[order.length - 1]); continue; }
      let p = find(w), n = 1; if (!p && (m = /^(.+?)[x×*](\d)$/i.exec(w))) { p = find(m[1]); n = +m[2]; }
      if (p) for (let i = 0; i < n; i++) order.push(p.tok); else bad.push(w);
    }
    return { order, bad };
  }
  // Which background goes behind something: the first of these that has been chosen. This part of the service, the song's own, the heading it is under, the whole service, then the default of its tab.
  // x: { tab: 'songs' | 'bible' | 'pres', song: its id, sv: the service and i: the part of it }. g: the settings. has(id): is that picture still in the library? -> { bg: an id or 'none', from }
  function bgOf(x, g, has) {
    if (x.slide) return { bg: x.slide.bg, from: 'slide' };
    const l = x.sv ? x.sv.items || [] : []; let h = x.i; while (h >= 0 && (l[h] || {}).t !== 'head') h--;
    const tab = x.tab === 'pres' ? g.presBg || 'none' : x.tab === 'bible' ? (g.bibleBg === false ? 'none' : g.bibleBg === true ? null : g.bibleBg) : null;
    for (const [from, bg] of [['part', (l[x.i] || {}).bg], ['song', x.song && (g.songBg || {})[x.song]], ['head', (l[h] || {}).bg], ['service', x.sv && x.sv.bg], ['tab', tab], ['songs', g.bg]]) if (bg === 'none' || (bg && has(bg))) return { bg, from };
    return { bg: 'none', from: 'songs' };
  }
  const starts = (a, i) => i === 0 || a[i - 1].name !== a[i].name || !!a[i].new;   // is this the first slide of a section?
  const sections = sl => sl.map((s, i) => ({ i, name: s.name, empty: s.empty })).filter(x => starts(sl, x.i));
  // where a slide is (which section, which time round, how far in), and the same place after the order has changed
  const place = (sl, i) => { const ss = sections(sl), s = ss.filter(x => x.i <= i).pop(); return s ? { name: s.name, nth: ss.filter(x => x.name === s.name && x.i <= i).length - 1, off: i - s.i } : null; };
  const findPlace = (sl, p) => { if (!p) return 0; const ss = sections(sl), l = ss.filter(x => x.name === p.name), s = l[Math.min(p.nth, l.length - 1)]; if (!s) return 0; const nx = ss[ss.indexOf(s) + 1]; return Math.min(s.i + p.off, (nx ? nx.i : sl.length) - 1); };
  // A background put on one slide of a song goes on until the next slide with one. Kept by place in the song (section, which time round, line), so it stays put when songs are split differently.
  // marks: { 'Chorus|0|0': a media number or 'none' } -> { at: the slide it was put on, bg }
  const slideKey = (sl, i) => { const p = place(sl, i); let n = 0; if (!p) return ''; for (let k = i - p.off; k < i; k++) n += sl[k].lines.length; return p.name + '|' + p.nth + '|' + n; };
  function slideBg(sl, i, marks, has) {
    const by = {}; for (const k of Object.keys(marks || {})) { const c = k.lastIndexOf('|'), s = k.slice(0, c); (by[s] = by[s] || []).push([+k.slice(c + 1), marks[k]]); }
    if (!Object.keys(by).length) return null;
    for (let j = i; j >= 0; j--) {
      const k = slideKey(sl, j), c = k.lastIndexOf('|'), n = +k.slice(c + 1), l = Math.max(1, (sl[j].lines || []).length);
      const m = (by[k.slice(0, c)] || []).filter(([at, bg]) => at >= n && at < n + l && (bg === 'none' || has(bg))).pop(); if (m) return { at: j, bg: m[1] };
    }
    return null;
  }
  // ---- time left, on a countdown slide (class cd) and on the speaker's timer. off = how far this device's clock is from the LAMP computer's
  const left = ms => { const over = ms < 0, s = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000), h = Math.floor(s / 3600), p = x => String(x).padStart(2, '0'); return (over && s ? '+' : '') + (h ? h + ':' + p(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + p(s % 60); };
  const talkLook = (t, ms) => ms < 0 ? 'over' : ms <= (t.warn === undefined ? t.secs > 600 ? 300 : 60 : t.warn) * 1000 ? 'soon' : '';   // the speaker's timer: orange near the end, red when over
  const soonAt = v => { const [h, m] = v.split(':'), now = Date.now() + (r.Chords.off || 0), d = new Date(now); d.setHours(+h, +m, 0, 0); if (+d <= now) d.setDate(d.getDate() + 1); return d - now <= 300 * 60000; };   // may the speaker's timer finish at this time of day? (goTalk in server/live.js)
  const clockAt = (t, gen) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(gen && gen.clock ? { hour12: gen.clock === '12' } : {}) });
  const cdLeft = end => left(Math.max(0, end - Date.now() - (r.Chords.off || 0)));
  if (r.document) (function run() { const l = r.document.querySelectorAll('.cd'); for (const e of l) { const t = cdLeft(+e.dataset.end); if (e.textContent !== t) e.textContent = t; } setTimeout(run, l.length ? 200 : 1000); })();   // no countdown on the page: it rests
  // a countdown's slide: the words with the time large under them. end: when it reaches zero; now: fixed text, for a preview
  const cdSlide = (title, end, now, look) => { const L = look || {}, run = (o, sz) => ({ sz: sz * (+L.size || 100) / 100, c: L.color || '#ffffff', ...(L.font ? { f: L.font } : {}), b: 1, sh: 1, ...o }), big = end ? { t: '', cd: end } : { t: now };
    return { clear: true, w: 960, h: 540, text: title, img: null, bg: null, els: [{ x: 5, y: title ? 22 : 18, w: 90, h: 56, va: 'm', paras: [...(title ? [{ al: 'c', runs: [run({ t: title }, 44)] }] : []), { al: 'c', runs: [run(big, 130)] }] }] }; };
  const cdHtml = end => `<span class="cd" data-end="${+end}" style="font-variant-numeric:tabular-nums">${cdLeft(+end)}</span>`;
  // "[BRIDGE] [x3]" is one heading; some sites also run a line of chords straight into its words
  const tidyChart = t => t.replace(/^[ \t]*\[([^\]\n]+)\][ \t]*\[(x ?\d+)\][ \t]*$/gim, '[$1 $2]')
    .replace(/^([ \t]*(?:[A-G][#b]?(?:m|maj|sus|add|dim|aug)?\d*(?:\/[A-G][#b]?)?[ \t]+){3,})((?![A-G][#b]?(?:m|maj|sus|add|dim|aug)?\d*(?:[ \t\/]|$))[A-Z][a-z’']*[ ,]+[A-Za-z’']+.*)$/gm, (m, chords, words) => chords.trimEnd() + '\n' + words)
    // an optional chord written "(Bb)" on a line of chords
    .replace(/^([ \t]*(?:[A-G][#b]?[a-z0-9\/#]*[ \t]+)+)\(([A-G][#b]?[a-z0-9\/#]*)\)[ \t]*$/gm, '$1$2');
  function parseImport(text, filename) {
    const meta = { title: '', author: '', key: '' }, rest = [];
    for (const l of text.replace(/\r/g, '').split('\n')) {
      const m = l.match(/^\{(title|t|subtitle|st|artist|author|composer|key):\s*(.*)\}$/i);
      if (m) { const k = m[1].toLowerCase(), v = m[2].trim(); if (k === 'title' || k === 't') meta.title = v; else if (k === 'key') meta.key = v; else if (!meta.author) meta.author = v; continue; }
      rest.push(l);
    }
    let body = renumber(fixHeaders(dropNotes(tidyChart(rest.join('\n'))))).trim();
    const nums = usesNumbers(body);
    // only a bracketed CHORD means the chords are already placed; [x3] and [BRIDGE] do not
    const placed = /\[[A-G][#b]?(?:maj|min|m|M|sus|add|dim|aug|°|\+)?\d*(?:(?:sus|add|maj|b|#)\d+)*(?:\/[A-G][#b]?)?\]/.test(body) || (nums && /\[[#b]?[1-7][^\]\s]*\]/.test(body));
    if (!placed) body = toChordPro(body, nums);
    if (nums) body = fromNumbers(body, meta.key);
    // any section heading still in square brackets, such as [Bridge Tag] or [BRIDGE x3]
    body = body.replace(/^[ \t]*\[((?:verse|chorus|bridge|intro|outro|pre-?chorus|tag|turn|instrumental|interlude|ending|refrain)\b[^\]\n]*)\][ \t]*$/gim, '{c: $1}');
    body = body.split('\n').map(l => l.replace(/^[ \t]+(?=\S)/, '').replace(/^((?:\[[^\]]+\])+)[ \t]+(?=[^\s\[])/, '$1')).join('\n');   // websites often put a space before each line
    return { title: meta.title || filename.replace(/\.[^.]+$/, ''), author: meta.author, key: meta.key, body };
  }
  const DEG = ['1','b2','2','b3','3','4','b5','5','b6','6','b7','7'];
  const nash = (c, key) => { const k = keyInfo(key); if (k === null) return c;
    return c.replace(/^([A-G][#b]?)([^\/]*)(?:\/([A-G][#b]?))?$/, (m, r, q, b) => I[r] === undefined ? c : DEG[((I[r] - k) % 12 + 12) % 12] + q + (b && I[b] !== undefined ? '/' + DEG[((I[b] - k) % 12 + 12) % 12] : '')); };
  // main chord full size, extensions (2, 7, sus4, maj7...) as a small raised span; slash bass stays full size
  const fmt = c => { const m = /^([A-G][#b]?|[b#]?[1-7])(m(?!aj))?([^\/]*)(\/.*)?$/.exec(c); if (!m) return esc(c);
    return esc(m[1] + (m[2] || '')) + (m[3] ? '<span class="ex">' + esc(m[3]) + '</span>' : '') + esc(m[4] || ''); };
  const transposeText = (text, n, flat) => text.replace(/\[([^\]]+)\]/g, (m, c) => '[' + tr(c, n, flat) + ']');
  // two: with the second language under each line
  // ---- chords the music director has changed in the chart of the live song: { sec, from, to, at } (server/live.js). Changed ones carry a mark, so that every page can draw them differently
  const NEW = '\u0002';
  const chordsIn = sl => { const out = []; let n = 0; sl.forEach((s, i) => { if (starts(sl, i)) n = 0; for (const l of s.lines) for (const x of parseLine(l)) if (x.c) out.push({ i, sec: s.name, n: n++, c: x.c, t: x.t }); }); return out; };
  function swap(sl, swaps) {
    if (!swaps || !swaps.length) return sl; let n = 0;
    return sl.map((s, i) => { if (starts(sl, i)) n = 0; const mine = swaps.filter(x => x.sec === s.name), lines = s.lines.map(l => l.replace(/\[([^\]]+)\]/g, (m, c) => { const k = n++, x = mine.find(x => x.from === c && x.at === k) || mine.find(x => x.from === c && x.at === undefined); return x && x.to !== c ? '[' + NEW + x.to + ']' : m; })); return mine.length ? { ...s, lines } : s; });
  }
  function html(slide, n, show, flat, nk, two) {
    if (two && !show && slide.only) return said(slide).map(x => '<div class="ln">' + esc(x.t) + '</div>' + x.u.map(u => '<div class="ln l2">' + esc(u) + '</div>').join('')).join('');
    return slide.lines.map((l, i) => {
      const g = parseLine(l), under = two && slide.two ? slide.two[i].map(x => '<div class="ln l2">' + esc(x) + '</div>').join('') : '';
      if (!show) return '<div class="ln">' + esc(g.map(x => x.t).join('').trim()) + '</div>' + under;
      const items = [];
      g.forEach(x => (x.t.match(/\S+\s*|\s+/g) || ['']).forEach((p, k) => items.push([k ? '' : x.c, p])));
      return '<div class="ln c">' + items.map(([c, t]) => '<span class="sg"><i class="ch' + (c[0] === NEW ? ' nw' : '') + '">' + (c ? fmt(nk ? nash(c.replace(NEW, ''), nk) : (c[0] === NEW ? lent : tr)(c.replace(NEW, ''), n, flat)) : '&nbsp;') + '</i><b class="tx">' + (esc(t) || '&nbsp;') + '</b></span>').join('') + '</div>' + under;
    }).join('');
  }

  const parseSections = body => {
    const secs = []; let cur = null;
    for (const l of body.replace(/\r/g, '').split('\n')) {
      const h = l.match(/^\{(?:c|comment|sov|start_of_\w+):?\s*(.*)\}$/i);
      if (h) { cur = { label: h[1] || '', lines: [] }; secs.push(cur); continue; }
      if (/^\{.*\}$/.test(l) && !TR.test(l)) continue;
      if (!cur) { if (!l.trim()) continue; cur = { label: 'Verse 1', lines: [] }; secs.push(cur); }
      cur.lines.push(l);
    }
    return secs.map(s => ({ label: s.label, ...unweave(s.lines) }));
  };
  // ---- changing only the words of a section (the Simple layout). bare: its words, without chords and without lines that have chords only. reword: the new words, with every chord over the word it belonged to
  const noWords = l => /\[[^\]]+\]/.test(l) && !parseLine(l).some(x => x.t.trim()), wordsOf = l => parseLine(l).map(x => x.t).join('').trim();
  const bare = text => String(text || '').split('\n').filter(l => !noWords(l)).map(wordsOf).join('\n');
  function pairs(a, b) {   // which of a is which of b: the longest run of the same things in the same order
    const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), out = Array(n).fill(-1);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) if (a[i] === b[j]) out[i++] = j++; else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
    return out;
  }
  function rechord(line, words) {
    const segs = parseLine(line), old = segs.map(x => x.t).join(''), W = s => [...s.matchAll(/\S+/g)].map(m => ({ t: m[0].toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '') || m[0], a: m.index, z: m.index + m[0].length })), A = W(old), B = W(words), to = pairs(A.map(x => x.t), B.map(x => x.t)), put = [];
    let at = 0; for (const s of segs) { if (s.c) put.push([s.c, at]); at += s.t.length; }
    let low = 0; const spots = put.map(([c, o]) => {
      let i = A.findIndex(w => o <= w.z), n = words.length;   // the word it stands on, or the next one
      if (i >= 0) { let j = to[i]; if (j < 0) { let p = i; while (p >= 0 && to[p] < 0) p--; let q = i; while (q < A.length && to[q] < 0) q++; j = Math.min((p < 0 ? -1 : to[p]) + i - p, q < A.length ? to[q] : B.length - 1); }
        if (B[j]) n = to[i] >= 0 ? Math.min(B[j].z, B[j].a + Math.max(0, o - A[i].a)) : B[j].a; }
      return [c, low = Math.max(low, n)]; });
    let out = '', k = 0; for (const [c, n] of spots) { out += words.slice(k, n) + '[' + c + ']'; k = n; } return out + words.slice(k);
  }
  function reword(text, words) {
    const all = String(text || '').split('\n'), O = [], extra = {}; for (const l of all) if (noWords(l)) (extra[O.length - 1] = extra[O.length - 1] || []).push(l); else O.push(l);   // a line with chords only stays after the line it followed
    const N = String(words || '').replace(/\r/g, '').split('\n').map(l => l.trim()), was = O.map(wordsOf), to = pairs(was, N), from = Array(N.length).fill(-1); to.forEach((j, i) => { if (j >= 0) from[j] = i; });
    for (let i = 0, j = 0; i <= O.length; i++) if (i === O.length || to[i] >= 0) {   // between two lines that are the same: the changed ones, in order
      const end = i === O.length ? N.length : to[i]; let k = i - 1; while (k >= 0 && to[k] < 0) k--; const a = O.map((_, x) => x).slice(k + 1, i).filter(x => was[x]); for (; j < end; j++) if (N[j] && a.length) from[j] = a.shift(); j = end + 1; }
    const out = [...(extra[-1] || [])], left = Object.keys(extra).map(Number).filter(i => i >= 0).sort((a, b) => a - b); let seen = -1;
    N.forEach((l, j) => { const i = from[j]; out.push(i < 0 ? l : was[i] === l ? O[i] : rechord(O[i], l)); if (i > seen) seen = i; while (left.length && left[0] <= seen) out.push(...extra[left.shift()]); });
    for (const i of left) out.push(...extra[i]); return out.join('\n');
  }
  // the whole song as one text, for editing: headings are written [Verse 1]; a chord on a line of its own is not a heading
  const notHead = l => isChordLine(l) || isChordLine(l, true) || NCH.test(l) || /^x?\s*\d+\s*x?$/i.test(l);
  const toWhole = s => s.map(x => (notHead(x.label || 'Section') ? '{c: ' + x.label + '}' : '[' + (x.label || 'Section') + ']') + '\n' + x.text.trim()).join('\n\n');
  const fromWhole = t => parseSections(t.replace(/\r/g, '').split('\n').map(l => { const m = /^\s*\[([^\[\]]+)\]\s*:?\s*$/.exec(l); return m && !notHead(m[1].trim()) ? '{c: ' + m[1].trim() + '}' : l; }).join('\n'));
  const fromSections = s => s.map(x => '{c: ' + (x.label || 'Section') + '}\n' + weave(x.text.trim(), x.second)).join('\n\n');
  const toSections = text => {
    const t = renumber(toChordPro(dropNotes(text))); if (/^\{c:/im.test(t)) return parseSections(t);
    let n = 0; return t.split(/\n\s*\n/).filter(b => b.trim()).map(b => ({ label: 'Verse ' + (++n), text: b.trim() }));
  };
  const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ');
  const matchSlide = (body, q) => {
    const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return 0;
    let best = 0, bs = -1;
    live(body).forEach((s, i) => { const t = norm([...s.lines.map(l => parseLine(l).map(x => x.t).join('')), ...(s.two || []).flat(), ...(s.three || []).flat()].join(' ')), sc = w.filter(x => t.includes(x)).length; if (sc > bs) { bs = sc; best = i; } });
    return best;
  };

  const TYPES = ['Verse','Chorus','Pre-Chorus','Post-Chorus','Bridge','Tag','Intro','Interlude','Instrumental','Turnaround','Ending','Outro'];
  const splitLabel = l => {
    const m = /^(verse|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|tag|intro|outro|interlude|instrumental|turnaround|ending)\s*(\d+)?$/i.exec((l || '').trim());
    if (!m) return { type: 'Other', num: '', other: l || '' };
    const t = m[1].toLowerCase().replace(/^(pre|post).?chorus$/, '$1-chorus');
    return { type: TYPES.find(x => x.toLowerCase() === t), num: m[2] || '', other: '' };
  };
  const joinLabel = s => s.type === 'Other' ? s.other : s.type + (s.num ? ' ' + s.num : '');
  const color = n => { n = (n || '').toLowerCase();
    return /pre/.test(n) && /chorus/.test(n) ? '#a678e8' : /post/.test(n) && /chorus/.test(n) ? '#f0954a' : /chorus|refrain/.test(n) ? '#ef6f5e' : /verse/.test(n) ? '#4f8cff' : /bridge/.test(n) ? '#2fb8a0'
      : /tag|ending|coda/.test(n) ? '#e873b4' : /intro|outro|interlude|instrumental|turnaround/.test(n) ? '#7d8aa3' : '#8b93a1'; };
  // ---- OpenLP / OpenLyrics song file (.xml) -> song. Chords are <chord name="A"/> in front of the text; <br/> ends a line;
  // OpenLP's page-break <p/> becomes a blank line, which LAMP reads as a new slide. verseOrder is followed when the file has one.
  const unxml = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e.toLowerCase()] || (e[1] === 'x' || e[1] === 'X' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(+e.slice(1))));
  const OLTYPE = { v: 'Verse', c: 'Chorus', p: 'Pre-Chorus', b: 'Bridge', t: 'Tag', i: 'Intro', e: 'Ending', o: 'Other' };
  const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  // the key whose own chords (I IV V major; ii iii vi minor) cover most of the song; the first and last chord count extra
  function guessKey(body) {
    const cs = [...String(body).matchAll(/\[([A-G][#b]?)(m(?!aj))?[^\]\/]*(?:\/[^\]]*)?\]/g)].map(m => [I[m[1]], !!m[2]]).filter(c => c[0] !== undefined);
    if (!cs.length) return '';
    let best = -1, bk = 0;
    for (let t = 0; t < 12; t++) {
      let sc = 0;
      for (const [r, mi] of cs) { const d = (r - t + 12) % 12; if (mi ? [2, 4, 9].includes(d) : [0, 5, 7].includes(d)) sc++; }
      if (!cs[0][1] && cs[0][0] === t) sc += 2; if (!cs[cs.length - 1][1] && cs[cs.length - 1][0] === t) sc += 2;
      if (sc > best) { best = sc; bk = t; }
    }
    return ROOTS[bk];
  }
  function fromOpenLyrics(xml, filename) {
    const x = String(xml).replace(/^\uFEFF/, '');
    if (!/<song[\s>]/.test(x) || !/<lyrics[\s>]/.test(x)) throw new Error('not an OpenLP / OpenLyrics song file');
    const txt = s => unxml(String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    const props = (/<properties[^>]*>([\s\S]*?)<\/properties>/.exec(x) || [, ''])[1];
    const all = tag => [...props.matchAll(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'))].map(m => txt(m[1])).filter(Boolean);
    const titles = all('title'), authors = all('author');
    let key = all('key')[0] || '', hint = '';
    const order = (all('verseOrder')[0] || '').split(/[\s,]+/).filter(Boolean);
    const verses = {}, names = [];
    for (const m of x.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/g)) {
      const name = ((/\bname="([^"]*)"/.exec(m[1]) || [, ''])[1]).trim(), k = name.toLowerCase();
      if (!name || (verses[k] && verses[k].second)) continue;
      let t = [...m[2].matchAll(/<lines\b[^>]*>([\s\S]*?)<\/lines>/g)].map(a => a[1] + (/^<lines\b[^>]*\bbreak=/.test(a[0]) ? '<br/>' : '')).join('<br/>')   // break="optional": a new slide
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/\[=([A-Ga-g][#b]?m?)\]/g, (z, kk) => { hint = hint || kk; return ''; }).replace(/\[\]/g, '')   // OpenLP's "[=E]" marks the key
        .replace(/<chord\b([^>]*?)\/?>(?:<\/chord>)?/g, (z, a) => { const g = n => (new RegExp('\\b' + n + '="([^"]*)"').exec(a) || [, ''])[1]; const c = g('name') || g('root') + g('structure') + (g('bass') ? '/' + g('bass') : ''); return c ? '[' + unxml(c) + ']' : ''; })
        .replace(/<br\s*\/?>/gi, '\n').replace(/<p\b[^>]*\/>|<\/?p\b[^>]*>/gi, '\n').replace(/<comment>[\s\S]*?<\/comment>/gi, '').replace(/<[^>]+>/g, '');
      t = unxml(t).replace(/\r/g, '').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
      const mm = /^([a-z])(\d*)([a-z]?)$/i.exec(name);
      const label = mm && OLTYPE[mm[1].toLowerCase()] ? (OLTYPE[mm[1].toLowerCase()] === 'Other' && !mm[2] ? 'Other' : OLTYPE[mm[1].toLowerCase()] + (mm[2] ? ' ' + mm[2] + mm[3].toUpperCase() : '')) : name;
      if (verses[k]) { verses[k].second = t.replace(/\[[^\]]*\]/g, ''); continue; }   // the same verse again: its second language
      verses[k] = { label: joinLabel(splitLabel(label)), t }; names.push(k);
    }
    const seq = (order.length ? order.map(o => o.toLowerCase()).filter(o => verses[o]) : []).concat([]);
    const use = seq.length ? seq : names;
    if (!use.length) throw new Error('no lyrics in this file');
    const body = use.map(k => '{c: ' + verses[k].label + '}\n' + weave(verses[k].t, verses[k].second)).join('\n\n');
    if (!key && hint) key = hint;
    if (!key) key = guessKey(body);
    let title = titles[0] || filename.replace(/\.[^.]+$/, '');
    const alt = titles.slice(1).filter(a => a.toLowerCase() !== titles[0].toLowerCase());
    if (alt.length && titles[0] && !title.includes('(')) title += ' (' + alt.join(' / ') + ')';
    return { title, author: authors.join(', '), key, ccli: (all('ccliNo')[0] || '').replace(/\D/g, ''), tempo: (all('tempo')[0] || '').replace(/[^\d.]/g, ''), timesig: all('timeSignature')[0] || '', tags: all('theme').join(', '), body };
  }
  // ---- the same song in two files (a PDF and an OpenLP file, say): matched by CCLI number or title, and combined
  const normT=t=>String(t||'').toLowerCase().replace(/\(.*?\)/g,' ').replace(/[^a-z0-9]+/g,'');   // "10,000 Reasons (Bless The Lord)" and "10000 Reasons" match
  const sameSong=(a,b)=>(a.ccli&&b.ccli&&a.ccli===b.ccli)||(normT(a.title)&&normT(a.title)===normT(b.title));
  const hasChords=b=>/\[[^\]]+\]/.test(b);
  // the better copy of one song (chords first, then the fuller one, then the SongSelect PDF) is kept and filled in from the other
  function mergeSongs(a,b){const win=(x,y)=>{const cx=hasChords(x.body),cy=hasChords(y.body);if(cx!==cy)return cx;const lx=x.body.length,ly=y.body.length;if(Math.abs(lx-ly)>.15*Math.max(lx,ly))return lx>ly;return !!x._pdf||!y._pdf},[m,o]=win(a,b)?[a,b]:[b,a];
    for(const k of['key','ccli','tempo','timesig'])if(!m[k]&&o[k])m[k]=o[k];
    if((o.author||'').split(',').length>(m.author||'').split(',').length)m.author=o.author;
    if(o.tags)m.tags=[...new Set([...(m.tags||'').split(','),...o.tags.split(',')].map(x=>x.trim()).filter(Boolean))].join(', ');
    m._pdf=m._pdf||o._pdf;return m}
  // Text laid out from a CCLI SongSelect chord-sheet PDF -> song
  function fromSongSelect(text, filename) {
    // a lyrics file (.txt) names the writers at the end, alone on the line above the CCLI number; a chord sheet has them at the top
    const end = /\n[ \t]*\r?\n[ \t]*([^\n]{2,200}?)[ \t]*\r?\n(?=[ \t]*CCLI\s*Song\s*#?\s*\d)/i.exec(text);
    if (end && !/©|\bcopyright\b|\[/.test(end[1]) && !HD.test(end[1])) { const s = fromSongSelect(text.slice(0, end.index) + '\n\n' + text.slice(end.index + end[0].length), filename); return s.author ? s : { ...s, author: end[1].split('|').map(x => x.trim()).filter(Boolean).join(', ') }; }
    const L = dropNotes(text.replace(/\r/g, '').replace(/\t/g, '    ')).split('\n');
    let ccli = '', key = '', tempo = '', timesig = '', seen = 0;
    const junk = /(©|\bcopyright\b|for use solely|ccli\s*license|www\.|songselect|all rights reserved|used by permission|administered by)/i;
    let foot = false;   // below the copyright block: publisher lines that run on, "Title - 2" page labels
    const keep = L.filter(l => {
      const c = /CCLI\s*Song\s*#?\s*(\d+)/i.exec(l); if (c) { ccli = c[1]; foot = true; return false; }
      if (junk.test(l)) { foot = true; return false; }
      if (foot) { if (HD.test(l) || /\[/.test(l) || isChordLine(l) || isChordLine(l, true)) foot = false; else return false; }
      if (l.trim()) seen++;
      if (seen <= 10 && l.length < 90 && !isChordLine(l)) {   // header lines
        const tp = /\bTempo\b\s*[-–:]?\s*(\d{2,3})/.exec(l); if (tp) tempo = tempo || tp[1];
        const tm = /\bTime\b\s*[-–:]?\s*(\d{1,2}\/\d{1,2})/.exec(l); if (tm) timesig = timesig || tm[1];
        const k = /\bKey\b\s*[-–:]?\s*([A-G][#b]?m?)\b/.exec(l); if (k) { key = key || k[1]; return false; }
        if (/\b(Tempo|BPM)\b/.test(l)) return false;
      }
      return !/^\s*(page\s*)?\d+(\s*(of|\/)\s*\d+)?\s*$/i.test(l);
    });
    const isHead = l => HD.test(l) || /\[/.test(l) || isChordLine(l) || isChordLine(l, true);
    const first = keep.findIndex(l => l.trim()); let k = Math.max(first, 0) + 1;
    const head = [first >= 0 ? keep[first].trim() : ''];
    while (k < keep.length && !isHead(keep[k]) && head.length < 6) { if (keep[k].trim()) head.push(keep[k].trim()); k++; }
    const structured = k < keep.length && isHead(keep[k]);
    const author = structured ? (head.slice(1).find(l => !/^\(.*\)$/.test(l) && l.length < 200) || '').split('|').map(x => x.trim()).filter(Boolean).join(', ') : '';   // several artists: "A | B | C" -> "A, B, C"
    const rest = keep.slice(structured ? k : first + 1).join('\n'), nums = usesNumbers(rest);
    let body = renumber(toChordPro(rest, nums)).trim();
    if (nums) body = fromNumbers(body, key);
    body = body.replace(/^\{c: (.*)\}$/gm, (m, l) => '{c: ' + joinLabel(splitLabel(l === l.toUpperCase() ? l.toLowerCase().replace(/(^|[\s/&+-])([a-z])/g, (z, a, b) => a + b.toUpperCase()) : l)) + '}').split('\n').map(l => l.startsWith('{') ? l : joinHyphens(l)).join('\n');
    return { title: head[0] || filename.replace(/\.[^.]+$/, ''), author, key, ccli, tempo, timesig, body };
  }
  // ---- designed slides (imported PowerPoint or built in the slide editor): {w,h,bgc,bgi,els:[box|img]} drawn with CSS.
  // Positions are % of the slide; font sizes are points scaled with the slide height (cqh), so one slide looks the same at any size.
  const okc = c => /^(#[0-9a-fA-F]{3,8}|rgba?\([\d., ]+\)|[a-z]+)$/.test(c || '') ? c : '';
  const okg = c => /^(linear|radial)-gradient\([\w#%.,() -]+\)$/.test(c || '') ? c : '';
  const fam = f => String(f || '').replace(/[^\w \-.]/g, '').trim();
  // Slide CSS. q(pt) converts points to cqh.
  const N = v => +v || 0;   // a place or a size is a number, whatever the file says
  const url = f => `url('${esc(f).replace(/'/g, '%27')}')`;   // single quotes: this sits inside style="..."
  const ptq = H => pt => (pt / H * 100).toFixed(3) + 'cqh';
  const runCss = (r, q) => runBase(r, q) + (r.st ? `text-decoration:${r.u ? 'underline ' : ''}line-through;` : '') + (r.vs ? `vertical-align:${r.vs > 0 ? 'super' : 'sub'};font-size:${q(r.sz * .65)};` : '') + (r.sp ? `letter-spacing:${q(r.sp)};` : '') + (okc(r.hl) ? `background-color:${okc(r.hl)};` : '');
  const POLY = { triangle: '50% 0,100% 100%,0 100%', diamond: '50% 0,100% 50%,50% 100%,0 50%', rightArrow: '0 28%,60% 28%,60% 0,100% 50%,60% 100%,60% 72%,0 72%', star5: '50% 0,62% 36%,100% 38%,69% 61%,80% 98%,50% 76%,20% 98%,31% 61%,0 38%,38% 36%' };
  const runBase = (r, q) => `font-size:${q(r.sz)};color:${okc(r.c) || '#000'};${r.f ? `font-family:'${fam(r.f)}',system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif;` : ''}font-weight:${r.b ? 700 : 400};font-style:${r.i ? 'italic' : 'normal'};${r.u ? 'text-decoration:underline;' : ''}${r.up ? 'text-transform:uppercase;' : ''}${r.sp ? `letter-spacing:${q(r.sp)};` : ''}${r.sh ? `text-shadow:${q(r.sz * .04)} ${q(r.sz * .04)} ${q(r.sz * .08)} rgba(0,0,0,.6);` : ''}`;
  const paraCss = (p, q, nw) => {
    const r0 = p.runs[0] || { sz: 18 };
    return `margin:0;text-align:${({ c: 'center', r: 'right', j: 'justify' })[p.al] || 'left'};font-size:${q(r0.sz)};line-height:${p.lh ? q(p.lh) : ((p.ls || 1) * 1.2).toFixed(3)};white-space:${nw ? 'pre' : 'pre-wrap'};${p.sb ? `margin-top:${q(p.sb)};` : ''}${p.sa ? `margin-bottom:${q(p.sa)};` : ''}${p.ml ? `padding-left:${q(p.ml)};` : ''}${p.ind ? `text-indent:${q(p.ind)};` : ''}`;
  };
  const imgIn = (f, c, op) => { c = c || {}; const kx = 100 - (c.l || 0) - (c.r || 0), ky = 100 - (c.t || 0) - (c.b || 0);
    return `<img src="${esc(f)}" draggable="false" style="position:absolute;max-width:none;max-height:none;object-fit:fill;background:none;width:${(10000 / kx).toFixed(2)}%;height:${(10000 / ky).toFixed(2)}%;left:${(-(c.l || 0) * 100 / kx).toFixed(2)}%;top:${(-(c.t || 0) * 100 / ky).toFixed(2)}%;${op != null ? `opacity:${+op};` : ''}">`; };
  function richBox(s, file, ar, edit) {
    const W = N(s.w) || 960, H = N(s.h) || 540, q = ptq(H), fit = W / H >= (ar || 16 / 9) ? 'width:100%' : 'height:100%';
    const col = okg(s.bgc) ? '#ffffff' : s.clear ? 'transparent' : okc(s.bgc) || '#ffffff';
    // the reset stops the page around the slide (bold lyrics, centred text, shadows) leaking into the slide's own text
    let h = `<div class="rs" style="${fit};aspect-ratio:${W}/${H};background-color:${col};${okg(s.bgc) ? `background-image:${s.bgc};` : ''}font-weight:400;font-style:normal;text-shadow:none;line-height:normal;text-align:left;letter-spacing:normal;white-space:normal;">`;
    if (s.bgi && file(s.bgi)) h += `<div style="position:absolute;inset:0;background:${url(file(s.bgi))} center/cover no-repeat;${s.bgo != null ? `opacity:${+s.bgo};` : ''}"></div>`;
    (s.els || []).forEach((e, i) => {
      const pos = `left:${N(e.x)}%;top:${N(e.y)}%;width:${N(e.w)}%;height:${N(e.h)}%;${e.rot || e.fh || e.fv ? `transform:rotate(${N(e.rot)}deg);` : ''}`, d = (edit ? ` data-i="${i}"` : '') + (e.an ? ` data-e="${i}"` : '');
      if (e.t === 'img') {
        const f = file(e.img); if (!f) return;
        h += `<div class="re"${d} style="${pos}overflow:hidden;${e.geom === 'ellipse' ? 'border-radius:50%;' : ''}">${imgIn(f, e.crop, e.op)}</div>`; return;
      }
      const wpt = e.w / 100 * W, hpt = e.h / 100 * H, ins = e.ins || [0, 0, 0, 0];
      let st = pos + (e.fill && okg(e.fill) ? `background-image:${e.fill};` : e.fill && okc(e.fill) ? `background-color:${e.fill};` : '');
      if (e.ln) st += `border:${q(e.ln.w)} solid ${okc(e.ln.c) || '#000'};`;
      if (e.geom === 'ellipse') st += 'border-radius:50%;'; else if (e.geom === 'roundRect') st += `border-radius:${q(Math.min(wpt, hpt) * .1667)};`;
      else if (POLY[e.geom]) st += `clip-path:polygon(${POLY[e.geom]});`;
      if (e.shd) st += 'box-shadow:0 .9cqh 2.2cqh #0008;';
      st += `display:flex;flex-direction:column;justify-content:${({ t: 'flex-start', m: 'center', b: 'flex-end' })[e.va] || 'flex-start'};padding:${q(ins[1])} ${q(ins[2])} ${q(ins[3])} ${q(ins[0])};`;
      const pic = e.fimg && file(e.fimg) ? `<div style="position:absolute;inset:0;overflow:hidden;border-radius:inherit">${imgIn(file(e.fimg), e.crop, e.op)}</div>` : '';
      let n = 0, pi = 0, body = '';
      for (const p of e.paras || []) {
        n = p.bu === '#' ? n + 1 : 0;
        const r0 = p.runs[0] || { sz: 18 }, ind = p.ind || 0;
        const bu = p.bu ? `<span style="display:inline-block;min-width:${q(-ind || r0.sz * .8)};text-indent:0;${runCss(r0, q)}">${p.bu === '#' ? n + '.' : esc(p.bu)}</span>` : '';
        const runs = p.runs.map(r => r.cd ? `<span style="${runCss(r, q)}">${cdHtml(r.cd)}</span>` : r.t ? `<span style="${runCss(r, q)}">${esc(r.t).replace(/\n/g, '<br>')}</span>` : '').join('');
        body += `<div${e.an ? ` data-p="${pi++}"` : ''} style="position:relative;${paraCss(p, q, e.nw)}">${bu}${runs || '&nbsp;'}</div>`;
      }
      h += `<div class="re"${d} style="${st}">${pic}${body}</div>`;
    });
    return h + '</div>';
  }
  // ---- text style for songs and Bible passages. size is in points on a 1080p screen (96 = standard)
  const styleSize = st => ((st && +st.size) || 96) / 96;
  function textStyle(box, st) {
    st = st || {}; const s = box.style, side = { left: 'flex-start', right: 'flex-end' }[st.align];
    s.fontFamily = st.font ? JSON.stringify(st.font) + ', system-ui, sans-serif' : '';
    s.color = st.color || ''; s.fontWeight = st.bold === false ? '400' : ''; s.textTransform = st.caps ? 'uppercase' : '';
    s.textAlign = st.align || ''; s.alignItems = side || ''; s.justifyContent = { top: 'flex-start', bottom: 'flex-end' }[st.pos] || '';
    s.textShadow = st.shadow === false ? 'none' : '';
    [...box.children].forEach(x => { x.style.fontWeight = st.bold === false ? '400' : ''; });
  }
  // Shrink a box's text until every line fits on one line and the whole slide fits in the box (so "2 lines" really shows 2 lines)
  function fitLines(box, max, min, unit) {
    let f = max; box.style.fontSize = f + unit;
    const over = () => box.scrollHeight > box.clientHeight + 1 || [...box.children].reduce((a, c) => a + c.offsetHeight, 0) > box.clientHeight + 1 || [...box.children].some(c => c.offsetWidth > box.clientWidth + 1);
    const W = box.clientWidth, H = box.clientHeight;
    if (W && H && !box.classList.contains('ly')) {   // wrapped text does not scale in a straight line, so search
      if (!over()) return;
      let lo = min, hi = max;
      for (let n = 0; n < 9; n++) { const mid = (lo + hi) / 2; box.style.fontSize = mid + unit; if (over()) hi = mid; else lo = mid; }
      box.style.fontSize = lo + unit; return;
    }
    if (W && H) {   // text scales with its font size, so one measurement gives nearly the right size; a few small steps finish the job
      const w = Math.max(1, ...[...box.children].map(c => c.offsetWidth)), h = Math.max(1, box.scrollHeight);
      f = Math.max(min, max * Math.min(1, W / w, H / h)); box.style.fontSize = f + unit;
    }
    for (let n = 0; n < 40 && f > min && over(); n++) { f = Math.max(min, f * .97); box.style.fontSize = f + unit; }
  }
  // One size for a song (the smallest that fits every slide), measured once and remembered. It never drops below SONG_FLOOR of the chosen
  // size, so songs stay alike: a slide with an unusually long line shrinks on its own instead of dragging the whole song down
  const SONG_FLOOR = .8;
  const fitMemo = new Map();
  function fitSong(box, sl, max, min, unit, key) {
    const k = key + ':' + box.clientWidth + 'x' + box.clientHeight + unit; let f = fitMemo.get(k);
    if (f === undefined) {
      f = max; const keep = box.innerHTML;
      for (const s of sl) { box.innerHTML = html(s, 0, false, false, '', true); fitLines(box, max, min, unit); f = Math.min(f, parseFloat(box.style.fontSize)); }
      box.innerHTML = keep; if (fitMemo.size > 60) fitMemo.clear(); fitMemo.set(k, f);
    }
    fitLines(box, Math.max(f, max * SONG_FLOOR), min, unit);   // shrinks this slide only if it has to
  }
  // ---- transitions between presentation slides. '' = standard (the Fade box)
  const TRANS = [['fade', 'Cross-fade'], ['push', 'Push from right'], ['up', 'Push from bottom'], ['wipe', 'Wipe'], ['zoom', 'Zoom'], ['none', 'None (cut)']];
  const trans = (s, p) => (s && s.tr) || (p && p.tr) || '';
  const transTime = (s, p, fade) => fade || (s && s.tr && s.trd) || .7;   // the Fade box wins when it is set
  const FRAMES = {   // [outgoing, incoming]; a null outgoing layer stays still
    fade: [[{ opacity: 1 }, { opacity: 0 }], [{ opacity: 0 }, { opacity: 1 }]],
    push: [[{ transform: 'translateX(0)' }, { transform: 'translateX(-105%)' }], [{ transform: 'translateX(105%)' }, { transform: 'translateX(0)' }]],
    up: [[{ transform: 'translateY(0)' }, { transform: 'translateY(-105%)' }], [{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }]],
    wipe: [[{ clipPath: 'inset(0 0 0 0%)' }, { clipPath: 'inset(0 0 0 100%)' }], [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }]],
    zoom: [[{ opacity: 1 }, { opacity: 0 }], [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1)' }]]
  };
  // Move what a layer shows into a copy underneath it, so the old and new slide can be on screen together
  function ghost(layer) {
    [...layer.parentNode.children].forEach(x => x.classList.contains('ghost') && x.remove());
    const g = layer.cloneNode(false); g.removeAttribute('id'); g.classList.add('ghost');
    const pn = layer.parentNode;
    if (pn.classList.contains('mon') && !layer.classList.contains('full') && !layer.classList.contains('ly') && !layer.classList.contains('tx')) {   // Screens column: keep the outgoing text exactly where and as wide as it was, so it does not re-wrap while it fades
      const r = layer.getBoundingClientRect(), p = pn.getBoundingClientRect();
      Object.assign(g.style, { position: 'absolute', left: r.left - p.left + 'px', top: r.top - p.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0', padding: '0' });
    }
    g.append(...layer.childNodes); layer.before(g); return g;
  }
  function animate(old, layer, type, sec) {
    layer.getAnimations().forEach(a => a.cancel());
    const f = FRAMES[type]; if (!f) return old.remove();
    const o = { duration: sec * 1000, easing: type === 'fade' ? 'linear' : 'ease-in-out', fill: 'both' };
    // inside an isolated wrapper, "plus-lighter" gives a true cross-fade: no dip towards black half-way
    if (type === 'fade' && layer.parentNode.dataset.iso !== undefined) layer.style.mixBlendMode = 'plus-lighter';
    layer.animate(f[1], o).onfinish = function () { this.cancel(); layer.style.mixBlendMode = ''; };
    const a = old.animate(f[0], o); a.onfinish = a.oncancel = () => old.remove();
  }
  // ---- animations inside a designed slide (imported from PowerPoint). Each box may hold an:[{k,fx,out,dir,p,dl,d}]
  // k = which click shows it (0 = as the slide arrives), p = [first, last] paragraph, dl/d = delay and length in seconds
  // "Points on click": every line of text arrives on its own click (the top box of several is taken as the title)
  function reveal(s) {
    if (!s || !s.rv || !s.els) return s;
    const filled = p => p.runs.some(r => r.t.trim()), boxes = s.els.map((e, i) => ({ e, i })).filter(x => x.e.paras && x.e.paras.some(filled)).sort((a, b) => a.e.y - b.e.y || a.e.x - b.e.x);
    let k = 0; const an = new Map();
    for (const { e, i } of boxes.length > 1 ? boxes.slice(1) : boxes) an.set(i, e.paras.map((p, n) => filled(p) ? { k: ++k, fx: 'fade', d: .5, p: [n, n] } : null).filter(Boolean));
    return { ...s, els: s.els.map((e, i) => ({ ...e, an: an.get(i) })) };
  }
  const textHtml = s => { if (!s.rv) return esc(s.text || ''); let k = 0; return String(s.text || '').split('\n').map(l => l.trim() ? `<div data-l="${++k}">${esc(l)}</div>` : '<div>&nbsp;</div>').join(''); };
  const steps = s => {
    if (!s) return 0;
    if (s.img) return s.hold ? (s.stops && s.stops.length === 1 ? 0 : Math.max(1, (s.stops || []).length - 1)) : 0;   // one stop only = nothing changes, so no click   // animated slide: one click per still picture after the first
    if (!s.els) return s.rv ? String(s.text || '').split('\n').filter(l => l.trim()).length : 0;
    return reveal(s).els.reduce((m, e) => (e.an || []).reduce((n, a) => Math.max(n, a.k), m), 0);
  };
  const AWAY = { 1: '0 -110cqh', 2: '110cqw 0', 4: '0 110cqh', 8: '-110cqw 0' }, CLIP = { 1: 'inset(0 0 100% 0)', 2: 'inset(0 0 0 100%)', 4: 'inset(100% 0 0 0)', 8: 'inset(0 100% 0 0)' };
  try { if (typeof CSS !== 'undefined' && CSS.registerProperty) CSS.registerProperty({ name: '--fxp', syntax: '<number>', inherits: false, initialValue: '0' }); } catch (e) {}   // lets masks animate
  const mask = (img, size, rep) => ({ maskImage: img, maskSize: size || 'auto', maskRepeat: rep || 'no-repeat', WebkitMaskImage: img, WebkitMaskSize: size || 'auto', WebkitMaskRepeat: rep || 'no-repeat' });
  const maskFrames = m => [{ ...m, '--fxp': 0 }, { ...m, '--fxp': 1 }];
  const HORIZ = [10, 42, 37, 0];   // PowerPoint's own subtype numbers: horizontal bars / split
  function frames(a) {   // [hidden, shown]
    const d = a.dir || 0, hz = d === 0 || HORIZ.includes(d);
    if (a.fx === 'blinds') return maskFrames(hz ? mask('linear-gradient(to bottom,#000 calc(var(--fxp)*100%),transparent 0)', '100% 12.5%', 'repeat-y') : mask('linear-gradient(to right,#000 calc(var(--fxp)*100%),transparent 0)', '12.5% 100%', 'repeat-x'));
    if (a.fx === 'checker') return maskFrames(mask('conic-gradient(#000 25%,transparent 0 50%,#000 0 75%,transparent 0),linear-gradient(to right,#000 calc(var(--fxp)*100%),transparent 0)', '20cqh 20cqh,100% 100%'));   // squares appear in a chequerboard of wipes
    if (a.fx === 'wheel') return maskFrames(mask('conic-gradient(#000 calc(var(--fxp)*360deg),transparent 0)'));
    if (a.fx === 'wedge') return maskFrames(mask('conic-gradient(from calc(var(--fxp)*-180deg),#000 calc(var(--fxp)*360deg),transparent 0)'));
    if (a.fx === 'circle') return maskFrames(mask('radial-gradient(circle at 50% 50%,#000 calc(var(--fxp)*100%),transparent 0)'));
    if (a.fx === 'box') return [{ clipPath: 'inset(50% 50% 50% 50%)' }, { clipPath: 'inset(0% 0% 0% 0%)' }];
    if (a.fx === 'split') return hz ? [{ clipPath: 'inset(50% 0 50% 0)' }, { clipPath: 'inset(0 0 0 0)' }] : [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }];
    if (a.fx === 'diamond') return [{ clipPath: 'polygon(50% 50%,50% 50%,50% 50%,50% 50%)' }, { clipPath: 'polygon(50% -50%,150% 50%,50% 150%,-50% 50%)' }];
    if (a.fx === 'strips') return [{ clipPath: 'polygon(0 0,0 0,0 0)' }, { clipPath: 'polygon(0 0,250% 0,0 250%)' }];
    if (a.fx === 'stretch') return [{ transformOrigin: '0 50%', scale: '0 1' }, { transformOrigin: '0 50%', scale: '1 1' }];
    if (a.fx === 'grow') return [{ opacity: 0, scale: '.1', rotate: '-120deg' }, { opacity: 1, scale: '1', rotate: '0deg' }];
    if (a.fx === 'fly') return [{ translate: AWAY[a.dir] || AWAY[4] }, { translate: '0 0' }];
    if (a.fx === 'wipe') return [{ clipPath: CLIP[a.dir] || CLIP[8] }, { clipPath: 'inset(0 0 0 0)' }];
    if (a.fx === 'zoom') return [{ opacity: 0, scale: '.3' }, { opacity: 1, scale: '1' }];
    if (a.fx === 'up' || a.fx === 'down') return [{ opacity: 0, translate: a.fx === 'up' ? '0 7cqh' : '0 -7cqh' }, { opacity: 1, translate: '0 0' }];
    return [{ opacity: 0 }, { opacity: 1 }];
  }
  // Show a slide as it looks after `step` clicks; `run` plays the animations belonging to that click
  // emphasis and motion paths: how they play, and how the shape is left afterwards
  const at = ([x, y]) => `${x * 100}cqw ${y * 100}cqh`;
  const emFrames = a => a.fx === 'path' ? (a.path || []).map(p => ({ translate: at(p) })) : a.fx === 'spin' ? [{ rotate: '0deg' }, { rotate: a.by + 'deg' }]
    : a.fx === 'size' ? [{ scale: '1 1' }, { scale: a.sx + ' ' + a.sy }] : a.fx === 'teeter' ? [0, -4, 4, -4, 4, 0].map(d => ({ rotate: d + 'deg' })) : a.fx === 'dim' ? [{ filter: 'opacity(1)' }, { filter: 'opacity(.5)' }] : [{ scale: '1' }, { scale: '1.08' }, { scale: '1' }];
  const emRest = a => a.fx === 'path' && (a.path || []).length ? { translate: at(a.path[a.path.length - 1]) } : a.fx === 'spin' ? { rotate: (a.by % 360) + 'deg' } : a.fx === 'size' ? { scale: a.sx + ' ' + a.sy } : a.fx === 'dim' ? { filter: 'opacity(.5)' } : {};
  function build(root, s, step, run, wait) {
    const v = s && s.hold && root.querySelector('video');
    if (v) {   // `stops` are the times where the video rests; click k plays from stop k-1 to stop k
      clearInterval(v._w); const tok = v._f = (v._f || 0) + 1;
      const set = () => {
        const end = Math.max(0, v.duration - .05), at = k => { const t = stopAt(s, k); return t < 0 ? end : Math.min(t, end); };
        const goto = t => { if (Math.abs(v.currentTime - t) > .1) v.currentTime = t; };   // a needless seek makes the picture blink
        if (run && step) {
          goto(at(step - 1)); v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
          if (s.stops && s.stops.length > 1) {
            const to = at(step), stop = () => { clearInterval(v._w); v.pause(); if (v.currentTime - to > .25) v.currentTime = to; };   // rests where it is, without jumping back
            if (v.requestVideoFrameCallback) { const f = (now, meta) => { if (v._f !== tok || !v.isConnected) return; if (meta.mediaTime >= to - .02) stop(); else v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
            else v._w = setInterval(() => { if (v._f !== tok || !v.isConnected || v.currentTime >= to - .02) { clearInterval(v._w); if (v._f === tok) stop(); } }, 30);
          }
        } else { v.pause(); goto(at(step)); }
      };
      if (v.readyState) set(); else v.addEventListener('loadedmetadata', set, { once: true });
    }
    if (s && !s.els) root.querySelectorAll('[data-l]').forEach(n => { n.getAnimations().forEach(x => x.cancel()); const k = +n.dataset.l; n.style.visibility = !s.rv || k <= step ? '' : 'hidden';
      if (run && k === step) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: (wait || 0) * 1000, fill: 'backwards' }); });
    ((reveal(s) || {}).els || []).forEach((e, i) => {
      const box = e.an && root.querySelector(`.re[data-e="${i}"]`); if (!box) return;
      const targets = new Map();
      for (const a of e.an) for (const n of a.p ? [...box.querySelectorAll('[data-p]')].filter(x => +x.dataset.p >= a.p[0] && +x.dataset.p <= a.p[1]) : [box]) (targets.get(n) || targets.set(n, []).get(n)).push(a);
      targets.forEach((list, n) => {
        n.getAnimations().forEach(x => x.cancel());
        const done = list.filter(a => a.k <= step), seen = done.filter(a => !a.em), last = seen[seen.length - 1], first = list.find(a => !a.em), shown = last ? !last.out : !first || !!first.out;
        n.style.visibility = shown ? '' : 'hidden';
        if (list.some(a => a.em)) {
          n.style.rotate = n.style.scale = n.style.translate = n.style.filter = '';
          for (const a of done) if (a.em) {
            if (!run || a.k !== step) Object.assign(n.style, emRest(a));
            else if (emFrames(a).length > 1) n.animate(emFrames(a), { duration: Math.max(1, (a.d || 1) * 1000), delay: ((wait || 0) + (a.dl || 0)) * 1000, easing: 'ease-in-out', fill: 'both' }).onfinish = function () { Object.assign(n.style, emRest(a)); this.cancel(); };
          }
        }
        if (!run || !last || last.k !== step) return;
        const f = frames(last), o = { duration: Math.max(1, (last.d || 0) * 1000), delay: ((wait || 0) + (last.dl || 0)) * 1000, easing: 'ease-out', fill: 'both' };
        if (!last.out) n.animate(f, o).onfinish = function () { this.cancel(); };
        else { n.style.visibility = ''; n.animate([f[1], f[0]], o).onfinish = function () { n.style.visibility = 'hidden'; this.cancel(); }; }
      });
    });
  }
  // ---- video frames, what comes next, and swapping slides without a flash
  const stopAt = (s, step) => s.stops && s.stops.length > 1 ? s.stops[Math.min(step, s.stops.length - 1)] : s.stops && s.stops.length === 1 ? s.stops[0] : step ? -1 : 0;   // -1 = last frame
  // ---- the one place that turns a designed, picture or video slide into a page's own picture of it: the projector, Screens, Live,
  // added screens and phones all call this, so a change here reaches every one of them. '' = a slide of words only
  const files = p => id => p && p.files && p.files[id] ? '/media/' + p.files[id] : '';   // a presentation's own pictures, by id
  function picture(s, file, ar, o) {   // o: { im: a newer copy of the picture, step: null = as it arrives, attrs, sound }
    o = o || {}; if (s.els) return richBox(reveal(s), file, ar);
    const m = o.im || s.im; if (!m) return '';
    return m.type === 'video' ? vid(m.file, s, o.step || 0, o.attrs, o.sound) : `<img src="/media/${esc(m.file)}"${o.attrs || ''}>`;
  }
  // `sound` is for the projector: it starts the video itself, with its sound
  function vid(file, s, step, attrs, sound) {
    const t = s.hold ? stopAt(s, step) : null;
    return `<video src="/media/${esc(file)}${t !== null && t >= 0 ? '#t=' + (t || .001) : ''}"${t !== null ? ` data-t="${t}"` : sound ? '' : ' autoplay'} preload="auto"${sound ? '' : ' muted'} playsinline${s.loop ? ' loop' : ''}${attrs || ''}></video>`;
  }
  // the next press of Next: another click on this slide, or else the following slide before any click
  const upNext = (p, i, step) => step < steps(p.slides[i]) ? { s: p.slides[i], i, step: step + 1 } : p.slides[i + 1] ? { s: p.slides[i + 1], i: i + 1, step: 0 } : null;
  // where a slide or picture really is inside its box, without the black bars beside it. Words have the whole box. For the pointer (showDot in msg.js, and the remote)
  const slideRect = box => {
    const b = box.getBoundingClientRect(), e = box.querySelector('.rs') || box.querySelector('img,video'); if (!e) return b; const r = e.getBoundingClientRect(), w = e.naturalWidth || e.videoWidth, h = e.naturalHeight || e.videoHeight;
    if (!w || !h || e.style.objectFit === 'fill' || !r.width) return r.width ? r : b; const k = Math.min(r.width / w, r.height / h); return { left: r.left + (r.width - w * k) / 2, top: r.top + (r.height - h * k) / 2, width: w * k, height: h * k };
  };
  const stage = html => { const d = document.createElement('div'); d.innerHTML = html; return d; };
  // null when there is nothing to load, otherwise a promise for when every picture and video frame can be painted
  function ready(box, ms) {
    const jobs = [], pic = src => { const i = new Image(); i.src = src; jobs.push(i.decode().catch(() => {})); };
    box.querySelectorAll('img').forEach(i => jobs.push(i.decode().catch(() => {})));
    box.querySelectorAll('[style*="url("]').forEach(e => { for (const m of e.getAttribute('style').matchAll(/url\(["']?([^"')]+)/g)) pic(m[1]); });
    // a video holds a copy of its first picture as its own background, so it never shows black while it starts up
    const keep = v => { try { const c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * v.videoHeight / v.videoWidth) || 360; const g = c.getContext('2d'); g.drawImage(v, 0, 0, c.width, c.height);
      const px = g.getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < px.length; i += 388) if (px[i] + px[i + 1] + px[i + 2] > 36) lit++; if (!lit) return;   // an all-black copy would be the flash itself
      v.style.background = `url(${c.toDataURL('image/jpeg', .8)}) center/contain no-repeat`; } catch (e) {} };
    box.querySelectorAll('video').forEach(v => jobs.push(new Promise(ok => {
      const done = () => { keep(v); ok(); };
      const go = () => { const t = v.dataset.t; if (t === undefined) return v.hasAttribute('data-live') ? done() : ok(); const to = t < 0 ? Math.max(0, v.duration - .05) : +t; if (Math.abs(v.currentTime - to) < .05 && v.readyState >= 2) return done(); v.addEventListener('seeked', done, { once: true }); v.currentTime = to; };
      v.addEventListener('loadeddata', go, { once: true }); v.addEventListener('error', ok, { once: true });
    })));
    return jobs.length ? Promise.race([Promise.all(jobs), new Promise(ok => setTimeout(ok, ms || 1500))]) : null;
  }
  const whenReady = (box, fn, ms) => { const w = ready(box, ms); if (w) w.then(fn); else fn(); };
  // Put new content into `el` without a gap: the new content goes in at once, but a frozen copy of the old stays on top until the
  // new one has been painted (two frames), then it is removed, or faded out over `sec` seconds. A picture that was ready but not yet
  // painted used to show the background for a moment (the blink on screens and phones). Players (YouTube, live video) are never moved.
  function handover(el, nodes, sec) {
    const old = [...el.childNodes];
    el.replaceChildren(...nodes);
    if (!nodes.length || !old.some(n => n.nodeType === 1) || !el.isConnected || el.hidden || el.querySelector('iframe')) return;
    if (old.some(n => n.nodeType === 1 && (n.matches('iframe,video[data-live]') || n.querySelector('iframe,video[data-live]')))) return;
    // words only (songs, plain text): nothing has to be decoded or painted, so there is nothing to wait for
    const plain = !el.querySelector('.vis,img,video,iframe,svg,[style*="url("]');
    if (plain && !(sec > 0)) return;
    const g = el.cloneNode(false); g.setAttribute('data-hand', '');
    // a see-through box (the Next box is 45%) must not have two layers stacked, or it flashes brighter for a moment:
    // keep the new layer all but invisible until the old one goes
    const o = +getComputedStyle(el).opacity, dim = o < 1; if (dim) el.style.opacity = '0.01';
    if (getComputedStyle(el).position !== 'absolute') Object.assign(g.style, { position: 'absolute', left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: el.offsetWidth + 'px', height: el.offsetHeight + 'px', margin: '0' });
    Object.assign(g.style, { pointerEvents: 'none' });   // no z-index: the copy sits exactly where the box is in the stack, so borders, labels and the flash edge stay above it
    g.append(...old); el.after(g);
    const rm = () => g.remove();
    // a new video has painted once it has presented a frame (a Canva slide is a video held on one picture)
    const vids = [...el.querySelectorAll('video')].filter(v => v.requestVideoFrameCallback);
    const painted = Promise.race([Promise.all(vids.map(v => new Promise(ok => v.requestVideoFrameCallback(() => ok())))), new Promise(ok => setTimeout(ok, 600))]);
    const frames = new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 40))));
    (plain ? Promise.resolve() : Promise.all([painted, frames])).then(() => {
      if (dim) el.style.opacity = '';
      if (sec > 0) { const t = { duration: sec * 1000, easing: 'linear' }; g.animate([{ opacity: dim ? o : 1 }, { opacity: 0 }], { ...t, fill: 'forwards' }).onfinish = rm; if (dim) el.animate([{ opacity: 0.01 }, { opacity: o }], t); }
      else rm();
    });
  }
  // YouTube: the iframe is taller than the picture and clipped, so its title and buttons sit outside what is shown
  const ytTag = (id, cq, loop) => `<div style="position:relative;overflow:hidden;flex:none;${cq ? 'width:min(100cqw,177.78cqh);height:min(56.25cqw,100cqh)' : 'width:100%;aspect-ratio:16/9'}"><iframe data-live src="https://www.youtube.com/embed/${esc(id)}?enablejsapi=1&autoplay=1&mute=1&controls=0&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&cc_load_policy=0${loop ? '&loop=1&playlist=' + esc(id) : ''}" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" style="position:absolute;left:0;top:50%;width:100%;height:calc(100% + 220px);transform:translateY(-50%);border:0;pointer-events:none"></iframe></div>`;
  const ytSend = (f, func, args = []) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  const ytWatch = f => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');   // makes the player report its position
  if (typeof addEventListener === 'function') addEventListener('message', e => {
    if (typeof e.data !== 'string' || !/youtube\.com$/.test(new URL(e.origin).hostname)) return;
    let d; try { d = JSON.parse(e.data); } catch { return; }
    if (d.event !== 'infoDelivery' || !d.info) return;
    for (const f of document.querySelectorAll('iframe[data-live]')) if (f.contentWindow === e.source) {
      if (d.info.currentTime !== undefined) { f._t = d.info.currentTime; f._at = Date.now(); }
      if (d.info.duration) f._d = d.info.duration; if (d.info.playerState !== undefined) f._ps = d.info.playerState;
    }
  });
  // A Media-tab video on a screen or phone follows the projector: the server keeps its position (`pos` at time `since`), so a
  // device that was asleep, or joins late, jumps back into step. `now()` is the server's clock.
  function follow(root, o, blank, now) {
    now = now || Date.now; const on = o.play && !blank, pos = d => { let p = (o.pos || 0) + (on ? (now() - (o.since || now())) / 1000 : 0); if (d > 0) p = o.loop ? p % d : Math.min(p, d - .05); return Math.max(0, p); };
    root.querySelectorAll('iframe[data-live]').forEach(f => {
      if (!f._hook) { f._hook = 1; f.addEventListener('load', () => [800, 2500, 6000].forEach(ms => setTimeout(() => { ytWatch(f); ytSend(f, 'mute'); ytSend(f, 'unloadModule', ['captions']); ytSend(f, on ? 'playVideo' : 'pauseVideo'); }, ms))); }
      ytWatch(f); ytSend(f, 'mute'); ytSend(f, on ? 'playVideo' : 'pauseVideo');
      const e = pos(f._d || 0), cur = f._t === undefined ? null : f._t + (on && f._ps === 1 ? (Date.now() - f._at) / 1000 : 0);
      if (cur !== null && Math.abs(cur - e) > 1.2 && (f._d || !o.loop)) ytSend(f, 'seekTo', [e, true]);
    });
    root.querySelectorAll('video[data-live]').forEach(v => {
      v.muted = true; v.loop = !!o.loop; const d = v.duration || 0, e = pos(d);
      if (d && Math.abs(v.currentTime - e) > (on ? .7 : .25)) v.currentTime = e;
      if (on) { if (v.paused && !v.ended) v.play().catch(() => {}); } else v.pause();
    });
  }
  const richText = s => (s.els || []).filter(e => e.paras).map(e => e.paras.map(p => p.runs.map(r => r.t).join('')).join('\n')).join('\n\n');
  // a looping background joins in where it already is on the other screens (`since` = when it started, by LAMP's clock)
  function joinLoop(v, since, now) { const go = () => { const d = v.duration; if (!d || !isFinite(d) || !since) return; const t = ((now || Date.now()) - since + (Date.now() - t0)) / 1000 % d, off = Math.abs(v.currentTime - t); if (Math.min(off, d - off) > .4) v.currentTime = t; }, t0 = Date.now(); if (v.readyState) go(); else v.addEventListener('loadedmetadata', go, { once: true }); }
  // a slide as a whole again: everything on it, whatever `build` had hidden or moved
  function whole(root) { root.querySelectorAll('[data-e],[data-p],[data-l]').forEach(n => { n.getAnimations().forEach(x => x.cancel()); for (const k of ['visibility', 'rotate', 'scale', 'translate', 'filter']) n.style[k] = ''; }); }
  // LAMP sends the slides of the live presentation once, and after that only that they are the same (server/index.js). false: this page does not have them, so it connects again
  let held = null; const deck = m => { if (!m.presV || !m.pres) return true; if (m.pres.slides) { held = { v: m.presV, pres: m.pres }; return true; } if (!held || held.v !== m.presV) return false; m.pres = { ...held.pres }; return true; };
  // LAMP was updated while this page stayed open, or the browser had kept an old script: the page opens itself again, once for each build
  const mine = r.document && r.document.currentScript && (/[?&]b=(\w+)/.exec(r.document.currentScript.src) || [])[1]; const fresh = m => { if (!m.build || !mine || m.build === mine || r.location.protocol === 'https:' && r.navigator.standalone !== true) return true;   /* on the secure address a page that opens itself again would land on the browser's warning; the app is there only when the phone trusts it */ try { if (sessionStorage.lbuild === m.build) return true; sessionStorage.lbuild = m.build; } catch { return true; } r.location.reload(); return false; };
  // an iPad that slept, or a Wi-Fi that dropped, can leave a line that looks open and carries nothing. Quiet for 8 s: ask the time; no answer in 5 s: begin again (v3.6). Call it when the line has its handlers
  const watch = w => {
    let heard = Date.now(), asked = 0; const born = heard, hear = w.onmessage; w.onmessage = e => { heard = Date.now(); hear.call(w, e); };
    const stop = () => { clearInterval(t); r.document.removeEventListener('visibilitychange', wake); }, drop = () => { stop(); const c = w.onclose; w.onmessage = w.onopen = w.onclose = () => {}; try { w.close(); } catch {} c(); };
    const ask = () => { asked = Date.now(); w.send(JSON.stringify({ type: 'time', t: asked })); }, look = (ms = 5000) => { const now = Date.now(); if (w.readyState > 1) return stop(); if (w.readyState < 1) return now - born > 12000 ? drop() : 0; if (asked > heard) { if (now - asked >= ms) drop(); } else if (now - heard > 8000) ask(); };
    const t = setInterval(look, 2500), wake = w.sure = () => { if (r.document.hidden || w.readyState !== 1) return; ask(); setTimeout(() => look(2000), 2100); }; r.document.addEventListener('visibilitychange', wake);
  };
  const PADS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];   // the keys of the pad
  r.Chords = { PADS, watch, fresh, deck, lent, moved, chordsIn, swap, bare, reword, inLang, langPair, setPair, said, plain, plan, hasTongue, files, picture, joinLoop, whole, live, parts, short, bgOf, slideKey, slideBg, arrange, readOrder, starts, sections, place, findPlace, left, talkLook, soonAt, clockAt, slideRect, cdHtml, cdSlide, off: 0, HEADING, toWhole, fromWhole, giveSecond, ytTag, ytWatch, stopAt, vid, upNext, stage, whenReady, handover, follow, textStyle, styleSize, sameSong, mergeSongs, normT, fromOpenLyrics, guessKey, joinHyphens, reveal, textHtml, usesNumbers, fromNumbers, dropNotes, steps, build, fitLines, fitSong, TRANS, trans, transTime, ghost, animate, richBox, richText, runCss, paraCss, ptq, fmt, transposeText, nash, TYPES, splitLabel, joinLabel, color, fromSongSelect, parseSections, fromSections, toSections, matchSlide, esc, tr, useFlat, diatonic, variations, isChordLine, toChordPro, parseLine, slides, parseImport, html };
})(window);
