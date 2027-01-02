// The music director's voice: hold the button (or tap it once), say a few words, let go. LAMP listens through this computer's microphone, or the one of the MD's own phone or tablet (public/ear.js), and only while the button is down (listener/listen.swift, "hold").
// understand() turns the words into one of the things the MD could also press. It knows a small, fixed list, and does nothing when it is not sure.
const mic = require('./mic'), { C } = require('../lib/pdf'), Spoken = require('../public/spoken'), ears = require('../lib/listen');
const NUM = { one: 1, won: 1, two: 2, too: 2, three: 3, four: 4, five: 5, six: 6, sick: 6, seven: 7, for: 4, free: 3, first: 1, second: 2, third: 3, fourth: 4, last: 0 };
const KIND = { verse: /^V\d*$/, 'pre-chorus': /^Pre-C\d*$/, chorus: /^C\d*$/, bridge: /^B\d*$/, tag: /^Tag\d*$/i, intro: /^Intro\d*$/i, outro: /^(Outro|End)\d*$/i, interlude: /^(Int|Inst|Turn)\d*$/, turnaround: /^Turn\d*$/, refrain: /^Ref\d*$/ };
const FILL = /\b(okay|ok|so|lets|let us|please|everybody|everyone|band|guys|were|we are|we|will|going|gonna|go|take it|take|sing|play|do|hit|the|to|into|in|it|us|just|and|then|after this|after that|after|now|straight away|right away)\b/g;
const SAY = [[/^(lower|soft|softer|softly|quiet|quieter|quietly|gentle|gently|smaller|bring down|come down|drop|drop down|drop out|pull back|strip back|strip down|hold back|ease off|back off|down|low|(a )?(bit |little |lot )?less|play less)$/, 'Lower'], [/^(higher|loud|louder|bigger|lift|lift up|bring up|build|build up|build more|big|full|full band|all in|all|everything|up|high|(a )?(bit |little |lot )?more|play more)$/, 'Higher'], [/^(speed up|fast|faster|quicker|pick up|pick up pace|push|push (tempo|pace)|too slow|bit faster|little faster|a (bit|little) faster)$/, 'Speed up'], [/^(slow down|slower|slow|too fast|dragging|relax|bit slower|little slower|a (bit|little) slower|ease tempo)$/, 'Slow down'], [/^(last time|one last time|last one|final time|last round|one final time)$/, 'Last time'], [/^(wrap up|wrap|finish|finish up|finish here|end|ending|end here|end song|close|stop here|land|land here|big finish)$/, 'Wrap up']];

// text -> { do, ... } or null. at: { parts, now (the section that is live), key, songs: [{ k, title }], later }
function understand(text, at) {
  let s = ' ' + String(text || '').toLowerCase().replace(/['’]/g, '').replace(/♯/g, ' sharp ').replace(/♭/g, ' flat ').replace(/\b([a-g])#/g, '$1 sharp').replace(/\b([a-g])(\d)\b/g, '$1 $2').replace(/\b([a-g])2([a-g])\b/g, '$1 to $2').replace(/[^a-z0-9/]+/g, ' ').trim() + ' ';
  for (const [a, b] of [[/\b(pre|free|3) ?(chorus|course|corus)\b/g, 'pre-chorus'], [/\b(score us|core us|course|corus|chorous|cores|choruses)\b/g, 'chorus'], [/\b(versus|vs|verses|worse)\b/g, 'verse'], [/\b(bridges|british)\b/g, 'bridge'], [/\b(target|tar it|t it|tagged)\b/g, 'tag'], [/\b(minor|miner|mynah|mina)\b/g, 'minor'], [/\b(minima|minimum|miners)\b/g, 'minor'], [/\bturn(ed)? around\b/g, 'turnaround'], [/^ pre $/, 'pre-chorus'], [/^ (oh true|all true|out row|outer|outre) $/, 'outro'], [/^ (under|and do|un do) $/, 'undo'], [/^ (rap|red|wake|rip) up $/, 'wrap up']]) s = s.replace(a, b);
  s = s.replace(/ (?:can|could|shall|should) (?:we|you|i)(?= )| (?:can )?or (?:not|cannot)(?= )/g, ' ').replace(/ (?:lah|leh|lor|ah|hor|eh|um|uh|er|pls|can)(?= )/g, ' ');   // "can we do the chorus lah"
  s = s.trim().replace(/\b(diminish|diminishes|diminishing|dim)\b/g, 'diminished').replace(/\b(flap|flats|flatten)\b/g, 'flat').replace(/\b(flat|sharp) (sixth|seventh)\b/g, (m, a, b) => a + ' ' + (b === 'sixth' ? 6 : 7)); if (!s) return null;
  // LAMP has just asked which of several chords is meant: "the first one", "second and third", "number two", "all of them"
  if (at.which) { const n = order(s.replace(/ (one|ones|chord|chords)$/, '')); if (/^(all|both|every|everywhere)( of)?( them| the)?( ones?)?$/.test(s) || n) return { do: 'nth', ...(n ? { nth: n } : { all: true }) }; }
  { const t = Spoken.plain(text).split(' ').length > 2 && song(text, at, .86); if (t && (t.do === 'hop' || t.sure && !SECTION.test(Spoken.plain(t.title)))) return t; }   // a whole title is clearer than a word in it: "can we do Verse of Praise"
  if (/^(undo|undo that|cancel|cancel that|never mind|scratch that)$/.test(s)) return { do: 'undo' };
  if (/^(go|yes|go ahead|do it|confirm)$/.test(s)) return { do: 'yes' };
  if (/^((back to )?(the )?(original|normal) chords?|(back )?to (the )?chart|(the )?chart)$/.test(s)) return { do: 'chart' };
  { const m = /^(?:turn )?(start|stop|on|off)?(?: the)? ?(?:metronome|click|click track)(?: (start|stop|on|off))?$/.exec(s), w = m && (m[1] || m[2]); if (w) return { do: 'metro', on: w === 'start' || w === 'on' }; }
  const digits = x => x.replace(/\b[a-z]+\b/g, w => w in NUM && NUM[w] ? String(NUM[w]) : w), pad = {}; for (const c of C.diatonic(at.key || 'C')) pad[parseInt(C.nash(c, at.key || 'C'))] = c;
  // v3.5: one of the band who has just asked something: "tell the keys yes", "answer the drummer wait"
  { const m = /^(?:tell|answer) (?:the )?(.+)$/.exec(s), by = { drummer: 'drums', drum: 'drums', keyboard: 'keys', keyboardist: 'keys', pianist: 'keys', piano: 'keys', guitarist: 'guitar', bassist: 'bass', base: 'bass', singer: 'vocals', singers: 'vocals', vocal: 'vocals' }, w = m && m[1].split(' '); if (w) for (let i = Math.min(3, w.length - 1); i > 0; i--) { const q = w.slice(0, i).join(' '), y = (at.names || []).find(x => [q, by[q]].includes(x.name.toLowerCase())); if (y) { const t = w.slice(i).join(' ').replace(/^(?:that|to) /, ''); return { do: 'answer', k: y.k, name: y.name, text: { okay: 'OK', ok: 'OK' }[t] || t[0].toUpperCase() + t.slice(1) }; } } }
  // the key of the whole band: "up a tone", "take it up a key", "key of A", "original key"
  { const q = s.replace(/^(?:(?:okay|ok|so|lets|let us|now|please|and|then|everybody|everyone|band|guys|we|will|going to|gonna) )+/, '').replace(/ (?:please|now|after this|next|everybody|everyone|this time|for the (?:last|next) (?:chorus|verse|part|one))$/, ''), U = '(?:tones?|steps?|keys?|semi ?tones?|half ?steps?|half ?tones?|whole ?steps?|whole ?tones?)', V = '(?:go|take it|take us|bring it|move|move it|shift|shift it|modulate|transpose|transpose it|change key|change the key|key change|raise it|raise the key|lower it|lower the key|key)';
    if (/^(?:(?:go |change |take it )?(?:back )?(?:to |in )?(?:the )?(?:original|normal|first|old|songs own|own) key|key back)$/.test(q)) return { do: 'key', home: true };
    if (/^(?:(?:stay|keep|keep it|remain) in (?:this|the same|the) key|(?:no|cancel|cancel the|stop the|forget the) key change|same key)$/.test(q)) return { do: 'key' }; if (/^(?:change (?:the )?key anyway|change (?:it )?anyway)$/.test(q)) return { do: 'key', go: true };
    let m = new RegExp('^(?:' + V + ' )?(up|down|higher|lower)(?: by)?(?: (a|an|one|half|whole|two|2|1|three|3))?(?: (?:a |of a )?(half|whole))? ?(' + U + ')$').exec(q) || new RegExp('^(raise|lower)(?: it| the key)?(?: by)? (a|an|one|half|whole|two|2|1|three|3)(?: (half|whole))? ?(' + U + ')$').exec(q);
    if (m) { const half = /semi|half/.test(q), n = { two: 2, 2: 2, three: 3, 3: 3 }[m[2]] || 1; return { do: 'key', by: (/down|lower/.test(m[1]) ? -1 : 1) * n * (half || /^keys?$/.test(m[4]) && !/whole/.test(q) ? 1 : 2) }; }   // "up a key" = a semitone, "up a step" = a whole one
    if (/^(?:key change|change (?:the )?key|modulate|modulation|(?:key|modulate|modulation) up|lift the key)$/.test(q)) return { do: 'key', by: 1 }; if (/^(?:key|modulate) down$/.test(q)) return { do: 'key', by: -1 };
    m = /^(?:(?:go|change|switch|move|modulate|transpose|take it|play|play it|do it)? ?(?:it )?(?:to|in|into)? ?(?:the )?key ?(?:of|to|is)?|(?:modulate|transpose)(?: it)? to) (?:the key of )?([a-g])(?: (sharp|flat))?$/.exec(q); if (m) return { do: 'key', to: m[1].toUpperCase() + (m[2] ? m[2] === 'sharp' ? '#' : 'b' : '') }; }
  // round and round: "loop this", "loop the bridge", "keep going", "let it go"
  { const q = s.replace(/^(?:(?:okay|ok|so|lets|let us|now|please|and|just|then|everybody|we|will) )+/, '').replace(/ (?:please|for now|everybody|guys|until i say(?: so)?|over and over|round and round)$/, '');
    if (/^(?:stop (?:the )?(?:loop|looping|repeating|vamping)|(?:end|leave|break|exit|cancel|no more) (?:the )?loop(?:ing)?|move on|moving on|carry on|on we go|let(?: it)? go|go on|out of (?:the|this) loop|loop off)$/.test(q)) return { do: 'loop', on: false };
    if (/^(?:(?:loop|vamp|vamp on|hold|stay on|stay in|keep repeating|keep on|keep playing|keep singing|keep doing|repeat)(?: on)?(?: (?:this|that|it|here|this (?:part|section|bit|one)|the (?:part|section)))|loop|looping|loop on|vamp|stay here|stay there|hold here|keep going|keep looping|keep it going|keep repeating|keep on going|round and round|over and over)$/.test(q) && !/^repeat (?:this|that|it|the|here)/.test(q)) return { do: 'loop', on: true };
    const m = /^(?:loop|vamp|vamp on|keep repeating|keep on|keep singing|keep playing|stay on|stay in|hold) (?:the |on the )?(verse|pre-chorus|chorus|bridge|tag|intro|outro|interlude|instrumental|turnaround|refrain)(?: (?:number )?(\w+))?$/.exec(q), p = m && pick({ instrumental: 'interlude' }[m[1]] || m[1], m[2] ? +(NUM[m[2]] || m[2]) || 0 : 0, m[2] ? at : { ...at, sung: [at.now, ...(at.sung || [])] }); if (p) { const own = !m[2] && (at.parts || []).find(x => x.name === at.now), same = own && KIND[{ instrumental: 'interlude' }[m[1]] || m[1]].test(C.short(own.name)); return same || p.name === at.now ? { do: 'loop', on: true } : { do: 'cue', tok: p.tok, name: p.name, now: /\b(now|straight away|right away)\b/.test(s) || !at.later, loop: true }; } }
  if (/^(?:(?:okay|ok|so|lets|now|please|can you) )*(?:give (?:us|me|them) a )?count(?: (?:us|me|it|them|everybody|everyone|the band))?(?: (?:in|off|down))?(?: please)?$/.test(s) && /\b(in|off|down|give|us|me)\b/.test(s)) return { do: 'countin' };
  // one chord: a number in the key, or a letter -> [the chord, how many words it took]
  const chord = w => {
    let i = 1, root = '', q, odd = ''; w = [...w]; let took = 0; if (['flat', 'sharp', 'diminished'].includes(w[0]) && (/^[1-7]$/.test(w[1] || '') || (w[0] === 'diminished' && /^[a-g]$/.test(w[1] || '')))) { odd = w.shift(); took = 1; }   // "flat 7", "diminished 2"
    if (/^[1-7]$/.test(w[0] || '')) { const c = pad[w[0]], m = /^([A-G][#b]?)(m|dim)?/.exec(c); root = m[1]; q = m[2] || ''; if (!odd && w[1] === 'flat' && !/^[1-7]$/.test(w[2] || '')) { odd = 'flat'; i++; } if (odd === 'flat' || odd === 'sharp') { root = C.tr(root, odd === 'flat' ? -1 : 1, odd === 'flat'); q = ''; } }
    else if (/^[a-g]$/.test(w[0] || '')) { root = w[0].toUpperCase(); if (w[i] === 'sharp' || w[i] === 'flat') root += w[i++] === 'sharp' ? '#' : 'b'; q = ''; } else return null;
    let said = false; if (w[i] === 'minor' || w[i] === 'major') { q = w[i++] === 'minor' ? 'm' : ''; said = true; }
    if (odd === 'diminished') q = 'dim'; else if (w[i] === 'diminished') { q = 'dim'; i++; }
    let x = ''; if (w[i] === 'seventh' || ((said || /^[a-g]$/.test(w[0])) && w[i] === '7')) { x = w[i - 1] === 'major' ? 'maj7' : '7'; i++; } else if (w[i] === 'sus' || w[i] === 'suspended') { i++; x = 'sus4'; q = ''; if (w[i] === '4') i++; else if (w[i] === '2') { x = 'sus2'; i++; } }
    let b = ''; if (w[i] === 'over' || w[i] === 'slash') { const y = chord([w[i + 1], ...(['sharp', 'flat'].includes(w[i + 2]) ? [w[i + 2]] : [])]); if (y) { b = /^[A-G][#b]?/.exec(y[0])[0]; i += 1 + y[1]; } }
    return [root + q + x + (b && b !== root ? '/' + b : ''), i + took];
  };
  // the chord that is chosen on the MD's page: "change this chord", "change this chord to six minor", "make it a five"
  { const m = /^(?:(?:change|swap|replace|make|turn) )?(?:(?:this|that|the) (?:chord|cord|one)|it|this|that|(?:change|swap|replace) (?:chord|cord|a chord))(?: (?:to|two|2|for|into|with|as)?(?: ?(?:a|the))? ?(.+))?$/.exec(s); if (m && /chord|cord|one|change|make|swap|replace|turn/.test(s)) { if (!m[1]) return { do: 'which' }; const v = digits(m[1]).split(' '), b = chord(v); if (b && b[1] === v.length) return { do: 'this', to: b[0] }; } }
  // one chord for another: "change the first D to G", "last D to G", "change all the Ds to G", "change the D on mountains to G", "D to G in the chorus"
  { const o = {}; let q = s.replace(/ (?:in|of) (?:the )?(verse|pre-chorus|chorus|bridge|tag|intro|outro|interlude|turnaround|refrain)(?: (?:number )?(\w+))?$/, (m, k, n) => { const v = n ? +digits(n) : 0, p = (!v && KIND[k].test(C.short(at.now || '')) && { name: at.now }) || pick(k, v, at); if (!p) return m; o.sec = p.name; return ''; });
    q = q.replace(/ (everywhere|every time|all of them)$/, () => { o.all = true; return ''; });
    const m = /^(?:change|swap|make|replace|turn|play)(?: the)? (.+?) (?:to|into|with|becomes) (?:the |a )?(.+)$/.exec(q) || /^(?:change|swap|make|replace|turn|play)(?: the)? (.+?) (?:two|2|for|as) (?:the |a )?(.+)$/.exec(q) || /^(?:the )?(.+?) (?:to|into|becomes) (?:the )?(.+)$/.exec(q); if (m) {
    let f = m[1].replace(/^(all|every|each)(?: of)?(?: the| those)? /, () => { o.all = true; return ''; }); if (o.all) f = f.replace(/^([a-g])s\b/, '$1');
    f = f.replace(/ (?:on|at|under|above) (?:the )?(?:words? )?(.+)$/, (x, t) => { o.word = t; return ''; }).replace(/ number (\w+)$/, (x, t) => { const n = order(t); if (n) o.nth = n; return n ? '' : x; });
    f = f.replace(/^((?:first|second|third|fourth|fifth|last|final|1st|2nd|3rd|4th|5th)(?: and (?:the )?(?:first|second|third|fourth|fifth|last|final|1st|2nd|3rd|4th|5th))*)(?: one)? /, (x, t) => { o.nth = order(t); return ''; }).replace(/ chords?$/, '');
    const w = digits(f).split(' '), v = digits(m[2]).split(' '), a = chord(w), b = chord(v); if (a && b && a[1] === w.length && b[1] === v.length) return { do: 'swap', from: a[0], to: b[0], ...o }; } }
  const now = /\b(now|straight away|right away)\b/.test(s), later = /\b(after this|after that|then|after)\b/.test(s), when = now ? true : later ? false : !at.later;
  let times = 1; const r = s.replace(/\b(?:once|1 time)\b/g, ' ').replace(/^(?:double|the double) (?=chorus|bridge|tag|verse)/, () => { times = 2; return ''; }).replace(/ (?:(twice|thrice)|(two|2|three|3|four|4) (?:more )?times|times (two|2|three|3|four|4))(?= |$)/, (x, a, b, c) => { times = a ? a === 'twice' ? 2 : 3 : +NUM[b || c] || +(b || c); return ''; })
    .replace(/\b(?:back to|over to|skip to|jump to|straight to|head to|move to|move on to|switch to|end (?:on|with)|finish (?:on|with)|start (?:on|with|from)|from|ready for|here comes|coming up|we are at|time for|give me|give us|i want|we want|id like|on to|onto|bring (?:us|it|me) (?:back )?to|take (?:us|it|me) (?:back )?to|return to)\b/g, ' ').replace(/\b(?:one last|one final|very last)\b/g, 'last').replace(FILL, ' ').replace(/\s+/g, ' ').trim(), many = times > 1 ? { times } : {};
  for (const [re, t] of SAY) if (re.test(r)) return { do: 'say', t };
  if (/^(next|next slide|next one|forward|forwards)$/.test(r)) return { do: 'step', d: 1 }; if (!/\bto\b/.test(s) && /^(back|previous|previous slide|go back|back one|one back|last slide)$/.test(r)) return { do: 'step', d: -1 };
  if (/^(again|repeat|repeat that|repeat this|one more|one more time|once more|same|same again|(repeat )?(this |that )?(section|part)( again)?)$/.test(r)) { const p = at.parts.find(p => p.name === at.now); return p ? { do: 'cue', tok: p.tok, name: p.name, now: when, ...many } : null; }
  if (/^((from )?top|beginning|start|start over|start again|over again)$/.test(r) && at.parts[0]) return { do: 'cue', tok: at.parts[0].tok, name: at.parts[0].name, now: when };
  { const m = /^(?:(?:repeat|next|last|another|final|back|on|one more) )*(first|second|third|fourth)? ?(verse|pre-chorus|chorus|bridge|tag|intro|outro|ending|interlude|instrumental|instruments|solo|turnaround|refrain)(?: (?:number )?(\w+))??(?: (?:again|one more time|once more|repeat|next))*$/.exec(r);
    if (m && (!m[3] || /^\d$/.test(digits(m[3].replace(/^to$/, 'two').replace(/^for$/, 'four'))))) {
      const n = m[1] ? NUM[m[1]] : m[3] ? +digits(m[3]) : 0, kind = { ending: 'outro', instrumental: 'interlude', instruments: 'interlude', solo: 'interlude' }[m[2]] || m[2], p = pick(kind, n, at) || (/\b(verse|chorus|bridge) (to|for)\b/.test(s) && 0); return p ? { do: 'cue', tok: p.tok, name: p.name, now: when, ...many } : null; } }
  { const w = digits(r.replace(/\bchords?\b/g, ' ').trim()).split(/\s+/), l = []; let i = 0; while (i < w.length) { const c = chord(w.slice(i)); if (!c) break; l.push(c[0]); i += c[1]; } if (i === w.length && l.length && l.length < 9 && !(l.length === 1 && w[0] === 'a' && w.length === 1)) return { do: 'chords', list: l, row: l.length > 1 }; }
  // a song by its name, however it is asked for: "can we do Still Waters", "next one Silver Road" (spoken.js). Songs of the service come before the rest of the library
  return song(text, at, .62);
}
const SECTION = /^(?:the |a |one |two |three |four |last |first |\d )*(?:verse|chorus|bridge|tag|intro|outro|refrain|ending|pre chorus|prechorus|interlude)(?: \w+)?$/;
function song(text, at, least) {
  const list = [...(at.songs || []).map(x => ({ ...x, here: true })), ...(at.library || [])]; if (!list.length) return null; const w = Spoken.wish(text, list, true); if (!w || w.it) return null;
  if (w.do === 'next' || w.do === 'back') return { do: 'hop', d: w.do === 'next' ? 1 : -1 }; if (w.n < least || w.weak && !w.sure) return null;
  const x = w.hit || w.some[0]; return { do: 'song', ...(x.k ? { k: x.k } : { id: x.id }), title: x.title, sure: w.sure, ...(w.hit ? {} : { unsure: true }) };
}
// "first", "second and last", "number two" -> [1], [2, 0], [2]; 0 is the last one
const ORD = { first: 1, '1st': 1, one: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3, fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5, last: 0, final: 0 };
const order = t => { const l = t.replace(/\b(the|number|one(?= (and|$)))\b/g, w => w === 'one' && /^(the |number )*one$/.test(t) ? w : '').trim().split(/ +and +| +/).filter(Boolean).map(w => /^[1-9]$/.test(w) ? +w : ORD[w]); return l.length && l.length < 5 && l.every(n => n !== undefined) ? l : null; };
// the section meant by its kind: by number if one was said; otherwise the next verse, or the chorus (bridge, tag…) that is sung or was sung last
function pick(kind, n, at) {
  const all = (at.parts || []).filter(p => KIND[kind] && KIND[kind].test(C.short(p.name))); if (!all.length) return null;
  if (n) return all.find(p => +(/(\d+)$/.exec(C.short(p.name)) || [])[1] === n) || (n === 1 && !/\d$/.test(C.short(all[0].name)) ? all[0] : null);
  const i = all.findIndex(p => p.name === (at.sung || [at.now]).find(x => all.some(p => p.name === x))); return kind === 'verse' ? all[Math.min(i + 1, all.length - 1)] : all[Math.max(i, 0)];
}

// "verse two" often comes back as "first two", "th 2" or "+2" (tried with Apple's recogniser in six accents, v4.5.0), which would be the chords 1 and 2. With a verse of that number in the song, it is the verse. "One three" and a number alone stay chords
function versed(text, at) {
  const m = /^\W*(?:(?:go|back|now|to|the|and) )*(?:(?:first|1st|firstse|fast|purse|curse|horse|nurse|worst|burst|verst|vers|versed|force|just|th)\W+|\+ ?)(two|too|to|2|three|free|tree|3|four|for|4|five|5)((?: (?:now|next|again|please))*)\W*$/i.exec(String(text)); if (!m || at.which) return text;   // which: LAMP has just asked "first, last, all…?"
  const n = +({ two: 2, too: 2, to: 2, three: 3, free: 3, tree: 3, four: 4, for: 4, five: 5 }[m[1].toLowerCase()] || m[1]); return (at.parts || []).some(p => new RegExp('^V' + n + '$').test(C.short(p.name))) ? 'verse ' + n + m[2] : text;
}

// Two recognisers listen (listener/listen.swift), and each may offer several ways to hear the same words. list: [[text, weight]]; the meaning with the most behind it wins, so that a word one of them missed is saved by the other
const WHOLE = ['chorus', 'verse', 'bridge', 'minor', 'intro', 'interlude', 'outro', 'turnaround', 'pre-chorus', 'instrumental'];
const mend = t => String(t).toLowerCase().replace(/[a-z-]{3,}/g, w => WHOLE.find(v => v !== w && v.startsWith(w)) || w);   // cut off by letting go too soon: "last chor"
// a word or phrase that sounds like one LAMP knows ("change discord" = "change this chord"). Only tried when nothing was understood as it was heard
const KNOWN = ['change', 'chorus', 'verse', 'bridge', 'tag', 'intro', 'outro', 'interlude', 'turnaround', 'pre-chorus', 'instrumental', 'this chord', 'chord', 'again', 'minor', 'major', 'after this', 'two minor', 'three minor', 'six minor', 'verse one', 'verse two', 'verse three', 'last chorus', 'chorus again', 'original', 'original chords', 'metronome', 'slow down', 'speed up', 'wrap up', 'last time', 'next', 'undo', 'lower', 'higher', 'play more', 'play less', 'diminished', 'flat seven', 'flat six', 'loop', 'loop this', 'keep going', 'count us in', 'key change', 'up a tone', 'up a semitone', 'original key', 'move on', 'chorus twice'];
const PLAIN = new Set([...KNOWN.flatMap(k => k.split(' ')), 'to', 'the', 'a', 'now', 'go', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'stop', 'start', 'back', 'from', 'top', 'into', 'and', 'with']);
const sound = w => w.replace(/^ch(?=or|r)|(?<=\W|s)ch(?=or)/g, 'k').replace(/dge?|sh|ch|[jszx]/g, 's').replace(/x/g, 'ks').replace(/th|[dt]/g, 't').replace(/[ckqg]/g, 'k').replace(/[bpfv]/g, 'p').replace(/[mn]/g, 'n').replace(/[^skptnlr]/g, '').replace(/(.)\1+/g, '$1');
const apart = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] !== b[j - 1])); r = n; } return r[b.length]; };
const like = (a, b) => { const x = sound(a), y = sound(b), p = a.replace(/\W/g, ''), q = b.replace(/\W/g, ''); return y.length < 2 ? 0 : (1 - apart(x, y) / Math.max(x.length, y.length)) / 2 + (1 - apart(p, q) / Math.max(p.length, q.length)) / 2; };
function guess(text) {
  const w = String(text).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9-]+/g, ' ').trim().split(' '), out = []; if (w.length > 7) return ''; let i = 0, n = 0;
  while (i < w.length) {
    let top = null; for (let k = 1; k <= 3 && i + k <= w.length; k++) { const s = w.slice(i, i + k); if (s.every(x => PLAIN.has(x) || /\d/.test(x))) continue; for (const v of KNOWN) { const q = like(s.join(' '), v) + k * .01; if (q > .7 && (!top || q > top.q)) top = { q, k, v }; } }
    if (top) { out.push(top.v); i += top.k; n++; } else out.push(w[i++]);
  } return n ? out.join(' ') : '';
}
function best(list, at) {
  const by = new Map(); let top = null;
  for (const [text, weight] of list) for (const [t, k] of [[versed(text, at), 1], [mend(text), .5]]) {
    if (k < 1 && t === String(text).toLowerCase()) continue; const p = understand(t, at); if (!p) continue;
    const id = JSON.stringify(p), o = by.get(id) || { p, n: 0 }; o.n += weight * k * (/^\W*[a-g](\W+(do|go|to))*\W*$/i.test(t) ? .3 : p.do === 'swap' ? 1.3 : 1); by.set(id, o); if (!top || o.n > top.n) top = o;   // one letter alone may be the start of a longer word: "B" of "bridge"
  }
  // one of them heard only the number, the other heard the verse too: nobody hears "verse" in a chord
  if (top && top.p.do === 'chords') { const v = [...by.values()].filter(o => o.p.do === 'cue' && /^V\d/.test(C.short(o.p.name))).sort((a, b) => b.n - a.n)[0]; if (v && top.p.list.length < 3) top = v; }
  if (!top) for (const [text] of list) { const g = guess(text), p = g && understand(g, at); if (p && p.do !== 'song') return p; }
  return top && top.p;
}

// ---- the button. tell(message): to every device that is signed in as the MD
function make({ db, live, md, tell }) {
  const S = live.state; let child = null, ready = false, why = '', here = 0, away = false, alone = false, idle = 0, cur = null, next = null, press = 0, back = null, ask = null, choose = null;
  const wanted = () => { const c = db.setGet('remote', {}); return !!(ears.canHold && (c.md || c.lead) && c.voice); }, status = () => ({ can: ears.canHold, add: ears.status().add, ready, why });
  const write = o => { try { child.stdin.write(JSON.stringify(o) + '\n'); } catch {} };
  const at = later => {
    const s = S.song, sl = s ? C.live(s.body, S.lps) : [], sung = sl.slice(0, S.slide + 1).filter(x => !x.empty).map(x => x.name).reverse();
    return { parts: s ? C.parts(s.src || s.body) : [], now: sung[0], sung, key: s && (s.key || C.guessKey(s.body)) || 'C', songs: md.list().items.filter(x => x.t === 'song').map(x => ({ k: x.k, title: x.title })), library: db.songIndex().map(x => ({ id: x.id, title: x.title })), later, names: md.names ? md.names() : [], which: !!choose && choose.until > Date.now() };
  };
  function stop() { mic.done('voice'); const c = child; child = null; ready = false; cur = next = null; if (c) { try { c.stdin.end(); } catch {} c.kill(); } }
  function start(get) {
    if (child || !ears.canHold) return; why = '';
    alone = away; const c = child = ears.open(['en', 'hold', ...(alone ? ['far'] : []), ...(get ? ['get'] : [])]); let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
    const failed = w => { if (child !== c) return; stop(); why = w; tell({ type: 'voice', on: false, bad: w.split(':')[0] }); };
    c.stdout.on('data', d => {
      if (child !== c) return; const l = (rest + d).split('\n'); rest = l.pop();
      for (const x of l) {
        let m; try { m = JSON.parse(x); } catch { continue; }
        if (m.mic) { mic.want('voice', o => child === c && c.stdin.writableLength < 2e6 && write(o), w => failed(w)); continue; } if (m.error) return failed(m.error + (m.say === 'get' ? ':get' : '')); if (m.ready) { ready = true; why = ''; if (cur) open(); } else if (m.getting) why = 'getting';
        else if (m.done) { const o = cur; if (o && o.shut && (m.n === undefined || m.n === o.n)) setTimeout(() => cur === o && act(), 70); } else { if (Array.isArray(m.d)) also(m); if (m.t !== undefined) hear(String(m.t), m.f); }
      }
    });
    c.on('error', () => failed('device')); c.on('exit', () => failed('device'));
  }
  // the microphone is open only while MD voice is on and an MD's device is connected (and for a moment after it is ticked, so that macOS can ask for permission)
  function sync(get) { clearTimeout(idle); if (!wanted()) return stop(); if (get) { if (why) stop(); start(get === 'get'); } else if (here) start(); if (!here) { idle = setTimeout(() => !here && stop(), 30000); idle.unref(); } }
  // n: how many MD's devices; app: all of them use their own microphone, so this computer's is left alone
  const connected = (n, app = false) => { if (app !== away && n) { away = app; if (child && !cur) stop(); } if (n !== here || (n && !child)) { here = n; sync(); } };
  // sound from the MD's own microphone: 16 kHz, 16 bits, one channel
  function sound(b) { const o = next || cur; if (!o || !o.far || o.shut || b.length > 64000) return; const m = { pcm: b.toString('base64') }; if (o.opened) write(m); else if (o.snd.length < 80) o.snd.push(m); }

  const words = o => (o.sure + ' ' + o.soft).trim();
  // the second opinions: the other recogniser's words (settled so far + ways to hear the rest), and other ways to hear Apple's settled words
  function also(m) { const o = cur; if (!o) return; const l = m.d.slice(0, 6).map(String); if (m.t !== undefined) return void (o.more = l); o.two = l.map(x => (o.kept + ' ' + x).trim()); if (m.e) o.kept = o.two[0] || o.kept; }
  function hear(t, f) {
    const o = cur; if (!o) return; if (!f) o.soft = t; else if (o.shut && o.soft) return void (o.alt = t); else { o.sure = (o.sure + ' ' + (t.length >= o.soft.length * .7 ? t : o.soft)).trim(); o.soft = ''; }   // when the button is let go, Apple's settled words are often worse than those just before ("Go to verse 2." became ". to."): kept as a second opinion only
    tell({ type: 'voice', on: !o.shut, text: words(o), ...(next ? { next: true } : {}) });
  }
  function open() { const o = cur; if (o.opened) return; o.opened = true; const s = at(); write({ words: ['chorus', 'pre-chorus', 'verse', 'verse two', 'bridge', 'tag', 'intro', 'outro', 'turnaround', 'one', 'four', 'five', 'six minor', 'two minor', 'four to six minor', 'chorus again', 'last chorus', 'again', 'slow down', 'undo', 'change this chord', 'first', 'second', 'last', 'all', 'flat seven', 'flat six', 'two diminished', 'play more', 'play less', 'loop this', 'keep going', 'move on', 'count us in', 'key change', 'up a tone', 'up a semitone', 'original key', 'chorus twice', ...s.names.map(x => 'tell the ' + x.name), ...(s.key ? NOTES(s.key) : []), ...s.parts.map(p => p.name), 'can we do', 'next song', ...s.songs.map(x => x.title), ...s.library.slice(0, 60).map(x => x.title)] }); write({ open: true, ...(o.far ? { far: true } : {}) }); for (const m of o.snd) write(m); o.snd = []; tell({ type: 'voice', on: true, text: '' }); if (o.tap) o.t = setTimeout(() => cur === o && close(), 2600); }
  function close() { const o = cur; if (!o || o.shut) return; if (!o.opened) { cur = null; return tell({ type: 'voice', on: false }); } o.shut = true; clearTimeout(o.t); write({ open: false, n: o.n }); o.t = setTimeout(() => cur === o && act(), 1200); }
  const fresh = b => ({ n: ++press, sure: '', soft: '', kept: '', two: [], more: [], snd: [], far: !!b.far, pick: b.pick && typeof b.pick === 'object' ? { sec: String(b.pick.sec || ''), from: String(b.pick.from || ''), ...(Number.isInteger(b.pick.at) ? { at: b.pick.at } : {}) } : null, later: !!b.later, tap: !!b.tap, lead: !!b.lead });
  // on: the button goes down (tap: it was only touched, so listen for a moment and stop by itself); !on: it is let go; drop: the finger slid away
  function talk(b) {
    if (!wanted()) return;
    // pressed again while the last words are still being worked out: this press waits its turn (a fraction of a second), and keeps its sound
    if (cur && cur.shut) { if (b.on) { if (!next) next = fresh(b); } else if (next && b.drop) { next = null; tell({ type: 'voice', on: false }); } else if (next && b.tap) next.tap = true; else if (next) next.let = true; if (b.on || !b.drop || next) return; }
    if (b.drop) { const o = cur; cur = null; if (o) { clearTimeout(o.t); if (o.opened && !o.shut) write({ open: false, n: o.n }); } return tell({ type: 'voice', on: false }); }
    if (b.tap && cur && !cur.shut && !b.on) { const o = cur; o.tap = true; if (o.opened) { clearTimeout(o.t); o.t = setTimeout(() => cur === o && close(), 2300); } return; }   // it turned out to be a tap
    if (!b.on) return close(); if (cur) return cur.tap ? close() : undefined;
    cur = fresh(b); if (why || (alone && !b.far)) { if (alone && !b.far) away = false; stop(); cur = fresh(b); } start(); if (ready) open(); else tell({ type: 'voice', on: true, wait: true, text: '' });
  }
  function act() { const o = cur; cur = null; if (!o) return; clearTimeout(o.t); done(words(o), o.later, [...o.two.map((x, i) => [x, i ? .8 : 2.5]), ...(o.alt ? [[o.alt, 1]] : []), ...o.more.map(x => [x, .5])], o.pick, o.lead); if (next && !cur) { cur = next; next = null; if (ready) { open(); if (cur.let) close(); } else start(); } }
  function done(text, later, others = [], pick = null, lead = false) {
    let p = best([...(text ? [[text, 3]] : []), ...others], at(later)); if (!text && others.length) text = others[0][0]; const say = (a, b, x = {}) => tell({ type: 'voice', on: false, text, a, b, ...x, ...(next ? { next: true } : {}) }); if (!p) return say(text ? 'Not understood' : 'Nothing was heard', '', { miss: true });
    if (lead && ['chords', 'chart', 'swap', 'this', 'which', 'nth', 'key', 'metro', 'countin'].includes(p.do)) return say('Chords, key and tempo are the MD’s', '', { miss: true });   // the worship leader's page has none
    if (pick && p.do === 'chords' && !p.row) p = { do: 'this', to: p.list[0] };   // a chord is chosen on the page: the one that is said takes its place
    if (p.do === 'nth') { p = { ...choose, ...p, do: 'swap' }; }
    if (p.do === 'swap' && S.song) {   // the same chord may be there several times: only the one that is meant changes, and LAMP asks when it cannot tell
      const f = md.find(p), low = x => x.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').trim(); if (f.error) return say(f.error, '', { miss: true }); let l = f.l;
      if (p.word) { const t = low(p.word).split(' ')[0], y = l.filter(x => low(x.t).split(' ')[0] === t); if (y.length === 1) p.nth = [l.indexOf(y[0]) + 1]; }
      if (p.nth) { const y = p.nth.map(n => l[n ? n - 1 : l.length - 1]); if (y.some(x => !x)) return say('There are only {} of them', String(l.length), { miss: true, open: 'chords' }); l = y; }
      else if (l.length > 1 && !p.all) { choose = { sec: f.sec, from: f.from, to: p.to, until: Date.now() + 20000 }; return say('Which {}? First, last, all…', f.from, { open: 'chords', which: { sec: f.sec, from: f.from, to: p.to } }); }
      p = { ...p, sec: f.sec, from: f.from, at: p.all ? [undefined] : l.map(x => x.n) };
    }
    choose = null;
    if (p.do === 'which' || (p.do === 'this' && !pick)) return say(pick ? 'Now say the new chord' : 'Tap the chord first', '', { open: 'chords' });
    if (p.do === 'yes') { const x = ask && ask.until > Date.now() && ask; ask = null; if (!x) return say('Not understood', '', { miss: true }); return sing(x, say); }
    if (p.do === 'undo') { if (undo()) say('Undone', ''); else say('Nothing to undo', '', { miss: true }); return; }
    if (p.do === 'hop') { const l = md.list().items.filter(x => x.t === 'song'), all = md.list().items, i = all.findIndex(x => x.k === S.part), y = p.d > 0 ? all.slice(i + 1).find(x => x.t === 'song') : all.slice(0, Math.max(0, i)).reverse().find(x => x.t === 'song'); return y && l.length ? sing(y, say) : say(p.d > 0 ? 'There is no song after this in the service.' : 'There is no song before this in the service.', '', { miss: true }); }
    if (p.do === 'song' && p.sure) return sing(p, say);   // Ben, v2.15.3: saying its name is enough. Undo is on the page for half a minute
    if (p.do === 'song') { ask = { id: p.id, k: p.k, title: p.title, until: Date.now() + 15000 }; return say('Go to {}?', p.title, { ask: p.k || 'id' + p.id }); }
    if (!S.song && ['cue', 'swap', 'this', 'key', 'loop', 'countin'].includes(p.do)) return say('No song is live.', '', { miss: true });
    ask = null; const was = live.snap(); let a = '', b = '';
    if (p.do === 'cue') { if (!p.now && S.cued && S.cued.tok === p.tok) { a = 'After this'; b = p.name; } else { live.cue(p.tok, p.now, p); a = p.now ? 'Now' : 'After this'; b = p.name + (p.times ? ' ×' + p.times : '') + (p.loop ? ' ↻' : ''); } }
    else if (p.do === 'key') { const r = md.key(p); if (r && r.error) return say(r.error, '', { miss: true }); a = S.rise ? 'Next part in {}' : 'Now in {}'; b = S.rise ? S.rise.key : live.keyOf(S.song); }
    else if (p.do === 'loop') { const r = md.loop(p); if (r && r.error) return say(r.error, '', { miss: true }); a = p.on ? 'Repeating {}' : 'Moving on'; b = p.on ? S.loop.name : ''; }
    else if (p.do === 'countin') { const r = md.countin(); if (r && r.error) return say(r.error, '', { miss: true }); a = 'Counting in'; }
    else if (p.do === 'answer') { md.answer(p); return say('Told {}', p.name + ': ' + p.text); }
    else if (p.do === 'step') { md.step(p); a = p.d > 0 ? 'Next slide' : 'Previous slide'; } else if (p.do === 'say') { md.tell(p.t); a = 'Told the band'; b = p.t; } else if (p.do === 'metro') { live.setMetro(p.on); live.bcast(); a = p.on ? 'Metronome on' : 'Metronome off'; }
    else if (p.do === 'chart') { live.chart(); a = 'Original chords'; } else if (p.do === 'chords') { md.chords({ key: at().key, list: p.list, row: p.row }); a = 'Chords'; b = p.list.join(' '); }
    else if (p.do === 'this') { const r = md.swap({ ...pick, to: p.to }); if (r && r.error) return say(r.error, '', { miss: true }); a = 'Chords'; b = pick.from + ' → ' + p.to; }
    else if (p.do === 'swap') { for (const n of p.at) { const r = md.swap({ sec: p.sec, from: p.from, to: p.to, at: n }); if (r && r.error) return say(r.error, '', { miss: true }); } a = 'Chords'; b = p.from + ' → ' + p.to; }
    back = { was, until: Date.now() + 30000 }; say(a, b, { undo: true });
  }
  function sing(x, say) {
    const was = live.before(), r = x.k ? md.item({ k: x.k }) : live.go({ songId: x.id, slide: 0, blank: false }); if (r && r.error) return say(r.error, '', { miss: true });
    was.now(); ask = null; back = { was: was.back, until: Date.now() + 30000 }; say('Now', x.title, { undo: true });
  }
  const undo = () => { const x = back && back.until > Date.now() && back; back = null; if (x) x.was(); return !!x; };
  process.on('exit', () => { if (child) child.kill(); });
  return { status, sync, rest: stop, connected, talk, sound, undo, done, on: wanted };
}
module.exports = make; const NOTES = key => C.diatonic(key).map(c => c.replace('dim', ' diminished').replace('m', ' minor').replace('#', ' sharp').replace(/b(?= |$)/, ' flat'));
Object.assign(module.exports, { understand, best, guess });
