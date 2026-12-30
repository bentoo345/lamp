// What somebody asks for aloud: "can we do All Hail King Jesus", "put this song up", "add that one can or not". Shared by AI control (listen-ui.js) and the music director's button (server/voice.js).
// Titles are compared by how they sound, so that an accent, mumbling or a recogniser that guesses ("all hell king cheeses") does not matter much. No model, no internet, the same answer every time.
(root => {
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // the bones of a word as an ear hears them: "th", "d" and "t" are alike, so are "v", "f", "b" and "p"; vowels only count at the start; the last sound is often swallowed
  const sound = s => plain(s).split(' ').map(w => {
    const x = w.replace(/^(?:wh|w(?=r))/, 'w').replace(/^kn/, 'n').replace(/^ps/, 's').replace(/ight/g, 'it').replace(/ph/g, 'f').replace(/gh/g, '').replace(/tion|sion/g, 'sn').replace(/ch(?=o|r|l)/g, 'k').replace(/dge|tch|ch|sh/g, 's').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/x/g, 'ks').replace(/th|d/g, 't').replace(/[cqg]/g, 'k').replace(/[jz]/g, 's').replace(/[bfv]/g, 'p').replace(/m/g, 'n');
    return (/^h?[aeiouy]/.test(x) ? 'a' : '') + x.replace(/[^kpstnlrw]/g, '').replace(/(.)\1+/g, '$1');
  }).join('');
  const apart = (a, b) => { let r = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; } return r[b.length]; };
  const same = (a, b) => { const n = Math.max(a.length, b.length); return n ? 1 - apart(a, b) / n : 0; };
  const alike = (a, b) => { const x = sound(a), y = sound(b), l = same(plain(a).replace(/ /g, ''), plain(b).replace(/ /g, '')); return Math.min(x.length, y.length) < 3 ? l : l * .5 + same(x, y) * .5; };
  const LITTLE = new Set('a an the and or of to in on is are i you we my your our his me it that this for be with so will'.split(' ')), heavy = l => l.filter(w => !LITTLE.has(w)).length;

  // how well the words said fit a title: 1 = the same. Said with more around it, or only the first part of a long title, counts a little less
  function fits(q, title) {
    const Q = plain(q).split(' ').filter(Boolean), full = plain(String(title).replace(/\([^)]*\)/g, ' ')) || plain(title), T = full.split(' '); if (!Q.length || !full) return 0;
    let top = alike(Q.join(' '), full), n = Q.length; if (top > .97) return 1;
    for (let k = Math.max(1, T.length - 2); k <= Math.min(Q.length - 1, T.length + 2); k++) for (let i = 0; i + k <= Q.length; i++) { const left = [...Q.slice(0, i), ...Q.slice(i + k)], v = alike(Q.slice(i, i + k).join(' '), full) - .05 - .28 * heavy(left) / Math.max(1, heavy(Q)); if (v > top) top = v; }
    if (n === 1 && T.length > 1 && Q[0].length > 3 && alike(Q[0], T[0]) > .9) top = Math.max(top, .7);   // one word of a title: only worth asking about
    if (T.length > 2 && n >= 2 && n < T.length && heavy(Q) > 0) { const v = alike(Q.join(' '), T.slice(0, n).join(' ')) - (heavy(Q) > 1 ? .06 : .2); if (v > top) top = v; const w = Q.filter(x => T.some(y => x === y || alike(x, y) > .85)); if (heavy(w) > 1 && w.length === Q.length && Q.length >= T.length * .6) top = Math.max(top, .87); }   // "all hail king", "all hail jesus"
    return top;
  }
  // { hit, n } for one clear answer, { some } when it could be several. list: [{ title, … }], first = those of the service, which win when they sound as good
  function find(q, list) {
    const l = list.map((x, i) => ({ x, i, n: fits(q, x.title || x.name) + (x.here ? .04 : 0) })).filter(o => o.n >= .62).sort((a, b) => b.n - a.n || a.i - b.i); if (!l.length) return { some: [] };
    const key = o => plain(o.x.title || o.x.name), rest = l.filter(o => key(o) !== key(l[0])), clear = !rest.length || l[0].n - rest[0].n > (l[0].n > .97 ? .02 : .07);
    return l[0].n >= .78 && clear ? { hit: l[0].x, n: l[0].n } : { some: [l[0], ...rest].slice(0, 3).map(o => o.x), n: l[0].n };
  }

  // ---- the sentence. Small words of spoken and Singapore English are taken off first: "uh, can we do Still Waters lah", "this one can or not"
  const tidy = s => plain(s).replace(/\b(?:uh+|um+|er+m?|ah+|eh|hmm+|lah|leh|lor|loh|liao|hor|meh|sia|ya|yah|yeah|okay|ok|alright|you know|like that|i think|actually|basically|maybe|perhaps|just|then|hey|hi|everybody|everyone|guys|band|team)\b/g, ' ').replace(/\b(?:can or not|can or cannot|is it|isnt it|or not)$/, ' ').replace(/\s+/g, ' ').trim();
  const LEAD = /^(?:(?:so|and|but|now|(?:for )?(?:the )?next (?:one|song)(?: is)?|how about|what about|next|after this|after that|later|please|pls|kindly|lamp|can|could|would|will|shall|should|may|might|do|does|we|you|i|us|me|let|lets|help|want|wants|wanna|wan|like|love|need|to|gonna|going|go|ahead|ill|well|youll|id|wed|try|also|quickly|faster|again|once|more|back) )+/;
  const ADD = /^(?:add|insert|include|squeeze(?: in)?|slot(?: in)?|queue(?: up)?|line up) (.+)$/, PUTIN = /^(?:put|have|get) (.+?) (?:in|into|inside)(?: (?:the |our )?(?:service|set|list|setlist|set list|line up|lineup|order|program|programme))?$/, INTO = /^(?:put|get) (.+?) (?:in|into|to|on|inside) (?:the |our )?(?:service|set|list|setlist|set list|line up|lineup|order|program|programme)$/;
  const UP = /^(?:put|bring|pull|throw|get|flash|have|show) (?:up )?(.+?) (?:up|on|live|on (?:the )?(?:screen|screens|projector|tv))$/, SHOW = /^(?:put up|bring up|pull up|throw up|put on|sing|do|play|show|display|project|open|start(?: with)?|begin with|go(?: back)? (?:to|into)|back to|switch(?: over)? to|change(?: song| the song)? to|move(?: on)? to|jump to|turn to|take|use|run|have|flash) (.+)$/;
  const TAIL = / (?:please|pls|now|next|first|again|instead|can|thanks|thank you|for (?:me|us|them)|together|also|too|as well|quickly|faster|right now|straight away|up|(?:on|onto) (?:the )?(?:screen|screens|projector)|(?:in|into|to|on) (?:the |our )?(?:service|set|list|setlist|set list|line up|lineup|order|program|programme))$/;
  const WEAK = /^(?:take|use|run|have|get|open|turn|move|start|begin|change|throw)\b/;   // also said in talks ("let us take the bread and the cup"): never enough to act on
  const THIS = /^(?:(?:the )?(?:this|that)(?: (?:song|one|slide|item))?(?: here)?|it|the (?:same|selected|chosen) (?:song|one))$/, NOUN = /^(?:(?:(?:the|a|an|this|that|our) )?(?:song|songs|hymn|track|one|title) )?(?:called |named |titled |by the name of )?/;
  // what is asked: { do: 'show' | 'add' | 'next' | 'back', it: true } or { …, q: the words of the title }, asked: how plainly (2 = "can we do…", "please put…", 1 = the verb only, 0 = neither); null = not a request
  function read(text) {
    let s = tidy(text).replace(/^(?:a|he|they) (?=(?:can|could|shall) (?:you|we|i) )/, '').replace(/^mix(?:ed)? (?=song|one)/, 'next '), asked = 0, moved = false, may = /\b(?:can|could|shall|please|pls|lets|let us|want|wanna|wan|like to)\b/.test(s), later = /^(?:so |and |now )*(?:next|after (?:this|that)|later)\b/.test(s); if (!s) return null;
    if (/^(?:(?:lets |let us |can (?:we|you) |we |please |go )*(?:go )?(?:to )?(?:the )?next song|(?:go )?next song)(?: please| now| can)*$/.test(s)) return { do: 'next', asked: 2 };
    if (/^(?:(?:lets |let us |can (?:we|you) |we |please )*(?:go )?(?:back )?(?:to )?(?:the )?(?:previous|last) song|back one song)(?: please| now| again| can)*$/.test(s)) return { do: 'back', asked: 2 };
    const l = LEAD.exec(s + ' '); if (l) { const verb = /(?:^| )(?:can|could|would|will|shall|should|please|pls|lets|let|want|wanna|wan|like|love|need|help|how about|what about|lamp|gonna|going|we|ill) /.test(' ' + l[0]), rest = s.slice(l[0].length).trim(); asked = verb ? 2 : 0; s = rest; if (/(?:^| )(?:do|go|back|how about|what about) /.test(l[0])) moved = true; }
    const ADDED = /^(?:at|as|and|had|an|ad|adds|added|had to|cannot|can have) (.+ (?:in|into|to|on) (?:the |our )?(?:service|set list|setlist))$/.exec(s.replace(/(?: (?:please|pls|now))+$/, '')); if (ADDED && !asked) { s = 'add ' + ADDED[1].replace(/^add /, ''); }   // "add The Open Gate to the service", heard as "at the open gate to the service"
    s = s.replace(/(?: (?:please|pls|now|can|thanks|thank you|quickly|faster))+$/, ''); let m, kind = ''; if ((m = ADD.exec(s)) || (m = INTO.exec(s))) kind = 'add'; else if ((m = UP.exec(s))) kind = 'show'; else if ((m = PUTIN.exec(s))) kind = 'add'; else if ((m = SHOW.exec(s)) || moved && (m = [s, s])) kind = 'show';
    if (kind && /\b(?:please|pls)\b/.test(text.toLowerCase())) asked = 2; if (!may && /^have\b/.test(s)) return null;   // "we have a beautiful morning"
    const weak = !!m && WEAK.test(s) && !/ (?:up|on)$/.test(s);
    let q = m ? m[1] : s; if (!kind && !asked) q = s; for (let b = ''; b !== q;) { b = q; q = q.replace(TAIL, '').trim(); } if (/ next$/.test(m ? m[1] : s)) later = true;
    if (!q) return null; if (THIS.test(q)) return (kind && !weak && (!moved || /song|one|slide/.test(q))) ? { do: kind || 'show', it: true, asked: kind ? Math.max(1, asked) : asked, ...(later ? { later } : {}) } : null;
    q = q.replace(NOUN, '').trim() || q; return { do: kind || 'show', q, asked: kind ? Math.max(1, asked) : Math.min(asked, 1), verb: !!kind, ...(weak ? { weak } : {}), ...(later ? { later } : {}) };
  }
  const CLAUSE = /^(?:because|cause|since|when|while|if|how|why|about|for|with|as|until|so that)\b/;   // "we can sing because the morning has risen" is talk, not a request for "Morning Has Risen"
  // the request with the song it is about: { do, hit | some | it, n, sure }. bare: a title alone is a request too (the music director's button is only held to ask for something)
  function wish(text, list, bare = false) {
    const r = read(text); if (!r) return null; if (r.it || r.do === 'next' || r.do === 'back') return { ...r, sure: r.asked > 1 || bare || r.it && r.do === 'add' }; if (!bare && !r.verb) return null; if (r.q.split(' ').length > 14) return null;
    const f = find(r.q, list); if (!f.hit && !f.some.length) return null; const c = CLAUSE.exec(r.q); if (c && !plain((f.hit || f.some[0]).title || (f.hit || f.some[0]).name).startsWith(c[0])) return null; const words = plain((f.hit || f.some[0]).title || '').split(' ').length;
    return { ...r, ...f, sure: !!f.hit && (bare ? f.n >= .78 : r.weak ? f.n > .95 && words > 1 && /\b(?:can|could|shall)\b.*\bhave\b/.test(plain(text)) : (r.asked > 1 ? f.n >= .8 : f.n >= .88 && words > 1)) };
  }
  const S = { sound, alike, fits, find, read, wish, tidy, plain }; if (typeof module === 'object') module.exports = S; else root.Spoken = S;
})(this);
