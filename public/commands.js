// What a sentence asks LAMP to do. Plain rules and the names in the library: no AI model, no internet, the same answer every time.
// Two readings: clause() knows clear requests; loose() works out the rest from the songs that are named in it.
// parse('add all hail jesus and alabaster jar to the service. can you add Jeremiah 29:11 as well', lib) ->
//   [{ do: 'add', items: [{ name: 'all hail jesus' }, { name: 'alabaster jar' }] }, { do: 'add', items: [{ ref: 'Jeremiah 29:11' }] }]
// lib = { songs, pres, media, svc }, each a list of { title }. A part that is not understood is { do: '', said }: never a guess.
// Shared by the main window (assistant-do.js carries the commands out) and the tests. English only.
(root => {
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  // ---- names, with typing mistakes forgiven
  function dist(a, b, max) {   // wrong, missing, extra or swapped letters
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p2, p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); }
      p2 = p; p = c;
    }
    return p[b.length];
  }
  const near = (a, b) => a === b || !/\d/.test(a + b) && Math.min(a.length, b.length) > 3 && dist(a, b, a.length > 7 ? 2 : 1) <= (a.length > 7 ? 2 : 1);
  const bare = s => norm(String(s).replace(/\([^)]*\)/g, ' ')).replace(/^(the|a|an) /, '');
  // 100 = the same name; 80 or more = safe to act on; 55 or more = worth asking about
  function score(q, title) {
    const a = bare(q) || norm(q), full = norm(title), b = bare(title) || full; if (!a || !b) return 0;
    if (a === b || norm(q) === full) return 100; const A = a.split(' '), B = b.split(' ');
    const ja = A.join(''), jb = B.join(''); if (ja === jb) return 96;
    if (b.startsWith(a + ' ') && (A.length > 1 || a.length > 3)) return 90;
    if (A.length === B.length && A.every((w, i) => near(w, B[i]))) return 88;
    if (ja.length > 6 && dist(ja, jb, Math.floor(ja.length / 7)) <= Math.floor(ja.length / 7)) return 86;
    if (A.length > 1 && A.length < B.length && A.every((w, i) => near(w, B[i]))) return 84;
    if ((' ' + full + ' ').includes(' ' + a + ' ')) return A.length > 1 || a.length > 4 ? 82 : 58;
    if (B.length > 1 && (' ' + a + ' ').includes(' ' + b + ' ')) return 68;
    if (A.length > 1 && A.every(w => B.some(x => near(w, x)))) { let k = 0; for (const x of B) if (k < A.length && near(A[k], x)) k++; return k === A.length && A.length >= B.length * .6 ? 81 : 72; }   // "all hail jesus" is All Hail King Jesus
    const n = A.filter(w => w.length > 3 && B.some(x => near(w, x))).length; return n && n >= A.filter(w => w.length > 3).length * .6 && n > 1 ? 58 : 0;
  }
  // { hit } when there is one clear answer, else { some: up to four possible ones }
  function match(q, list, by) {
    let l = list.map(x => ({ x, n: score(q, x.title || x.name) })).filter(r => r.n >= 55).sort((a, b) => b.n - a.n);
    if (by) { const own = l.filter(r => norm(r.x.author).split(' ').some(w => w.length > 2 && norm(by).split(' ').some(v => near(v, w)))); if (own.length) l = own; }
    if (!l.length) return { some: [] }; const top = l[0].n, same = l.filter(r => r.n >= Math.min(top, 100) - (top >= 96 ? 0 : 3));
    return top >= 80 && same.length === 1 ? { hit: l[0].x, n: top } : { some: (top >= 80 ? same : l).slice(0, 4).map(r => r.x) };
  }

  // ---- numbers said as words
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 }, NW = '(?:' + [...ONES, ...TENS, 'hundred'].sort((a, b) => b.length - a.length).join('|') + ')';   // the longest first: "sixteen" is not "six"
  // "twenty eight" is 28, "a hundred and nineteen" 119, but "three sixteen" is two numbers: 3 16
  const digits = s => String(s).replace(new RegExp(`\\b(?:a )?${NW}(?:[ -]+(?:and )?${NW})*\\b`, 'gi'), m => {
    const out = []; let n = null, unit = 0, and = false;   // unit: how much the last word may still take (20 -> up to 9, 100 -> up to 99)
    for (const w of m.toLowerCase().split(/[ -]+/)) {
      if (w === 'a') continue; if (w === 'and') { and = true; continue; } const o = ONES.indexOf(w), v = o >= 0 ? o : (TENS.indexOf(w) + 2) * 10;
      if (w === 'hundred') { n = (n || 1) * 100; unit = 99; } else if (n !== null && v > 0 && v <= unit) { n += v; unit = o < 0 ? 9 : 0; } else { if (n !== null) out.push(n + (and ? ' and' : '')); n = v; unit = o < 0 ? 9 : 0; } and = false;
    }
    return [...out, n].join(' '); });

  // ---- Bible references, typed or spoken: "Jeremiah 29:11", "first Corinthians 13, verses four to seven", "Romans 8.28"
  const BOOK = '(?:(?:[123]|1st|2nd|3rd|first|second|third|i{1,3})\\s*(?:samuel|sam|kings|chronicles|chron|chr|corinthians|cor|thessalonians|thess|timothy|tim|peter|pet|john|jn)|genesis|gen|exodus|exod?|leviticus|lev|numbers|deuteronomy|deut|joshua|josh|judges|ruth|ezra|nehemiah|neh|esther|job|psalms?|ps|proverbs|prov|ecclesiastes|eccl|song of (?:songs|solomon)|isaiah|isa|jeremiah|jer|lamentations|lam|ezekiel|ezek|daniel|dan|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|hab|zephaniah|haggai|zechariah|zech|malachi|mal|matthew|matt|mt|mark|mk|luke|lk|john|jn|acts|romans|rom|galatians|gal|ephesians|eph|philippians|phil|colossians|col|titus|philemon|hebrews|heb|james|jas|jude|revelations?|rev)';
  const NUMS = new RegExp(`\\b(${BOOK})\\.?,? ((?:chapter |verses? |and |to |through |, ?|-|:| |\\d+|${NW})+)`, 'gi');
  const REF = new RegExp(`\\b${BOOK}\\.?,?\\s+(?:chapter\\s+)?\\d+(?:(?:\\s*[:.]\\s*|\\s*,?\\s*(?:and\\s+)?(?:verses?|vv?\\.?)\\s*|\\s+)\\d+)?(?:\\s*(?:-|–|—|to|through|until)\\s*(?:verse\\s+)?\\d+(?::\\d+)?)?(?:\\s*,\\s*\\d+(?:\\s*[-–]\\s*\\d+)?(?![\\d:]|\\s*\\w))*`, 'gi');
  const tidyRef = s => s.replace(/^(1st|first|i(?=\s))\s*/i, '1 ').replace(/^(2nd|second|ii(?=\s))\s*/i, '2 ').replace(/^(3rd|third|iii(?=\s))\s*/i, '3 ').replace(/^([123])(?=[a-z])/i, '$1 ').replace(/([a-z])[.,]+\s+(?=(chapter\s+)?\d)/i, '$1 ').replace(/\bchapter\s+/i, '')
    .replace(/(\d)(?:\s*,?\s*(?:and\s+)?(?:verses?|vv?\.?)\s*|\s*[:.]\s*|\s+)(\d)/i, '$1:$2').replace(/\s*(?:–|—|\bto\b|\bthrough\b|\buntil\b|-)\s*(?:verse\s+)?/i, '-').replace(/^(\d )?([a-z])/, (m, n, c) => (n || '') + c.toUpperCase());
  // A recogniser writes "John three sixteen" as "John 316". A number above the book's last chapter is a chapter and a verse; where two places fit (John 118: 1:18 or 11:8), both() gives the second
  const CHAP = { genesis: 50, exodus: 40, leviticus: 27, numbers: 36, deuteronomy: 34, joshua: 24, judges: 21, ruth: 4, '1 samuel': 31, '2 samuel': 24, '1 kings': 22, '2 kings': 25, '1 chronicles': 29, '2 chronicles': 36, ezra: 10, nehemiah: 13, esther: 10, job: 42, psalms: 150, proverbs: 31, ecclesiastes: 12, 'song of songs': 8, isaiah: 66, jeremiah: 52, lamentations: 5, ezekiel: 48, daniel: 12, hosea: 14, joel: 3, amos: 9, obadiah: 1, jonah: 4, micah: 7, nahum: 3, habakkuk: 3, zephaniah: 3, haggai: 2, zechariah: 14, malachi: 4, matthew: 28, mark: 16, luke: 24, john: 21, acts: 28, romans: 16, '1 corinthians': 16, '2 corinthians': 13, galatians: 6, ephesians: 6, philippians: 4, colossians: 4, '1 thessalonians': 5, '2 thessalonians': 3, '1 timothy': 6, '2 timothy': 4, titus: 3, philemon: 1, hebrews: 13, james: 5, '1 peter': 5, '2 peter': 3, '1 john': 5, '2 john': 1, '3 john': 1, jude: 1, revelation: 22 };
  const places = r => {
    const m = /^(.+?) (\d{2,6})((?:-\d+)?)$/.exec(r); if (!m) return [r]; const b = m[1].toLowerCase(), k = CHAP[b] ? b : Object.keys(CHAP).find(x => x.startsWith(b)), top = CHAP[k]; if (!top || top < 2 || +m[2] <= top) return [r];
    const l = []; for (let i = 1; i < m[2].length && i < 4; i++) { const c = +m[2].slice(0, i), v = m[2].slice(i); if (c >= 1 && c <= top && v[0] !== '0' && +v <= (k === 'psalms' ? 176 : 89)) l.push(m[1] + ' ' + c + ':' + v + m[3]); } return l.length ? l : [r]; };
  const found = s => [...String(s).replace(NUMS, (m, b, t) => b + ' ' + digits(t)).matchAll(REF)].map(m => [m[0], places(tidyRef(m[0].trim()))]);
  const refs = s => found(s).map(x => x[1][0]), both = s => { const l = found(s); return l.length ? l[l.length - 1][1] : []; };
  const written = s => found(s).reduce((t, [was, l]) => /\d{3}|\d\.\d/.test(was) && l.length === 1 && l[0].includes(':') ? t.replace(was, l[0]) : t, String(s));   // for subtitles: John 316 -> John 3:16, only where there is no doubt

  // ---- days: "4th jan", "Sunday the 4th of January", "4/1", "next Sunday", "tomorrow", "Christmas Eve" -> 2027-01-04. Without a year it is the next one to come
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)', WD = '(?:sun|mon|tues|wednes|thurs|fri|satur)day', DN = '\\d{1,2}(?:st|nd|rd|th)?';
  const DATE = `(?:${DN}(?: of)? ${MON}\\b\\.?(?:,? \\d{4})?|${MON}\\.? (?:the )?${DN}(?:,? \\d{4})?\\b|\\d{4}-\\d\\d-\\d\\d|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)`;
  const WHEN = `(?:(?:(?:this|next|the|coming|this coming|on) )*(?:${WD},? (?:the )?${DATE}|${DATE}|${WD}|christmas (?:day|eve)|the \\d{1,2}(?:st|nd|rd|th))|today|tonight|tomorrow|christmas)`;
  function day(text, now = new Date()) {
    const t = String(text).toLowerCase(), at = (y, m, d) => { const x = new Date(y, m, d, 12); return x.getMonth() === m && x.getDate() === d ? x : null; }, out = x => x && x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    const today = at(now.getFullYear(), now.getMonth(), now.getDate()), plus = n => at(today.getFullYear(), today.getMonth(), today.getDate() + n) || new Date(today.getTime() + n * 864e5);
    const coming = (m, d, y) => { if (y) return out(at(y < 100 ? 2000 + y : y, m, d)) || ''; const x = at(today.getFullYear(), m, d); return out(x && x >= today ? x : at(today.getFullYear() + 1, m, d)) || ''; }; let m;
    if ((m = /(\d{4})-(\d\d)-(\d\d)/.exec(t))) return out(at(+m[1], m[2] - 1, +m[3])) || '';
    if ((m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(t))) return coming(m[2] - 1, +m[1], +m[3] || 0);   // day first, as in Britain
    if ((m = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})\\b\\.?(?:,? (\\d{4}))?`).exec(t))) return coming(MONTHS.indexOf(m[2].slice(0, 3)), +m[1], +m[3] || 0);
    if ((m = new RegExp(`\\b(${MON})\\.? (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`).exec(t))) return coming(MONTHS.indexOf(m[1].slice(0, 3)), +m[2], +m[3] || 0);
    if (/christmas/.test(t)) return coming(11, /eve/.test(t) ? 24 : 25); if (/tomorrow/.test(t)) return out(plus(1)); if (/today|tonight/.test(t)) return out(today);
    if ((m = new RegExp(WD).exec(t))) { const n = (DAYS.indexOf(m[0]) - today.getDay() + 7) % 7; return out(plus(n || (/next/.test(t) ? 7 : 0))); }
    if ((m = /the (\d{1,2})(?:st|nd|rd|th)/.exec(t))) { for (let k = 0; k < 12; k++) { const y = today.getFullYear() + Math.floor((today.getMonth() + k) / 12), x = at(y, (today.getMonth() + k) % 12, +m[1]); if (x && x >= today) return out(x); } }
    return '';
  }

  // ---- typing mistakes in the words that say what to do. Names are not touched
  const SHORT = { dd: 'add', ad: 'add', aad: 'add', sdd: 'add', asd: 'add', addd: 'add', adda: 'add', dad: 'add', pu: 'put', ptu: 'put', putt: 'put', st: 'set', ste: 'set' };
  const DOING = 'remove delete insert include replace change create message transpose start pause reset clear search schedule repeat'.split(' ').concat(['move', 'swap', 'make', 'show', 'open', 'tell', 'send', 'find', 'stop', 'play']), THINGS = 'metronome service chorus bridge projector countdown background message'.split(' ');
  const fixVerb = w => { const l = w.toLowerCase(); if (SHORT[l]) return SHORT[l]; if (l.length < 4 || DOING.includes(l)) return w; const fit = DOING.filter(v => dist(l, v, 1) <= 1 && (v.length > 4 || l.length === 4 && [...l].sort().join('') === [...v].sort().join(''))); return fit.length === 1 && l !== fit[0] + 's' && l !== fit[0] + 'd' ? fit[0] : w; };
  const fixThing = w => { const l = w.toLowerCase(); if (l.length < 6) return w; const v = THINGS.find(v => v !== l && l !== v + 's' && l !== v + 'd' && dist(l, v, v.length > 8 ? 2 : 1) <= (v.length > 8 ? 2 : 1)); return v || w; };

  // ---- things that must stay in one piece while the sentence is cut up: quoted words, song titles and references
  const L = '\uE000', R = '\uE001', TOK = new RegExp(L + '(\\d+)' + R), ALL = new RegExp(L + '(\\d+)' + R, 'g');
  function hold(text, lib) {
    const kept = [], keep = o => L + (kept.push(o) - 1) + R; let s = text.replace(/[“"]([^“”"]{1,200})[”"]/g, (m, x) => keep({ q: x.trim(), text: m }));
    const by = new Map(); for (const x of [...(lib.songs || []), ...(lib.pres || []), ...(lib.media || []), ...(lib.svc || [])]) { const w = norm(x.title || x.name).split(' '); if (w.length > 1 && !/^(the|a) (service|songs?|band|metronome|screen|projector|chorus|bridge)$/.test(w.join(' '))) { if (!by.has(w[0])) by.set(w[0], []); by.get(w[0]).push(w); } }
    const words = [...s.matchAll(/[\p{L}\p{N}'’]+|&/gu)].map(m => ({ w: norm(m[0]), a: m.index, b: m.index + m[0].length, tok: s[m.index - 1] === L })); let out = '', at = 0;
    for (let i = 0; i < words.length; i++) {
      if (words[i].tok || words[i].a < at) continue; let best = 0;
      for (const t of by.get(words[i].w) || []) if (t.length > best && t.every((w, k) => words[i + k] && !words[i + k].tok && words[i + k].w === w) && !/[.!?]\s|\n/.test(s.slice(words[i].a, words[i + t.length - 1].b))) best = t.length;
      if (best) { const e = words[i + best - 1].b; out += s.slice(at, words[i].a) + keep({ title: s.slice(words[i].a, e), text: s.slice(words[i].a, e) }); at = e; i += best - 1; }
    }
    s = (out + s.slice(at)).replace(NUMS, (m, b, t) => b + ' ' + digits(t)).replace(REF, m => { const e = m.match(/\s*$/)[0]; return keep({ ref: tidyRef(m.trim()), text: m.trim() }) + e; });
    const lead = POLITE.source.slice(1);
    s = s.replace(/[A-Za-z]{6,}/g, fixThing).replace(new RegExp('((?:^|[.!?;]\\s+|\\n)\\s*(?:' + lead + ')?)([A-Za-z]{2,10})(?=\\s)', 'gi'), (m, a, ...r) => { const w = r[r.length - 3]; return m.slice(0, m.length - w.length) + fixVerb(w); }).replace(/(\s(?:and|then|also)\s+)([A-Za-z]{5,10})(?=\s)/g, (m, a, w) => a + fixVerb(w));
    return { s, kept, back: x => String(x).replace(ALL, (m, i) => kept[i].text), plain: x => String(x).replace(ALL, (m, i) => kept[i].q || kept[i].title || kept[i].ref) };
  }

  // ---- words the rules share
  const SERVICE = '(?:the |my |our |this |today\'?s |tonight\'?s |sunday\'?s |next )*(?:service|service order|order(?: of service)?|set ?list|set|line ?up|programme|program|running order|plan)', INTO = new RegExp(`\\s+(?:to|in|into|on|onto|from|off|out of|of)\\s+${SERVICE}(?: list| order)?$`, 'i');
  const SEC = '(?:pre[- ]?chorus|post[- ]?chorus|verse|chorus|bridge|tag|intro|introduction|outro|ending|interlude|instrumental|refrain|vamp|turnaround|coda)';
  const M = '(?:metronome|click(?: track)?|tempo|bpm|beat|speed)', VERBS = 'add|put|insert|include|remove|delete|take|drop|move|swap|replace|clear|empty|set|change|make|start|stop|pause|reset|turn|send|tell|message|show|hide|go|jump|open|close|black|blackout|find|search|label|tag|sort|transpose|undo|use|bring|speed|slow|import|get|(?:end|finish|close|open|begin) with|rename|call (?:it|this|the service)|reverse|copy|duplicate|build|create|plan|prepare|write';
  const POLITE = /^(?:(?:what if|but|if|hey|hi|hello|ok|okay|so|and|then|also|now|lamp|please|just|actually|after that|afterwards|next(?=,)|finally|lastly|can you|could you|would you|will you|can we|could we|shall we|let'?s|i want you to|i want to|i(?:'d| would) like (?:you )?to|we need to|i need (?:you )?to|go ahead and|kindly)\b[\s,:]*)+/i, AFTER = /[\s,]*\b(?:please|as well|too|also|thanks|thank you|for me|for us|now|right now|instead|again please|afterwards)$/i;
  const CUT = new RegExp(`(\\s*(?:,|;)?\\s*\\b(?:and then|and also|but then|and|then|also|plus|but)\\b\\s+|\\s*[,;]\\s*)(?=(?:(?:please|then|also|can you|could you)\\s+)*(?:${VERBS})\\b)`, 'gi');
  const ASKS = /^(?:how|what|what'?s|why|where|where'?s|when|which|who|whose|is|are|am|does|do|did|can i|could i|may i|should|has|have|haven'?t)\b/i;
  const num = s => { const x = String(s || '').toLowerCase().trim(); return ORD[x] || +digits(x).replace(/(st|nd|rd|th)$/, '') || 0; };
  const N = `(\\d+|${NW}(?:[ -](?:and )?${NW})*)`, rx = s => new RegExp(s.replace(/~N/g, N).replace(/~M/g, M).replace(/~S/g, SERVICE), 'i');

  function parse(text, lib = {}) {
    const H = hold(String(text || '').replace(/[\u2018\u2019]/g, '\'').replace(/\s+\n/g, '\n').trim(), lib), out = [], known = [...(lib.songs || []), ...(lib.pres || []), ...(lib.media || [])], whole = known.filter(x => / and | & |,/i.test(x.title || x.name || ''));
    let other = false;   // the request has moved on to another service: what is in that one is only known when it is open
    const inSvc = q => match(H.plain(q), lib.svc || []).hit || other && (match(H.plain(q), known).n || 0) >= 80;

    // where in the service: "at the top", "after Alabaster Jar", "as number 3"
    function place(s) {
      let m = /^(.*?)[\s,]*\b(?:(?:right |all the way )?(?:at|to|on|in) the )?(?:very )?(top|start|beginning|front|end|bottom)(?: of .+)?$/i.exec(s); if (m && m[1]) return { rest: m[1], at: /top|start|beg|front/i.test(m[2]) ? 'start' : 'end' };
      m = /^(.*?)[\s,]+(?:(?:as|to be|to) )?(?:the )?(first|last)(?: (?:song|item|one|thing))?$/i.exec(s); if (m) return { rest: m[1], at: /first/i.test(m[2]) ? 'start' : 'end' };
      m = rx('^(.*?)\\s+(?:at|as|in|to)\\s+(?:the\\s+)?(?:(?:number|position|item|place|slot|spot|no\\.?|#)\\s*~N|(second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d+(?:st|nd|rd|th))(?: (?:song|item|place|position|one))?)$').exec(s); if (m) return { rest: m[1], at: num(m[2] || m[3]) };
      for (const x of [...s.matchAll(/\s+(?:(?:to|just|right)\s+)?(before|after)\s+/gi)].reverse()) { const y = one(s.slice(x.index + x[0].length)); if (y && (y.nth || y.it || y.ref || inSvc(y.name))) return { rest: s.slice(0, x.index), [x[1].toLowerCase()]: y }; }
      return null;
    }
    // one thing: a song or slide show by name, a Bible passage, "the second song", "it"
    function one(s) {
      s = String(s).trim().replace(/^[,\s]+|[,.!?\s]+$/g, ''); if (!s) return null; let m;
      if (/^(?:it|that|this|that one|this one|(?:this|that) (?:song|item)|the (?:same|current|live) (?:one|song|item))$/i.test(s)) return { it: true };
      if ((m = rx('^(?:the )?(?:(song|item|number|no\\.?|#|position|presentation|video) ?(?:number )?~N|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|\\d+(?:st|nd|rd|th)) (song|item|one|thing|presentation|video|passage))$').exec(s))) { const k = (m[1] || m[4]).toLowerCase(); return { nth: /last/i.test(m[3] || '') ? -1 : num(m[2] || m[3]), kind: { song: 'song', presentation: 'pres', video: 'media' }[k] || '' }; }
      const o = {}; if ((m = /^(?:the |a |an |my |our )?(?:(songs?|hymns?|presentation|slides?(?:how)?|slide show|video|picture|image|photo|bible verses?|verses?|passages?|scriptures?|bible passages?)\s+(?:called |named |titled |from )?)(.+)$/i.exec(s)) && !/^(?:about|on|for|in)\b/i.test(m[2]) && !/^[A-Z]/.test(s)) { const k = m[1].toLowerCase(); if (!/verse|passage|scripture/.test(k) || TOK.test(m[2])) { s = m[2]; if (!/verse|passage|scripture/.test(k)) o.kind = /song|hymn/.test(k) ? 'song' : /pres|slide/.test(k) ? 'pres' : 'media'; } }
      if ((m = /^(.+?)[\s,]+(?:at|with(?: a)? (?:tempo|speed)(?: of)?|at (?:a )?tempo(?: of)?)\s+(\d{2,3})(?:\s*(?:bpm|beats(?: (?:per|a) minute)?))?$/i.exec(s)) && +m[2] >= 30 && +m[2] <= 240) { s = m[1]; o.bpm = +m[2]; }
      if ((m = /^(.+?)[\s,]+(?:in|to) (?:the )?(?:key of |key )?([A-G])( ?flat| ?sharp|b|#|♭|♯)?( ?minor|m)?(?: major)?$/.exec(s))) { s = m[1]; o.key = m[2] + (m[3] ? /flat|b|♭/.test(m[3]) ? 'b' : '#' : '') + (m[4] ? 'm' : ''); }
      if (o.key || o.bpm) { const z = /^the (?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)$/i.test(s) ? { nth: /last/i.test(s) ? -1 : num(s.slice(4)), kind: 'song' } : one(s); if (z && (z.nth || z.it)) return { ...z, ...o }; }
      if ((m = /^(.+?)\s+by\s+(.+)$/i.exec(s))) { s = m[1]; o.by = H.plain(m[2]); }
      const t = TOK.exec(s), k = t && t[0] === s && H.kept[t[1]]; if (k && k.ref) return { ref: k.ref }; if (k) return { name: k.q || k.title, sure: !!k.title, ...o };
      s = H.plain(s).replace(/^(?:the )?(?:song|hymn)s? /, '').trim(); return s ? { name: s, ...o } : null;
    }
    // several at once: "the first two songs", "the first and third songs", "songs 2 and 3", "all the songs", "everything after the sermon", "them"
    const KINDS = { song: 'song', hymn: 'song', presentation: 'pres', slideshow: 'pres', video: 'media', picture: 'media', image: 'media', passage: 'bible', verse: 'bible', reading: 'bible', countdown: 'timer', heading: 'head' }, KIND = '(songs?|hymns?|presentations?|slideshows?|videos?|pictures?|images?|(?:bible )?(?:passages?|verses?|readings?)|countdowns?|headings?|items?|ones?|things?)', kindOf = k => KINDS[String(k || '').toLowerCase().replace(/^bible /, '').replace(/s$/, '')] || '';
    const ORDS = '(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|\\d+(?:st|nd|rd|th))';
    function group(s) {
      s = String(s).trim().replace(/^[,\s]+|[,.!?\s]+$/g, ''); let m;
      if (/^(?:them|both|both of (?:them|those|these)|all of (?:them|those|these)|those|these|(?:those|these) (?:two |three |four )?(?:songs|items|ones)|they)(?: (?:both|all))?$/i.test(s)) return [{ it: true, all: true }];
      if ((m = new RegExp('^the (' + ORDS + ')$', 'i').exec(s))) return [{ nth: /last/i.test(m[1]) ? -1 : num(m[1]), kind: '' }];
      if ((m = rx('^(?:the )?(first|last) ~N(?: ' + KIND + ')?$').exec(s))) { const n = num(m[2]), l = Math.min(20, n); return l ? Array.from({ length: l }, (_, i) => ({ nth: /last/i.test(m[1]) ? i - l : i + 1, kind: kindOf(m[3]) })) : null; }
      if ((m = new RegExp('^(?:the )?(' + ORDS + '(?:(?:,| and|, and)(?: the)? ' + ORDS + ')+) ' + KIND + '$', 'i').exec(s))) return m[1].match(new RegExp(ORDS, 'gi')).map(x => ({ nth: /last/i.test(x) ? -1 : num(x), kind: kindOf(m[2]) }));
      if ((m = rx('^(?:the )?(songs|items|numbers) ((?:~N|, | and |,)+)$'.replace('(?:~N', '(?:' + N.slice(1, -1))).exec(s))) { const l = (digits(m[2]).match(/\d+/g) || []).map(Number); return l.length > 1 ? l.map(nth => ({ nth, kind: kindOf(m[1]) })) : null; }
      m = new RegExp('^(?:(all|every|each)(?: (?:one )?of)?(?: (?:the|my|our|these|those))?(?: other)? ' + KIND + '|the (songs|hymns|presentations|slideshows|videos|pictures|images|(?:bible )?(?:passages|verses|readings)|countdowns|headings)|(everything|all))(?: (?:that (?:comes|is) )?(before|after) (.+?))?(?:,? (?:except(?: for)?|apart from|but not|but keep|and keep) (.+))?$', 'i').exec(s);
      if (!m || m[4] && !m[5] && !m[7]) return null; const by = m[5] && one(m[6]), but = m[7] ? many(m[7], whole) : []; if (m[5] && !by) return null; return [{ all: true, kind: kindOf(m[2] || m[3]), ...(by ? { [m[5].toLowerCase()]: by } : {}), ...(but.length ? { but } : {}) }];
    }
    // several things: "a, b and c". A name with "and" in it stays whole when the library has it
    function many(s, list) {
      const g0 = group(s); if (g0) return g0; const p = s.split(/(\s*,\s*(?:and |then |plus )?|\s+(?:and then|and|then|plus)\s+|\s*&\s*)/i), n = [], out = []; for (let i = 0; i < p.length; i += 2) if (p[i].trim()) n.push(i);
      for (let a = 0; a < n.length; a++) {
        let took = false; for (let b = n.length - 1; b > a; b--) { const x = one(p.slice(n[a], n[b] + 1).join('')); if (x && x.name && list && (match(x.name, list).n || 0) >= 84) { out.push(x); a = b; took = true; break; } }
        if (!took) { const g = group(p[n[a]]); if (g) { out.push(...g); continue; } const tw = /^(.+?)\s+(?:twice|two times)$/i.exec(p[n[a]].trim()), x = one(tw ? tw[1] : p[n[a]]); if (x) out.push(x, ...(tw ? [x] : [])); }
      }
      return out;
    }
    const COPY = '(?:copy|duplicate|clone|reuse)', NOUN = "(?:service|service order|order(?: of service)?|set ?list|set|line ?up|programme|program|running order|plan|list|songs?|one)";
    // another service, as words: "last week's", "last Sunday's service", "this one", "the youth service", "27 December"
    function source(raw) {
      let t = H.plain(raw).toLowerCase().replace(/[\s,.!?]+$/, '').replace(/^(?:the same as |same as )/, '').replace(new RegExp(`^(?:the )?${NOUN} (?:from|of|on|for|we had|we did) (?=\\S)`), '').replace(/^(?:the|my|our) /, ''), m; const cut = t.replace(new RegExp(`\\s+${NOUN}$`), ''), bareT = cut.replace(/'s$|(?<=week)s$/, '').trim(), list = lib.services || [];
      if (/^(?:this|the current|current|open|the open)$/.test(bareT) && (cut !== t || /^(?:this|this one)$/.test(t)) || /^(?:here|it)$/.test(t)) return { now: true };
      if ((m = /^(?:last|previous|the previous) week(?:'?s)?(?: ((?!.*\b(?:to|for|on|and|with|but|as)\b).+))?$/.exec(bareT))) return { week: true, ...(m[1] ? { name: m[1].replace(new RegExp(`\\s*${NOUN}$`), '') || undefined } : {}) };
      if (/^(?:last|previous|latest|most recent)$/.test(bareT) && cut !== t && !/songs?$/.test(t)) return { last: true };
      if ((m = new RegExp(`^(?:last|previous) (${WD})(?:'?s)?$`).exec(bareT))) { const x = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12); x.setDate(x.getDate() - ((x.getDay() - DAYS.indexOf(m[1]) + 7) % 7 || 7)); return { day: x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') }; }
      if (new RegExp(`^${WHEN}$`).test(bareT)) { const d = day(bareT, now); if (!d) return null; const back = (d.slice(0, 4) - 1) + d.slice(4); return { day: !list.some(x => x.day === d) && new RegExp(DATE).test(bareT) && !/\d{4}/.test(bareT) && list.some(x => x.day === back) ? back : d }; }
      const s = list.filter(x => score(cut, x.name) >= 80 || score(t, x.name) >= 80); return s.length && bareT ? { name: s[0].name } : null;
    }
    // the service that is to be made: "Sunday's service", "a new youth service for 8 January called Camp"
    function target(raw) {
      let t = H.plain(raw).trim(), m; if (!new RegExp(`\\b(?:service|set ?list|order|set|line ?up|programme|plan)\\b|^(?:for |on )?(?:the )?${WHEN}(?:'s)?$|\\bnext week`, 'i').test(t)) return null;
      let name = ''; if ((m = /\s+(?:called|named|titled)\s+(.+)$/i.exec(t))) { name = m[1]; t = t.slice(0, m.index); } const fresh = /\b(?:new|another|separate)\b/i.test(t), w = new RegExp(`\\b${WHEN}\\b`, 'i').exec(t), d = w ? day(w[0], now) : ''; if (w && !d) return null;
      if (!name) { const left = (w ? t.replace(w[0], ' ') : t).replace(/\bnext week(?:'s)?\b/i, ' ').replace(/'s\b/g, ' ').replace(/\b(?:a|an|the|my|our|this|new|another|separate|for|on|to|me|us|brand|service|set ?list|set|order|of|line ?up|programme|plan)\b/gi, ' ').replace(/\s+/g, ' ').trim(); if (left.split(' ').length > 3) return null; if (left) name = left[0].toUpperCase() + left.slice(1) + ' service'; }
      return { ...(fresh ? { fresh: true } : {}), ...(d ? { day: d } : {}), ...(name ? { name } : {}) };
    }
    // a whole request about services: copying one, reading or opening an older one, its name and its date -> a list of commands, or null
    function services(raw) {
      let s = raw.trim().replace(/^[\s,;:.]+|[\s,;.!?]+$/g, ''), m; const lead = POLITE.exec(s); if (lead) s = s.slice(lead[0].length); for (let b = ''; b !== s;) { b = s; s = s.replace(AFTER, '').replace(/[\s,;.!?]+$/, ''); }
      // "... but without the second song", "... but with X instead of Y"
      if ((m = /^(.+?),?\s+(?:but |and )?(?:without|except(?: for)?|minus|leaving out|leave out|not)\s+(.+)$/i.exec(s))) { const a = services(m[1]); if (a && a[0].from && a[0].do === 'service') { other = true; const items = many(m[2], whole); return items.length ? [...a, { do: 'remove', items }] : null; } }
      if ((m = /^(.+?),?\s+(?:but |and )?with\s+(.+?)\s+(?:instead of|in place of|rather than)\s+(.+)$/i.exec(s))) { const a = services(m[1]); if (a && a[0].from && a[0].do === 'service') { other = true; const x = one(m[3]), items = many(m[2], whole); return x && items.length ? [...a, { do: 'replace', a: x, items }] : null; } }
      if ((m = /^(.+?),?\s+(?:but |and |plus )(?:with |add )?(.+)$/i.exec(s)) && /\b(?:from|same|copy|based)\b/i.test(m[1])) { const a = services(m[1]); if (a && a[0].from && a[0].do === 'service') { other = true; const c = clause(/^(?:add|remove|swap|move|replace|change|put|take)\b/i.test(m[2]) ? m[2] : 'add ' + m[2]); return c && c.do === 'add' ? [...a, c] : null; } }
      const made = (from, t) => [{ do: 'service', from, ...t, make: true }]; let f, t; if ((m = /^(.+?) again$/i.exec(s)) && (f = source(m[1])) && !f.now && !f.name) return made(f, {});
      if ((m = new RegExp(`^(?:${COPY}|repeat)\\s+(.+)$`, 'i').exec(s))) {
        if ((f = source(m[1]))) return made(f, {});
        for (const x of [...m[1].matchAll(/\s+(?:to|for|onto|into|on|as)\s+/gi)]) if ((f = source(m[1].slice(0, x.index))) && (t = target(m[1].slice(x.index + x[0].length)))) return made(f, t);
        return null;
      }
      if ((m = /^(?:make|build|create|plan|prepare|put together|start|set up|do|fill|have)\s+(?:me |us )?(.+?)\s+(?:from|based on|using|out of|like|with|(?:be )?(?:exactly )?(?:the )?same as|as a copy of|a copy of)\s+(.+)$/i.exec(s)) && (t = target(m[1])) && (f = source(m[2]))) return made(f, t);
      if ((m = /^(?:start|begin|work|go) (?:from|with|off)\s+(.+)$/i.exec(s)) && (f = source(m[1])) && !/\bsongs?$/i.test(s)) return made(f, {});
      if ((m = /^(?:use|take|do|repeat|have)\s+(.+?)\s+(?:for|on|as|again for|again on)\s+(.+)$/i.exec(s)) && (f = source(m[1])) && (t = target(m[2]))) return made(f, t);
      if ((m = new RegExp(`^(?:(?:do|make|use|have|sing|keep|add|run|it's|it is|we(?:'re| are) doing|we(?:'ll| will) do) )?(?:it |everything )?(?:exactly )?(?:the )?same(?: (?:${NOUN}s?|thing|service order))?(?: again)? (?:as|like) (.+)$`, 'i').exec(s))) {
        if ((f = source(m[1]))) return made(f, {}); const x = /^(.+?)\s+(?:for|on)\s+(.+)$/i.exec(m[1]); return x && (f = source(x[1])) && (t = target(x[2])) ? made(f, t) : null; }
      if ((m = /^(?:open|go (?:back )?to|load|switch to|show(?: me)?)\s+(.+)$/i.exec(s)) && !/songs?$/i.test(s) && (f = source(m[1])) && (f.week || f.last || f.day && f.day < iso)) return [{ do: 'service', from: f, open: true }];
      if ((m = /^(?:what|which songs?)(?: songs?)?(?: did we (?:sing|do|use|play|have)| was in| were in| is in|'s in| was| were)(?: (?:on|in))?\s+(.+)$/i.exec(s)) && (f = source(m[1])) && (f.name && /\b(?:was|were|did)\b/i.test(s) || f.week || f.last || f.day && f.day < iso)) return [{ do: 'tell', about: 'then', from: f }];
      if ((m = /^(?:add|use|include|bring in|bring over|put in|put|insert|get|take)\s+(?:in )?(?:all |all of )?(?:the )?(songs?|items|everything|presentations|passages)\s+(?:from|of|in|we (?:did|sang|had|used)(?: (?:on|in))?)\s+(.+)$/i.exec(s))) { const x = m[2].replace(new RegExp(`\\s+(?:to|in|into|here|as well)(?: ${SERVICE.replace('|next ', '|')})?$`, 'i'), ''); f = source(x); if (f && !f.now) return [{ do: 'addFrom', from: f, kind: kindOf(m[1]) }]; }
      if ((m = /^(?:add|use|include|bring in|bring over|put in|put|insert)\s+(?:all |all of )?(.+?)\s+(songs|items|presentations|passages)(?:\s+(?:to|in|into) .+)?$/i.exec(s)) && (f = source(m[1] + ' ' + m[2])) && !f.now && !f.name) return [{ do: 'addFrom', from: f, kind: kindOf(m[2]) }];
      if ((m = /^((?:add|put|insert|include)\s+.+)\s+(?:to|in|into|on|onto)\s+(.+)$/i.exec(s)) && (f = source(m[2])) && (f.week || f.last || f.day && f.day < iso)) { other = true; const c = clause(m[1]); return c && ['add', 'addTheme'].includes(c.do) ? [{ do: 'service', from: f, open: true }, c] : null; }
      if ((m = /^(.+?)\s+(?:is |should be |will be )?(?:exactly )?(?:the )?same as\s+(.+)$/i.exec(s)) && !ASKS.test(s) && (t = target(m[1])) && (f = source(m[2]))) return made(f, t);
      // the name and the date of the open service
      if ((m = new RegExp(`^(?:rename|call)\\s+(?:it|this(?! )|this(?= (?:to|as) )|(?:the|this|my|our)(?: open| current)? (?:service|set ?list|list|order))\\s+(?:to |as |into )?(.+)$`, 'i').exec(s)) || (m = /^(?:change|set) (?:the |its )?(?:service(?:'s)? )?name(?: of (?:the|this|our|my) service)? to\s+(.+)$/i.exec(s))) { const n = H.plain(m[1]).replace(/^["“]|["”]$/g, '').trim(); return n ? [{ do: 'rename', name: n[0].toUpperCase() + n.slice(1) }] : null; }
      if ((m = new RegExp(`^(?:move|change|set|shift|reschedule|put)\\s+(?:the |its )?(?:(?:date|day)(?: (?:of|for) (?:the|this|our|my) service)?|(?:the|this|our|my)?\\s*service(?:'s)?(?: (?:date|day))?)\\s+(?:to|for|on)\\s+(?:the )?(${WHEN})$`, 'i').exec(s))) { const d = day(m[1], now); return d ? [{ do: 'redate', day: d }] : null; }
      if (new RegExp(`^(?:reverse|flip|turn around)\\s+(?:the )?(?:order(?: of)?\\s*)?(?:${SERVICE}|everything|it|the songs|the items)?$`, 'i').test(s) && !/^(?:reverse|flip|turn around)$/i.test(s)) return [{ do: 'reverse' }];
      // "plan Sunday with ..."
      if ((m = new RegExp(`^(?:plan|prepare|build|make|set up|do|fill|start)\\s+(?:for )?(${WHEN})(?:'s)?\\s*(?:with|using|:|,)\\s+(.+)$`, 'i').exec(s))) { const d = day(m[1], now); other = true; const c = d && clause('add ' + m[2]); return c ? [{ do: 'service', day: d, make: true }, ...(c.do === 'several' ? c.list : [c])] : null; }
      return null;
    }
    // a countdown as an item: "a countdown of 5 minutes", "a countdown until 10:30"
    const clock = s => {
      const d = digits(s), n = /(\d+(?:\.\d+)?)[\s-]*(?:min(?:ute)?s?|m)\b/i.exec(d), u = /\b(?:until|till|to|for|at)\s+(\d{1,2})(?::|\.)?(\d\d)?\s*(am|pm)?\b(?![\s-]*min)/i.exec(d);
      return { timer: n ? +n[1] : 5, until: u && !n ? String((+u[1] % 12) + (/pm/i.test(u[3] || '') ? 12 : /am/i.test(u[3] || '') || +u[1] !== 12 && +u[1] < 13 ? 0 : 12) + (+u[1] > 12 ? 12 : 0)).padStart(2, '0') + ':' + (u[2] || '00') : '' };
    };
    // a list with different things in it: "three songs about grace, a welcome slide and John 3:16", each with its own place if it has one
    function mixed(x) {
      const p = x.split(/\s*,\s*(?:and |then |plus )?|\s+(?:and then|and|then|plus)\s+|\s*&\s*/i).map(y => y.trim()).filter(Boolean); if (p.length < 2) return null; const parts = []; let special = 0, placed = 0;
      for (let i = 0; i < p.length; i++) {
        const w = place(p[i]), q = (w ? w.rest : p[i]).trim(), at = w ? { at: w.at, before: w.before, after: w.after } : null, h = /^(?:a |an |the )?(?:heading|title|section|divider)\s*(?:called|named|for|saying|titled|:)?\s+(.+)$/i.exec(q), y = h || /\bcountdown\b/i.test(q) ? null : theme(q); let it;
        if (/\bcountdown\b/i.test(q)) it = [clock(q)]; else if (h) it = [{ head: H.plain(h[1]) }]; else if (/^(?:a |an |the |some |our )?(?:new )?welcome (?:slides?|slide ?show|presentation)$/i.test(q)) it = [{ welcome: true }]; else if (y) it = [{ about: y.about, n: y.n }];
        if (it) special++; else {
          const u = q.replace(/\s+(?:under|below|beneath|after) (?:it|that|them)$/i, ''), last = parts[parts.length - 1]; it = many(u, whole); if (!it.length) return null;
          const sure = it.every(z => z.ref || z.sure || z.it || z.nth || (match(z.name, known).n || 0) >= 80); if (!sure && last && !last.at && last.items.length === 1 && (last.items[0].about || last.items[0].head)) { const k = last.items[0].about ? 'about' : 'head'; last.items[0][k] += ' and ' + H.plain(q); if (at) { last.at = at; placed++; } continue; }
          if (!sure && it.some(z => /^(?:an?|some) /i.test(z.name || ''))) return null;
        }
        if (at && i < p.length - 1) placed++; parts.push({ items: it, at });
      }
      if (parts.length < 2 && !placed || !special && !placed) return null; const l = []; let run = [];
      for (const q of parts) { run.push(...q.items); if (q.at) { l.push({ do: 'add', items: run, ...q.at }); run = []; } } if (run.length) l.push({ do: 'add', items: run }); return l.length === 1 ? l[0] : { do: 'several', list: l };
    }

    function trouble(s) {
      const t = H.plain(s).toLowerCase(); if (/^(?:help|help me|diagnose|troubleshoot|(?:run a |do a )?(?:full )?check(?:[- ]?up)?|check (?:everything|the set ?up|my set ?up|for problems)|are we (?:all )?(?:ready|set|good).*|is everything (?:ready|ok|okay|set|working).*|am i ready.*|(?:what'?s|something'?s|something is|what is) wrong.*|(?:it'?s|it is|this is|lamp is|nothing is|nothing'?s) ?(?:not )?working.*|.*\bdoesn'?t work)$/.test(t) && !/phone|sound|metronome|projector|internet|wi-?fi|chord/.test(t)) return { do: 'check', about: 'all' };
      const bad = /\b(nothing|not|isn'?t|aren'?t|can'?t|cannot|won'?t|doesn'?t|don'?t|didn'?t|no|blank|black|dark|frozen|stuck|broken|missing|wrong|problem|trouble|gone|disappeared|fix|lost|unable)\b/.test(t); if (!bad) return null;
      const on = /\b(phones?|qr|musicians?|chords?)\b/.test(t) ? 'phones' : /\b(metronome|click|beat)\b/.test(t) ? 'metronome' : /\b(sound|audio|hear|music|volume|silent)\b/.test(t) ? 'sound' : /\b(internet|wi-?fi|online)\b/.test(t) ? 'internet' : /\b(projector|screens?|tv|television|display|monitor|showing?|slides?|words|lyrics|appear|appearing|coming up|see)\b/.test(t) ? 'screen' : '';
      return on ? { do: 'check', about: on } : null;
    }
    function question(s) {
      const t = H.plain(s).toLowerCase().replace(/[?.!\s]+$/, ''); let m;
      if (/^what(?:'?s| is) (?:next|coming(?: up)?(?: next)?|after this)$/.test(t)) return { do: 'tell', about: 'next' };
      if (/^what(?:'?s| is) (?:live|on(?: the)? (?:screens?|projector)|showing|on now)(?: now| right now)?$/.test(t)) return { do: 'tell', about: 'live' };
      if (rx('^(?:what|which songs?)(?:\'?s| is| are| do we have)? ?(?:in|on|we have in)? ?~S$').test(t)) return { do: 'tell', about: 'service' };
      if ((m = /^when did we (?:last )?(?:sing|do|use|play|have) (.+?)(?: last)?$/i.exec(s.replace(/[?.!\s]+$/, '')))) return { do: 'history', item: one(m[1]) };
      if (/^(?:what|which) songs? (?:did|have|do) we (?:sing|sung|sang|used?|done|do|played?)\b/.test(t)) return { do: 'history' };
      if (/^(?:what|which) songs? (?:haven'?t|have not|didn'?t) we\b/.test(t)) return { do: 'history', unused: true };
      if ((m = /^do (?:we|i) have (?:any )?songs? (?:about|on|for) (.+)$/.exec(t))) return { do: 'find', about: m[1] };
      if ((m = /^(?:do (?:we|i) have|have we got|is) (.+?)(?: in (?:the |my |our )?(?:library|songs|lamp))?$/i.exec(s.replace(/[?.!\s]+$/, ''))) && (/^(?:do|have)/i.test(s) || /(?:library|songs|lamp)$/.test(t))) return { do: 'find', item: one(m[1]) };
      if (/^(?:why|is|are|where|how (?:do|can) i (?:fix|solve|sort)|what)/.test(t)) return trouble(s);
      return null;
    }

    function clause(raw) {
      let s = raw.trim().replace(/^[\s,;:.]+|[\s,;.!?]+$/g, ''), m; if (!s) return { do: 'nothing' };
      if (/^(?:thanks|thank you|cheers|great|perfect|nice)\b[^a-z]*$/i.test(s)) return { do: 'nothing' };
      const lead = POLITE.exec(s); if (!lead && ASKS.test(s)) return question(s); if (lead) s = s.slice(lead[0].length);
      for (let b = ''; b !== s;) { b = s; s = s.replace(AFTER, '').replace(/[\s,;.!?]+$/, ''); } if (!s) return { do: 'nothing' };
      if (/^(?:do not|don'?t|never|no need to)\b/i.test(s) && !trouble(s)) return { do: 'leave' };
      if (ASKS.test(s) && !/^have\b/i.test(s)) { const q = question(s); if (q) return q; }
      const d = digits(s), low = s.toLowerCase();

      if ((m = rx('^(?:undo|take back|revert) (?:the )?last ~N(?: (?:things?|changes?|steps?|ones?))?$').exec(s)) || (m = /^undo (?:it |that )?(twice)$/i.exec(s))) return { do: 'undo', n: /twice/i.test(m[1]) ? 2 : Math.min(20, num(m[1])) };
      if (/^(?:undo|revert|take (?:that|it) back|put (?:it|that|everything) back)(?: that| it| the last (?:one|thing|change))?$/i.test(s)) return { do: 'undo' };

      // a message to the band is passed on as it was typed
      m = /^(?:send|show|put up|flash|display)\s+(?:a |the |this )?message\s*(?:to\s+(?:the |all the )?(band|team|musicians?|phones?|choir|singers?|everyone|everybody|all|congregation|church|main screen|projector)\b)?\s*(?:saying|that says|to say|that|[:,-])?\s*(.*)$/i.exec(s)
        || /^(?:message|text|tell|notify|let|ask|remind|warn)\s+(?:the |all the )?(band|team|worship team|musicians?|phones?|choir|singers?|drummer|guitarists?|bassist|pianist|keyboard player|(?:everyone|everybody|people|those) on (?:the )?stage|everyone|everybody|congregation|church)\s*(?:know(?: that)?\s+|that\s+|to\s+|[:,-]\s*)?(.*)$/i.exec(s) || (m = /^send\s+(.+?)\s+to\s+(?:the |all the )?(band|team|musicians?|phones?|choir|singers?|everyone|congregation)$/i.exec(s)) && [m[0], m[2], m[1]] || (m = /^message\s*[:,-]\s*(.+)$/i.exec(s)) && [m[0], '', m[1]];
      if (m) { let t = H.back(m[2]).trim().replace(/^(?:to|that|saying)\s+(?=\S)/i, '').replace(/^["“]|["”]$/g, ''); return t ? { do: 'message', text: t[0].toUpperCase() + t.slice(1), all: /everyone|everybody|all|congregation|church|main|projector/i.test(m[1] || '') && !/stage/i.test(m[1] || '') } : { do: 'message', text: '' }; }
      if (/^(?:clear|remove|hide|take (?:down|off)|stop)\s+(?:the |that )?(?:band )?message$/i.test(s)) return { do: 'unmessage' };

      // a private note beside an item of the service
      if ((m = /^(?:(?:add|put|write|leave|make|set)\s+)?(?:a |the )?(?:private )?note\s+(?:to|on|for|under|beside|next to|by|about)\s+(.+?)(?:\s*[:,]\s*|\s+-\s+|\s+(?:saying|that says|to say|that)\s+)(.+)$/i.exec(s))) { const x = one(m[1]), t = H.back(m[2]).trim().replace(/^["“]|["”]$/g, ''); return x && t ? { do: 'note', item: x, text: t[0].toUpperCase() + t.slice(1) } : null; }

      if ((m = /^(?:add|write|make|put) (?:a |the )?(?:private )?note\s*[:,-]\s*(.+)$/i.exec(s))) { const t = H.back(m[1]).trim(); return { do: 'note', item: { it: true }, text: t[0].toUpperCase() + t.slice(1) }; }

      // v3.5: the live song: round and round, counted in, or in another key for the whole band
      if (/^(?:(?:stop|end|cancel)(?: the)? (?:loop|looping|repeating)|(?:move|carry) on from the loop)$/i.test(s)) return { do: 'loop', on: false }; if (/^(?:loop|keep repeating|keep looping|vamp(?: on)?)(?: (?:this|it|the (?:section|part)|this (?:section|part|one)))?$/i.test(s)) return { do: 'loop', on: true };
      if (/^(?:count (?:the band|us|them|everyone|everybody|me)? ?in|(?:give (?:the band|us|them) a |start (?:a |the )?)count[- ]?in)$/i.test(s)) return { do: 'countin' };
      if ((m = /^(?:take|move|bring|put) the (?:whole )?band (up|down)(?: by)? (?:a |an |one |(two|2|three|3) )?(half[- ]?steps?|semi-?tones?|half[- ]?tones?|(?:whole )?steps?|(?:whole )?tones?|keys?)$/i.exec(s))) return { do: 'bandkey', by: (/down/i.test(m[1]) ? -1 : 1) * ({ two: 2, 2: 2, three: 3, 3: 3 }[(m[2] || '').toLowerCase()] || 1) * (/half|semi|key/i.test(m[3]) ? 1 : 2) }; if (/^(?:take|move|bring|put) the (?:whole )?band back to the (?:original|song'?s(?: own)?) key$/i.test(s)) return { do: 'bandkey', home: true };
      // the metronome
      if ((m = rx('^(?:(?:set|change|put|make|turn|have|get|bring|start|slow|speed|move)\\s+)?(?:(?:the|a|it|things|up|down)\\s+)*(?:~M\\s*)?(?:up |down )?(?:(?:to|at|is|on|of)\\s+)?(?:about |around |roughly )?~N\\s*(?:bpm|beats(?: (?:per|a) minute)?)?$').exec(d)) && (rx('\\b~M\\b').test(s) || /\b(slow|speed|beats)\b/i.test(s)) && !rx('min(?:ute)?s\\b').test(s)) return { do: 'metro', bpm: +m[1] };
      if ((m = rx('^(?:(?:set|change|put|make)\\s+)?(?:the\\s+)?(?:~M|time signature|time)\\s*(?:to|in|into)?\\s*(\\d+)\\s*\\/\\s*(\\d+)$').exec(s))) return { do: 'metro', sig: m[1] + '/' + m[2] };
      if ((m = rx('^(?:(start|play|turn on|switch on|enable|resume)|(stop|pause|turn off|switch off|kill|mute|disable|silence))\\s+(?:the\\s+)?~M$').exec(s)) || (m = rx('^(?:turn |switch )?(?:the )?~M (?:(on)|(off))$').exec(s))) return { do: 'metro', on: !!m[1] };
      if ((m = /^(?:(?:make|set|have|take|get) )?(?:(?:the )?(?:metronome|click|tempo|beat|it|speed) )?(?:(?:a )?(?:bit|little|touch) )?(faster|slower|quicker)(?: by (\d+))?$/i.exec(d)) || (m = /^(speed up|slow down)(?: (?:the )?(?:metronome|click|tempo|beat|it))?(?: (?:a )?(?:bit|little))?(?: by (\d+))?$/i.exec(d)) || (m = /^(speed|slow) (?:the )?(?:metronome|click|tempo|beat|it) (?:up|down)(?: (?:a )?(?:bit|little))?(?: by (\d+))?$/i.exec(d))) return { do: 'metro', by: (/slow/i.test(m[1]) ? -1 : 1) * (+m[2] || 4) };

      // the speaker's timer and countdowns
      if (/\b(?:timer|speaker|preacher|pastor)\b/i.test(d) && !/\b(?:countdown|metronome|slides?|song)\b/i.test(d)) {
        if ((m = /^(?:add|give|take|remove|subtract)\b.*?\b(\d+) ?(?:(?:more|extra|another) )?min(?:ute)?s?\b(?: (?:more|extra))?/i.exec(d)) && (/^(?:add|take|remove|subtract)\b/i.test(d) || /\b(?:more|extra|another)\b/i.test(d))) return { do: 'talk', add: (/^(?:add|give)/i.test(d) ? 1 : -1) * m[1] };
        if (/\b(?:finish|finishes|end|ends|stop at|until|till)\b/i.test(d) && /\b\d{1,2}[:.]\d\d\b/.test(d) && !/\?$|^(?:when|what|does|will|is)\b/i.test(s)) { const u = clock(s.replace(/(\d)\.(\d\d)/, '$1:$2')).until; if (u) return { do: 'talk', until: u }; }
      }
      if (/^(?:add|put|insert|include|have|pop|place|stick|slot|queue|schedule|line up)\s/i.test(s)) { const y = mixed(s.replace(/^\S+\s+(?:up\s+|in\s+|on\s+|me\s+)?/i, '').replace(INTO, '')); if (y) return y; }
      if ((m = /\bcountdown\b/i.exec(s)) && !/^(?:remove|delete|take|move|clear)\b/i.test(s)) {
        const k = clock(s), now = /^(?:start|begin|show|run|play)\b/i.test(s) && !INTO.test(s), p = place(s.replace(INTO, ''));
        return { do: now ? 'countdown' : 'add', ...(now ? { mins: k.timer, until: k.until } : { items: [k], ...(p ? { at: p.at, before: p.before, after: p.after } : {}) }) };
      }
      if (/\btimer\b/i.test(s) || /^give (?:the )?(?:speaker|preacher|pastor)\b/i.test(s)) {
        const n = /(\d+)[\s-]*min/i.exec(d) || /\b(?:to|for|at)\s+(\d+)$/i.exec(d); if (/^(?:reset|restart)\b/i.test(s)) return { do: 'talk', reset: true }; if (/^(?:stop|pause|turn off)\b/i.test(s)) return { do: 'talk', on: false };
        return /^(?:start|set|give|run|begin|turn on|put|make|change)\b/i.test(s) && (n || /^(?:start|run|begin|turn on)\b/i.test(s)) ? { do: 'talk', ...(n ? { mins: +n[1] } : {}), ...(/^(?:set|change|make)\b/i.test(s) ? {} : { on: true }) } : null;
      }

      // the screens
      if ((m = /^(?:(start|begin|show|stop|end|hide)|turn|switch) (?:(on|off) )?(?:the )?(?:live )?(?:subtitles?|captions?)(?: (on|off))?$/i.exec(s)) && (m[1] || m[2] || m[3])) return { do: 'listen', subs: true, on: /start|begin|show|on/i.test(m[2] || m[3] || m[1]) };
      if ((m = /^(?:(start|begin|stop|end)|turn|switch) (?:(on|off) )?(?:the )?(?:listening(?: presenter)?|(?:the )?ai control|(?:ai )?presenter|listener|microphone|mic)(?: (on|off))?$/i.exec(s)) && (m[1] || m[2] || m[3])) return { do: 'listen', on: /start|begin|on/i.test(m[1] || m[2] || m[3]) };
      if (/^(?:(?:go |turn |make |set )?(?:the |all )?(?:screens? |projector |it )?(?:to )?(?:black|blank)(?: ?out)?(?: (?:the |all )?(?:screens?|projector|everything|it))?|(?:turn off|hide) (?:the |all )?screens?)$/i.test(s)) return { do: 'screen', to: 'black' };
      if (/^(?:clear|hide|take (?:off|down)|remove) (?:the |all )?(?:words|lyrics|slides?|text|screens?)$/i.test(s)) return { do: 'screen', to: 'clear' };
      if (/^(?:(?:show|bring back|unhide|restore|turn on|put back)(?: (?:the )?(?:words|lyrics|screens?|slides?|text|it))?(?: (?:again|back))?|un-?(?:black|blank|clear|hide)(?: (?:the )?(?:screens?|words))?|bring (?:it|(?:the )?(?:words|screens?|lyrics)) back)$/i.test(s)) return { do: 'screen', to: 'show' };
      if (/^(?:show |go to |use )?(?:the )?desktop$/i.test(s)) return { do: 'screen', to: 'desktop' };
      if ((m = /^(open|close|turn on|turn off|start|switch on|switch off)\s+(?:the )?(?:projector|output|main screen|second screen|projector window|output window)$/i.exec(s))) return { do: 'projector', on: !/close|off/i.test(m[1]) };
      if ((m = /^(?:set |change |put |make |show |have |use )?(?:it |songs? |the words )?(?:to |as )?(\d) lines?(?: of (?:words|text))? (?:per|on each|on every|a|each) slide$/i.exec(d))) return { do: 'lines', n: +m[1] };
      if ((m = /^(?:set |change |make )?(?:the )?(?:cross-?)?fade(?: time)?\s*(?:to|of|for|=)?\s*(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)?$/i.exec(d))) return { do: 'fade', secs: +m[1] };
      if (/^(?:go |move )?(?:to )?(?:the )?next(?: slide| one| page)?$/i.test(s) || /^(?:go )?forwards?$/i.test(s)) return { do: 'slide', by: 1 };
      if (/^(?:go |move )?(?:to )?(?:the )?(?:back|previous|last)(?: (?:a |one )?slide| one| page)?$/i.test(s) && !/^last$/i.test(s)) return { do: 'slide', by: -1 };
      if ((m = /^(?:go |move |skip )?(?:to )?(?:the )?(next|previous) (?:song|item|thing)$/i.exec(s))) return { do: 'item', by: /next/i.test(m[1]) ? 1 : -1 };
      const GO = /^(?:go (?:back )?to|jump (?:back )?to|back to|skip to|show|display|project|sing|play|present|repeat|do|start with|go live with|send|switch to|bring up|pull up|put up)\s+(?:me )?/i;
      if ((m = rx(`^(?:the )?(${SEC})(?: ?~N)?(?: again)?$`).exec(s.replace(GO, '')))) return { do: 'section', name: m[1].toLowerCase().replace(/^(pre|post)[- ]?chorus$/, '$1-chorus').replace('introduction', 'intro') + (m[2] ? ' ' + num(m[2]) : '') };
      if ((m = rx('^(?:the )?(?:slide|page) (?:number )?~N$').exec(s.replace(GO, '')))) return { do: 'slide', to: num(m[1]) };
      if (GO.test(s) && /^(?:the )?first slide$/i.test(s.replace(GO, ''))) return { do: 'slide', to: 1 };

      // songs: themes, key, tempo
      if (/^(?:label|tag|categori[sz]e|classify|sort|organi[sz]e|group|suggest themes for|find themes for)\s+(?:and \w+ )?(?:all )?(?:of )?(?:the |my |our )*(?:songs?|library|song list)\b/i.test(s) || /^(?:suggest|add|find) (?:song )?themes$/i.test(s)) return { do: 'themes' };
      if ((m = /^(?:label|tag|mark)\s+(.+?)\s+(?:as|with|under)\s+(?:the themes? )?(.+)$/i.exec(s))) return { do: 'tag', item: one(m[1]), tags: H.plain(m[2]).replace(/^a(?:n)? /i, '').replace(/ songs?$/i, '').split(/\s*(?:,|&|\band\b)\s*/i).filter(Boolean) };
      if ((m = /^(?:(?:set|change|make|put)\s+)?(?:its|the song'?s) (?:tempo|bpm|speed)\s+(?:to|at|=)?\s*(\d+)(?: ?bpm)?$/i.exec(d))) return { do: 'tempo', item: { it: true }, bpm: +m[1] };
      if ((m = /^(?:set|change|make|put|do|play)\s+(.+?)\s+(?:to |at |in )?(\d{2,3}) ?bpm$/i.exec(d)) && !rx('^(?:the )?~M$').test(m[1])) { const it = one(m[1]); if (it && (it.it || it.nth || it.name && (match(it.name, known).n || 0) >= 80)) return { do: 'tempo', item: it, bpm: +m[2] }; }
      // up and down by steps: "transpose Way Maker up 2", "take every song down a tone"
      if ((m = rx("^(?:transpose|raise|lower|take|put|bring|shift|change|move|make|drop)\\s+(?:the key of )?(.+?)\\s+(?:(up|down|higher|lower)\\s+)?(?:by )?(?:(an?|one|another)|~N)?\\s*(semitones?|half[- ]?(?:steps?|tones?)|whole[- ]?(?:steps?|tones?)|tones?|steps?)?(?:\\s+(up|down|higher|lower))?$").exec(s)) && (m[2] || m[6] || /^(?:raise|lower|drop)/i.test(s)) && (m[5] || /^transpose/i.test(s) && m[4])) {
        const items = many(m[1].replace(/'s key$/i, '').replace(/^(?:the key|its key)$/i, 'it'), whole), k = (num(m[4]) || 1) * (/^(?:tone|step|whole)/i.test(m[5] || '') ? 2 : 1); if (items.length && k < 12) return { do: 'key', ...(items.length > 1 || items[0].all ? { items } : { item: items[0] }), by: /down|lower/i.test(m[2] || m[6] || '') || !(m[2] || m[6]) && /^(?:lower|drop)/i.test(s) ? -k : k };
      }
      if ((m = /^(?:set|change|make|put)\s+(?:the )?(?:tempo|bpm|speed)\s+(?:of|for)\s+(.+?)\s+(?:to|at|=)\s*(\d+)(?: ?bpm)?$/i.exec(d))) return { do: 'tempo', item: one(m[1]), bpm: +m[2] };
      if ((m = /^(?:change|set|put|transpose|move|switch|raise|lower|play|do|make)\s+(?:the key of )?(.+?)\s+(?:to|in|into)\s+(the key of |key of |key )?([A-Ga-g])( ?flat| ?sharp|b|#|♭|♯)?( ?minor|m)?(?: major)?$/.exec(s)) && (m[2] || /[A-G]/.test(m[3])) && !/^(?:the )?(?:metronome|tempo|click|screens?)$/i.test(m[1])) { const w = m[1].replace(/^(?:the key|its key|the song'?s key)$/i, 'it').replace(/[\s,]+(?:both|all)$/i, ''), its = many(w, whole).map(y => y.nth && !y.kind ? { ...y, kind: 'song' } : y), more = its.length > 1 || its[0] && its[0].all; return { do: 'key', ...(more ? { items: its } : { item: one(w) }), key: m[3].toUpperCase() + (m[4] ? /flat|b|♭/i.test(m[4]) ? 'b' : '#' : '') + (m[5] ? 'm' : '') }; }

      // backgrounds already in LAMP. Designing a new one is left to Gemini
      if ((m = /^(?:use|set|make|put|have)\s+(.+?)\s+(?:as|for|to be)\s+(?:the |my |our )?(?:default |song )?background$/i.exec(s)) || (m = /^(?:set|change|switch)\s+(?:the |my |our )?(?:default |song )?background\s+to\s+(.+)$/i.exec(s))) return { do: 'background', name: H.plain(m[1]).replace(/^the /i, '') };

      // finding
      const WEB = /\s+(?:on|from|off|in|over)\s+(?:the )?(?:web|internet|online|net|google)$|\s+online$/i;
      if (/^(?:find|search(?: for)?|look (?:up|for)|get|download|import|fetch|add|search the (?:web|internet) for|google)\s/i.test(s) && (WEB.test(s) || /^(?:google|search the (?:web|internet) for|download|import)\b/i.test(s))) { const x = one(s.replace(/^(?:search the (?:web|internet) for|google|find|search(?: for)?|look (?:up|for)|get|download|import|fetch|add)\s+(?:me )?/i, '').replace(WEB, '')); return x && x.name && !/https?:/i.test(x.name) ? { do: 'web', item: x } : null; }
      if ((m = /^(?:(?:find|search(?: for)?|look (?:up|for)|list|show)\s+)?(?:me )?(?:all |some |any )?(?:the |my |our )?songs?\s+(about|on|for|with|in|by)\s+(.+)$/i.exec(s))) { const k = /^(?:the )?(?:key of |key )?([A-G][#b]?m?)$/.exec(m[2].trim()); return /in/i.test(m[1]) && k ? { do: 'find', key: k[1] } : { do: 'find', about: H.plain(m[2]).replace(/^the theme (?:of )?/i, '') }; }
      if ((m = /^(?:find|search(?: for)?|look (?:up|for))\s+(?:me )?(.+)$/i.exec(s))) { const x = one(m[1]); return x && (x.name || x.ref) ? { do: 'find', item: x } : null; }

      // the service
      if (rx('^(?:clear|empty|wipe|reset)\\s+(?:out )?(?:everything (?:in|from) )?(?:all (?:of )?)?~S$').test(s) || rx('^(?:remove|delete|take|clear)\\s+(?:everything|all(?: (?:the|of the))? (?:songs|items)|all of it|all)(?: (?:out|off))?(?: (?:from|of|in|out of|off) ~S)?$').test(s)) return { do: 'clear' };
      if (/^(?:delete|remove|erase)\s+.+\s+(?:from|in)\s+(?:the |my |our )?(?:library|songs|song list|lamp|computer)$/i.test(s)) return { do: 'refuse', why: 'delete' };
      if ((m = /^(?:swap|switch|exchange)\s+(?:around |round )?(.+?)(?: around| round| over)?$/i.exec(s.replace(INTO, '')))) { const g = group(m[1]); if (g && g.length === 2) return { do: 'swap', a: g[0], b: g[1] }; if (g && g[0].it) return { do: 'swap', a: g[0] }; }
      if ((m = /^(?:swap|switch|replace|change)\s+(?:out )?(.+?)(?: out)?(?: (?:with|for) (?:something|another|a different|some other)(?: (?:else|song|one))*)?$/i.exec(s.replace(INTO, '')))) { const a = one(m[1]); if (a && !a.key && (a.nth || !/^change/i.test(s) && (a.it || a.ref && inSvc(a.ref) || a.name && !/\s(?:and|with|for|to|by)\s/i.test(a.name) && inSvc(a.name)))) return { do: 'replace', a, items: [] }; }
      if ((m = /^swap\s+(.+?)\s+(?:and|with|for)\s+(.+)$/i.exec(s.replace(INTO, '')))) { const a = one(m[1]), b = one(m[2]); if (!a || !b) return null; const y = theme(m[2]) || about(m[2]); return b.nth || b.it || b.name && inSvc(b.name) || b.ref && inSvc(b.ref) ? { do: 'swap', a, b, ...(other && b.name ? { either: true } : {}) } : { do: 'replace', a, items: [y ? { about: y.about, n: 1 } : b] }; }
      if ((m = /^(?:replace|substitute|change)\s+(.+?)\s+(?:with|for|to)\s+(.+)$/i.exec(s.replace(INTO, '')))) { const a = one(m[1]), y = theme(m[2]) || about(m[2]), items = y ? [{ about: y.about, n: y.n }] : many(m[2], whole); if (a && items.length && (/^replace|^subs/i.test(s) || a.nth || a.ref || a.name && inSvc(a.name))) return { do: 'replace', a, items }; }
      if ((m = /^(?:remove|delete|drop|scrap|cut|skip|get rid of|lose|take (?:out|off|away)|take|pull)\s+(.+)$/i.exec(s))) {
        const x = m[1].replace(/\s+(?:out|off|away)$/i, '').replace(INTO, '').replace(/\s+(?:out|off|away)$/i, ''); if (/^take\s/i.test(s) && x === m[1] && !/^take (?:out|off|away)/i.test(s)) return null;
        const items = many(x, (lib.svc || []).filter(y => / and | & |,/i.test(y.title || ''))); return items.length ? { do: 'remove', items } : null;
      }
      if ((m = /^(?:move|shift|bring|put|slide|drag)\s+(.+)$/i.exec(s))) {
        const x = m[1].replace(INTO, ''), ud = rx('^(.+?)\\s+(up|down)(?:\\s+(?:by )?~N(?: (?:places?|spots?|positions?))?| (?:one|a) (?:place|spot|position))?$').exec(x); if (ud && !/^put|^bring/i.test(s)) { const a = one(ud[1]); return a && { do: 'move', a, by: (/up/i.test(ud[2]) ? -1 : 1) * (num(ud[3]) || 1) }; }
        for (const y of [...x.matchAll(/\s+and\s+/gi)]) { const pair = [x.slice(0, y.index), x.slice(y.index + y[0].length)].map(z => { const q = place(z), b = q && one(q.rest); return b && (b.it || b.nth || b.ref || b.name && inSvc(b.name)) ? { do: 'move', a: b, at: q.at, before: q.before, after: q.after } : null; }); if (pair[0] && pair[1]) return { do: 'several', list: pair }; }
        const p = place(x), l = p ? many(p.rest, (lib.svc || []).filter(y => / and | & |,/i.test(y.title || ''))) : []; if (p && (l.length > 1 || l[0] && l[0].all) && (l.every(y => y.it || y.nth || y.all || inSvc(y.ref || y.name)))) return { do: 'move', items: l, at: p.at, before: p.before, after: p.after };
        const a = p && one(p.rest); if (a && !/^put/i.test(s) || a && (a.it || a.nth || a.name && inSvc(a.name) || a.ref && inSvc(a.ref))) return { do: 'move', a, at: p.at, before: p.before, after: p.after, ...(other && /^put/i.test(s) && a.name ? { orAdd: true } : {}) };
        if (!/^put/i.test(s)) return null;
      }
      if ((m = rx('^(?:make|have|set|keep|want)\\s+(.+?)\\s+(?:to be |as )?(?:the )?(?:(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|opening|opener|closing|closer|\\d+(?:st|nd|rd|th))(?: (?:song|one|item))?|number ~N)$').exec(s))) { const a = one(m[1]), w = (m[2] || '').toLowerCase(); if (a && (a.it || a.nth || a.ref || a.name && (match(a.name, known).n || 0) >= 80)) return a.it || a.nth || inSvc(a.ref || a.name) ? { do: 'move', a, at: /^(?:first|open)/.test(w) ? 'start' : /^(?:last|final|clos)/.test(w) ? 'end' : num(w || m[3]) } : { do: 'add', items: [a], at: /^(?:first|open)/.test(w) ? 'start' : /^(?:last|final|clos)/.test(w) ? 'end' : num(w || m[3]) }; }
      if ((m = /^(end|finish|close|open|begin)(?: up)? with\s+(.+)$/i.exec(s))) { const at = /^(?:open|begin)/i.test(m[1]) ? 'start' : 'end', y = theme(m[2]) || about(m[2]), l = many(m[2], whole); if (y) return { ...y, at }; if (l.length && l.every(y => y.it || y.nth || y.ref || (match(y.name, known).n || 0) >= 80)) return l.length === 1 && (l[0].it || l[0].nth || inSvc(l[0].ref || l[0].name)) ? { do: 'move', a: l[0], at } : { do: 'add', items: l, at }; }
      if ((m = /^(?:repeat|(?:sing|do|play|add|have|put)(?=.* again\b))\s+(.+)$/i.exec(s.replace(INTO, '')))) { const p = place(m[1].replace(/\s+(?:once )?again\b/i, '')), a = p && one(p.rest); if (a && (a.it || a.nth || a.ref || a.name && (match(a.name, known).n || 0) >= 80)) return { do: 'add', items: [a.nth ? { ...a, here: true } : a], at: p.at, before: p.before, after: p.after }; }
      if ((m = /^(?:put|get|bring|throw|have|send)\s+(.+?)\s+(?:up )?(?:(?:on|onto|to|up on)\s+(?:the |our )?(?:main )?(?:screens?|projector|tv|display|wall)|live)$/i.exec(s)) || (m = /^(?:go live with|make)\s+(.+?)(?:\s+live)?$/i.exec(s)) && /live/i.test(s)) { const x = one(m[1]); return x && { do: 'live', item: x }; }
      if ((m = rx('^(?:make|build|create|plan|put together|prepare|start)\\s+(?:me |us )?(?:a |an |the |this |next )?(?:new )?~S\\s+(?:with|of|about|on|around|for)\\s+(.+)$').exec(s))) { const x = /^(?:about |on |around )?(.+)$/i.exec(m[1])[1], y = theme(x); return y || (/\bwith\b/i.test(s) ? null : { do: 'addTheme', n: 4, about: H.plain(x) }); }
      if (/^(?:add|create|make|write|put)\b.*\bwelcome (?:slides?|slide ?show|presentation)\b/i.test(s)) return { do: 'welcome', add: INTO.test(s) || /^(?:add|put)/i.test(s) };
      if ((m = /^(?:add|put|insert|include|use|have|pop|place|stick|slot|queue|schedule|throw|line up)\s+(?:in |on |up |me )?(.+)$/i.exec(s))) {
        let x = m[1]; const lib2 = /\s+(?:to|in|into)\s+(?:the |my |our )?(?:song )?(?:library|songs|song list|list of songs|lamp)$/i, song = lib2.test(x); x = x.replace(lib2, ''); if (/https?:\/\/|\n/.test(x)) return null;
        const had = INTO.test(x); x = x.replace(INTO, ''); let p = place(x); if (p) x = p.rest.replace(INTO, ''); if (/^(?:use|have)\b/i.test(s) && !had && !p) return null;
        const h = /^(?:a |an |the )?(?:heading|title|section|divider)\s*(?:called|named|for|saying|titled|:)?\s+(.+)$/i.exec(x); if (h) return { do: 'add', items: [{ head: H.plain(h[1]) }], ...p };
        const y = !song && (theme(x) || about(x)); if (y) return { ...y, ...(p ? { at: p.at, before: p.before, after: p.after } : {}) };
        x = x.replace(/,?\s+but not\s+.+$/i, ''); const items = many(x, whole); for (const i of items) { const e = /^(.+?)\s+(?:to|in|into|on) (?:it|that|there)$/i.exec(i.name || ''); if (e && (match(i.name, known).n || 0) < 80) { i.name = e[1]; const f = refs(e[1]); if (f.length) { delete i.name; i.ref = f[0]; } } }
        if (!items.length || items.some(i => /^(?:a |some )?(?:songs?|something|things?)$/i.test(i.name || ''))) return null; if (song) return items[0].name ? { do: 'web', item: items[0] } : null;
        if (/^(?:a|an|some)\s+(?!.*\b(?:song|hymn)\b)/i.test(x) && !items.some(i => i.ref || i.sure || i.name && match(i.name, known).n >= 80)) return null;   // "add a nice slide about giving": not a name
        if (!p) for (const i of items) {   // "holy light before the sermon", when there is no sermon in the service: still the song, and assistant-do.js says where it went
          const e = i.name && !i.sure && (match(i.name, known).n || 0) < 80 && /^(.+?)\s+(before|after|during)\s+(.+)$/i.exec(i.name); if (e && match(e[1], known).n >= 80) { i.name = e[1]; p = { [/after/i.test(e[2]) ? 'after' : 'before']: { name: e[3] } }; }
        }
        return { do: 'add', items, ...(p ? { at: p.at, before: p.before, after: p.after } : {}) };
      }
      if (GO.test(s)) { const x = one(s.replace(GO, '')); if (x && !/^(?:do|send|repeat)\b/i.test(s) || x && x.name && match(x.name, known).n >= 80) return x.name && !x.sure && !(match(x.name, known).hit || match(x.name, known).some.length) && !/^(?:sing|project|go live)/i.test(s) ? null : { do: 'live', item: x }; }
      const tr = trouble(s); if (tr) return tr;
      if (/^\S/.test(low) && TOK.test(s) && s.replace(ALL, '').trim() === '') { const x = one(s); return { do: 'find', item: x }; }
      return null;
    }
    const about = x => { const m = /^(?:something|anything|one|another one|a different one)\s+(?:about|on|for|with the theme(?: of)?)\s+(.+)$/i.exec(x); return m ? { do: 'addTheme', n: 1, about: H.plain(m[1]) } : null; };
    // "three songs about grace", "a communion song"
    function theme(x) {
      let m = rx('^(?:(~N|a|an|some|a few|a couple(?: of)?|several)\\s+)?(?:more |other )?(?:songs?|hymns?)\\s+(?:about|on|for|around|with the theme(?: of)?)\\s+(.+)$'.replace('(~N', '(?:' + N).replace('several)', 'several)')).exec(x);
      const n = s => num(s) || { a: 1, an: 1, 'a couple': 2, 'a couple of': 2 }[String(s || '').toLowerCase()] || 3, w = /^(\S+(?: \S+)?)\s/.exec(x);
      if (m) { const c = /^(a couple(?: of)?|a few|several|some|an?|\S+?(?:[ -]\S+?)?)\s+(?:more |other )?(?:songs?|hymns?)\b/i.exec(x); return { do: 'addTheme', n: c ? n(c[1]) : 3, about: H.plain(m[m.length - 1]) }; }
      m = rx('^(a couple(?: of)?|a few|some|an?|' + N.slice(1, -1) + ')\\s+(?:more |other )?([a-z][a-z\' -]{2,24}?)\\s+(?:songs?|hymns?)$').exec(x); return m && w ? { do: 'addTheme', n: n(m[1]), about: m[2] } : null;
    }

    // ---- which service: "to a new service on 4 January", "to Sunday's service", "make a youth service for Friday with ...", "for Sunday, add ..."
    // A service is a list for any occasion: a camp, a wedding, "something on 4 January"
    const OCCASION = 'camp|retreat|wedding|funeral|memorial|conference|rehearsal|practice|concert|party|celebration|event|night|session|fellowship|outreach|assembly|chapel|vigil|baptism|dedication|class|something';
    const now = lib.now || new Date(), iso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'), NAMED = '(?: (?:called|named|titled) (.+?))?', JOIN = '(?:,? (?:which is|that is|that\'s|which will be|happening|taking place|held|dated|scheduled|planned|coming up|on|for|at|of))*';
    const PLACE = new RegExp(`(?:^|\\s)(?:(to|in|into|on|onto|for|from|out of|of) )?(?:(a|an|the|my|our|that|this) )?(?:(brand new|new|fresh|separate|different|another|empty|blank) )?(?:(${WHEN})(?:'s)? )?((?:(?!(?:a|an|the|to|in|into|on|for|from|of|with|and|new|my|our|this|that|it|make|create|build|plan|prepare|start|set|begin|schedule|open|go|switch|load|edit|use|show|get|add|put|insert|include|remove|delete|erase|bin|scrap|cancel|move|clear|empty|is|are|have|has|having|got|i|we|there|songs?|minutes?)\\b)[a-z][a-z'-]* ){0,3}?)(service|gathering|meeting|set ?list|(?:${OCCASION})(?! (?:service|gathering|meeting|set ?list|${OCCASION})\\b))\\b${NAMED}(?:${JOIN} (${WHEN}))?(?: (?:called|named|titled) (.+))?(?=$|[\\s,.:!?])`, 'i');
    const VERB = /^(?:make|create|build|plan|prepare|start|set up|begin|schedule|open|go to|switch to|load|edit|use|show(?: me)?|new|get|(?:i|we)(?: have|'ve got| have got|'re having|'m having| are having| am having)|there'?s|there is|there will be)\b/i, HAVE = /^(?:(?:i|we)(?: have|'ve got| have got|'re having|'m having| are having| am having)|there'?s|there is|there will be)\b/i, MAKES = /^(?:make|create|build|plan|prepare|start|set up|begin|schedule|new)\b/i, PUTS = /^(?:add|put|insert|include|pop|place|stick|slot|queue|line up|schedule|throw|have|we|i)\b/i;
    function which(raw) {   // -> { c: the service command, rest: what is left of the sentence }
      const lead = (POLITE.exec(raw) || [''])[0], s = raw.slice(lead.length).trim().replace(/[\s,;.!?]+$/, ''); let m;
      if (/^(?:tell|message|text|send|let|notify|ask|remind|warn|tag|label|find|search)\b/i.test(s) || !lead && ASKS.test(s) && !/^(?:what'?s|what is|what songs are) (?:in|on)\b/i.test(s)) return null;
      if ((m = PLACE.exec(s)) && (m[3] || m[4] || (m[5] || '').trim() || m[7] || m[8] || m[9] || new RegExp(`^(?:${OCCASION})$`, 'i').test(m[6]))) {
        const [all, , , fresh, w1, adj, noun, called1, w2, called2] = m, called = called1 || called2, other = new RegExp(`^(?:${OCCASION})$`, 'i').test(noun), a = (adj || '').trim(), kind = a.replace(/^(?:order of|whole|current|next|same|main|entire|a|the|new|and|to)$/i, ''), when = w1 || w2 || '', d = when && day(when, now);
        if (kind && /\b(?:to|in|into|from|with|and|for|add|put|the|a|of|on|songs?|minute)\b/i.test(kind) || /\b(?:last|previous|week'?s?)\b/i.test(kind) || TOK.test(kind)) return null; if (!fresh && !d && !kind && !called && !other) return null; if (other && !d && !fresh && !(lib.services || []).some(x => score((kind + ' ' + noun).trim(), x.name) >= 80) && !(m[1] && many(s.slice(0, m.index).replace(PUTS, ''), known).some(x => x.ref || x.sure || match(x.name, known).hit))) return null;
        if (kind && !other && !fresh && !d && !(lib.services || []).some(x => score(kind + ' service', x.name) >= 80 || score(kind, x.name) >= 80) && !MAKES.test(s) && !/^(?:youth|morning|evening|night|prayer|kids|children'?s|christmas|easter|wedding|funeral|carol|communion|baptism|midweek)$/i.test(kind)) return null;
        let rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + all.length)).trim().replace(/\s+/g, ' ');
        const name = called ? H.plain(called) : other ? /^(?:something|event)$/i.test(noun) && !kind ? '' : (kind + ' ' + noun).trim().replace(/^./, x => x.toUpperCase()) : kind ? (kind + ' service').replace(/^./, x => x.toUpperCase()) : '', c = { do: 'service', ...(fresh || MAKES.test(s) && !/^(?:the|my|our|that)$/i.test(m[2] || '') ? { fresh: true } : {}), ...(d ? { day: d } : {}), ...(name ? { name } : {}), ...(/^(?:today|tonight)/i.test(when) ? { soft: true } : {}) };
        if (/^(?:delete|remove|erase|bin|scrap|cancel)$/i.test(rest)) return { c: { do: 'refuse', why: 'service' }, rest: '' };
        if (VERB.test(rest)) { const r = rest.replace(VERB, '').replace(/^\s*(?:me|us)\b/i, '').trim(); rest = !r ? '' : /^(?:with|using|containing|and add|and put|:|,)/i.test(r) ? 'add ' + r.replace(/^(?:with|using|containing|and add|and put|:|,)\s*/i, '') : /^(?:about|on|around)\b/i.test(r) ? 'add 4 songs ' + r.replace(/^(?:on|around)\b/i, 'about') : rest; }
        rest = rest.replace(/^[\s,:]+|[\s,:]+$/g, '').replace(/^and\s+/i, ''); if (PUTS.test(rest) || MAKES.test(s) || HAVE.test(s)) c.make = true; if (/^(?:what'?s|what is|what songs are)(?: in| on)?$/i.test(rest)) rest = 'what is in the service'; else if (/^(?:what|show|list)/i.test(rest) && !/\S\s+\S/.test(rest)) rest = '';
        return { c, rest };
      }
      if ((m = new RegExp(`^(?:for|on) (${WHEN})[\\s,:]+(.+)$`, 'i').exec(s)) || (m = new RegExp(`^(${WHEN})\\s*:\\s*(.+)$`, 'i').exec(s))) { const d = day(m[1], now); return d ? { c: { do: 'service', day: d, make: true }, rest: PUTS.test(m[2]) || VERB.test(m[2]) || /^[a-z]+ing\b/i.test(m[2]) ? m[2] : 'add ' + m[2] } : null; }
      if ((PUTS.test(s) || MAKES.test(s)) && !/\b(?:countdown|timer)\b/i.test(s) && (m = new RegExp(`^(.+?),? (?:for|on|to|onto|into|in) (?:the |my |our )?(${WHEN})$`, 'i').exec(s))) { const d = day(m[2], now); return d ? { c: { do: 'service', day: d, make: true, ...(/^(?:today|tonight)/i.test(m[2]) ? { soft: true } : {}) }, rest: m[1] } : null; }
      return null;
    }

    // ---- the second reading, for loose wording: "we won't be doing Holy Light", "maybe start with Way Maker", "the drummer thinks 68 is better".
    // It starts from the songs of the library that are in the sentence, so it never makes a name up. A change to the service is done (Undo takes it back);
    // whatever people would see or hear at once, and whatever is less certain, becomes { do: 'maybe', options }: buttons to press
    const SMALL = /^(?:the|a|an|of|to|in|on|and|or|is|it|we|i|you|my|our|your|be|for|with|do|have|this|that|not|so|at|as|by|me|us|he|his|now|all|up|will|can|before|after|maybe|sing|song|week|then)$/;
    function mentions(s) {
      const out = [], text = s.replace(ALL, (m, i) => { const k = H.kept[i]; if (k.ref) out.push({ ref: k.ref, at: s.indexOf(m) }); else out.push({ name: k.q || k.title, at: s.indexOf(m), sure: !!k.title }); return ' | '; }), w = [...text.matchAll(/[\p{L}\p{N}'’]+|\|/gu)].map(m => ({ w: norm(m[0]), at: m.index }));
      for (let n = 6; n > 1; n--) for (let i = 0; i + n <= w.length; i++) {
        const l = w.slice(i, i + n); if (l.some(x => !x.w || x.used) || !l.some(x => x.w.length > 3 && !SMALL.test(x.w))) continue; const q = l.map(x => x.w).join(' '), r = match(q, known); if (!r.hit || r.n < (SMALL.test(l[0].w) || SMALL.test(l[n - 1].w) ? 88 : 81)) continue;
        out.push({ name: r.hit.title || r.hit.name, at: l[0].at }); l.forEach(x => { x.used = true; });
      }
      return out.sort((a, b) => a.at - b.at).map(({ at, ...x }) => x);
    }
    const there = x => !!inSvc(x.ref || x.name);
    function loose(raw, ask) {
      const lead = (POLITE.exec(raw) || [''])[0], s = raw.slice(lead.length).trim().replace(/[\s,;.!?]+$/, ''), t = H.plain(s).toLowerCase(); let m; if (!t || ask && !/^(?:how|what) about\b|^(?:should|shall|are) we\b/i.test(t)) return [];
      if ((m = /^(.+?),?\s+\bbut\b\s+(.+)$/i.exec(s))) { const a = loose(m[1]), b = loose(m[2]).map(x => x.do === 'maybe' ? x.options[0] : x); if (a.length && b.length) return [...a, ...b]; }
      { const l = s.split(/\s*,\s*(?:and )?|\s+and\s+/i); if (l.length > 1 && l.every(x => /\b(?:instead of|in place of)\b/i.test(x))) { const r = l.map(x => loose(x)); if (r.every(x => x.length === 1 && x[0].do === 'replace')) return r.flat(); } }
      const maybe = (...options) => [{ do: 'maybe', options }], l = mentions(s), past = /\b(?:did|sang|sung|played|was|were|last (?:week|sunday|time|month)|yesterday)\b/.test(t), no = /\b(?:won'?t|will not|not|aren'?t|don'?t|no longer|skip(?:ping)?|leav(?:e|ing) out|without|drop(?:ping)?|scrap|cancel|cut|take out|too (?:long|many|high|low|hard))\b/.test(t);
      if ((m = /^(.*?)\b(?:instead of|rather than|in place of)\b(.+)$/i.exec(s))) { const b = mentions(m[1]), a = mentions(m[2]).filter(there); if (a.length && b.length) return [{ do: 'replace', a: a[0], items: b }]; if (b.length) return [{ do: 'add', items: b }]; }
      const d = +(/\b(\d{2,3})\b/.exec(digits(t)) || [])[1];
      if (!no && !past && (m = /^(?:we|i)(?:'re| are|'ll| will|'m| am)?\s+(?:(?:going to|gonna|also) )*(?:sing(?:ing)?|do(?:ing)?|hav(?:e|ing)|us(?:e|ing)|play(?:ing)?|(start|open)(?:ing)? with|(?:end|clos|finish)(?:e|ing)? with)\s+(.+)$/i.exec(s))) {   // also songs that are not in the library yet, when they are written as names
        const items = many(m[2], whole); if (items.length && items.every(x => x.ref || x.sure || /^[A-Z]/.test(x.name || '') || match(x.name, known).hit)) return [{ do: 'add', items, ...(m[1] ? { at: 'start' } : {}) }]; }
      if (!l.length) {
        if (d >= 30 && d <= 240 && /\b(?:drummer|drums?|bpm|tempo|metronome|click|beat|pace|faster|slower)\b/.test(t) && !/\bmin/.test(t)) return maybe({ do: 'metro', bpm: d });
        if (d && /\bmin/.test(t) && /\b(?:speaker|preacher|pastor|sermon|message|talk|speech)\b/.test(t)) return maybe({ do: 'talk', mins: d, on: true });
        if (/\b(?:too|bit|little|much|way) (?:fast|slow)\b/.test(t)) return maybe({ do: 'metro', by: /slow/.test(t) ? 4 : -4 });
        if ((m = /\b(?:songs?|something|anything|hymns?|one|music)\b.*?\b(?:about|for|on|with|to do with)\s+(?:the |a )?([a-z' ]{3,30})$/.exec(t)) || (m = /\b(?:some|few|couple of|an?) ([a-z]{4,14}(?: [a-z]{3,10})?) (?:songs?|hymns?|music)\b/.exec(t))) return maybe({ do: 'addTheme', n: 3, about: m[1].trim() }, { do: 'find', about: m[1].trim() });
        return [];
      }
      if (/\b(?:right now|now|immediately|people|congregation|see|display|screen|projector|show)\b/.test(t) && !no) return maybe({ do: 'live', item: l[0] }, ...(there(l[0]) ? [] : [{ do: 'add', items: [l[0]] }]));
      if (no && !past) return l.some(there) ? [{ do: 'remove', items: l.filter(there) }] : maybe({ do: 'remove', items: l });
      const first = /\b(?:start|starting|open|opening|begin|beginning|kick off|first)\b/.test(t), last = /\b(?:end|ending|finish|finishing|close|closing|last)\b/.test(t) && !past, want = /\b(?:sing|singing|do|doing|have|having|use|using|play|playing|want|need|like|love|include|add|put|with|maybe|perhaps|about|for|let'?s|also|should|then|finally|pick|choose|chose|chosen)\b/.test(t) || first || last;
      const fresh = l.filter(x => !there(x)), by = /\b(before|after)\s+([a-z0-9' ]{3,40})$/.exec(t), at = first ? { at: 'start' } : last ? { at: 'end' } : by ? { [by[1]]: { name: by[2] } } : {};
      if (want && !past && !ask) return fresh.length ? [{ do: 'add', items: fresh, ...at }] : at.at ? [{ do: 'move', a: l[0], ...at }] : maybe({ do: 'live', item: l[0] }, { do: 'remove', items: [l[0]] });
      return maybe(...(fresh.length ? [{ do: 'add', items: fresh, ...at }] : []), { do: 'live', item: l[0] }, ...(there(l[0]) ? [{ do: 'remove', items: [l[0]] }] : []));
    }

    // "set the metronome to 72 and start it": it is the metronome, not a song
    const again = (last, s) => { const t = H.plain(s).toLowerCase().replace(/[\s,;.!?]+$/, '').replace(POLITE, ''), m = last && last.r && last.r.do === 'metro' && /^(?:(start|play|turn on|switch on)|(stop|turn off|switch off|pause)) (?:it|that)$|^(?:turn|switch) (?:it|that) (?:(on)|(off))$/.exec(t); if (m) return { do: 'metro', on: !!(m[1] || m[3]) };
      if (last && last.r && last.r.do === 'remove' && last.r.items.length === 1 && !last.r.items[0].all) { const w = /^(?:add|put|use|have|do|sing)\s+(?:in\s+)?(.+?)\s+(?:(?:in|to take) (?:its|that|his|her|their) (?:place|spot|slot)|there|instead)(?: instead)?$/i.exec(s.trim().replace(/[\s,;.!?]+$/, '').replace(POLITE, '')), y = w && !place(w[1]) && !group(w[1]) && one(w[1]); if (y && y.name) { last.t += ' and ' + s; last.r = { do: 'replace', a: last.r.items[0], items: [y] }; return { do: 'nothing' }; } }
      const d = last && last.r && ['rename', 'service'].includes(last.r.do) && new RegExp(`^(?:move|change|set|put) (?:it|its date|the date) (?:to|for|on) (${DATE}|(?:this |next )?${WD})$`).exec(t), on = d && day(d[1], now); return on ? { do: 'redate', day: on } : null; };
    for (const sentence of H.s.split(/(?<=[.!?;])\s+|\n+/).filter(x => x.trim())) {
      const first = sentence.split(CUT)[0], asks = ASKS.test(sentence.trim()) && !POLITE.test(sentence.trim()), sv = asks && services(first);
      if (asks && sv && sentence === first) { out.push(...sv.map(x => ({ ...x, said: H.back(sentence).trim() }))); if (sv[0].do === 'service') other = true; continue; }
      if (asks && !sv) {
        const v = which(sentence), said = H.back(sentence).trim(); if (v) { out.push({ ...v.c, said }, { ...clause(v.rest), said }); continue; }
        const r = clause(sentence), l = r ? [r] : loose(sentence, true); out.push(...(l.length ? l : [{ do: '' }]).map(x => ({ ...x, said, ask: true }))); continue;
      }
      const p = sentence.split(CUT), got = [];
      for (let i = 0; i < p.length; i += 2) {
        const all = services(p[i]); if (all) { all.forEach(r => got.push({ t: p[i], r, done: true })); if (all[0].do === 'service') other = true; continue; }
        const v = which(p[i]); if (v) { got.push({ t: p[i], r: v.c }); if (v.c.do === 'service') other = true; if (!v.rest) continue; p[i] = v.rest; }
        const sep = i && !v ? p[i - 1] : '', last = v ? null : got[got.length - 1], r = again(last, p[i]) || clause(p[i]), glue = last && !last.done && last.r && (['message', 'note'].includes(last.r.do) && !(r && ['countdown', 'metro', 'talk', 'listen'].includes(r.do)) && !/^(?:(?:please|then|also|can you|could you)\s+)*(?:add|remove|delete|set|send|tell|clear|black|change|open|turn|find|swap|move|replace|rename)\b/i.test(p[i]) || !r);
        const both = glue && clause(last.t + sep + p[i]); if (both) { last.t += sep + p[i]; last.r = both; } else got.push({ t: p[i], r });
      }
      for (const { t, r } of got) { const l = r ? r.do === 'several' ? r.list : [r] : loose(t); for (const x of l.length ? l : [{ do: '' }]) out.push({ ...x, said: H.back(t).trim() }); }
    }
    const some = out.filter(x => x.do !== 'nothing'); return some.length ? some : out.slice(0, 1);
  }

  const api = { parse, match, score, refs, both, written, digits, norm, day };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Commands = api;
})(typeof window === 'undefined' ? globalThis : window);
