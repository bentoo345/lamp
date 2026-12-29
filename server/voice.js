// The music director's voice: hold the button (or tap it once), say a few words, let go. LAMP listens through this computer's microphone, or the one of the MD's own phone or tablet (public/ear.js), and only while the button is down (listener/listen.swift, "hold").
// understand() turns the words into one of the things the MD could also press. It knows a small, fixed list, and does nothing when it is not sure.
const { spawn } = require('child_process'), { C } = require('../pdf'), ears = require('../listen');
const NUM = { one: 1, won: 1, two: 2, too: 2, three: 3, four: 4, five: 5, six: 6, sick: 6, seven: 7, for: 4, free: 3, first: 1, second: 2, third: 3, fourth: 4, last: 0 };
const KIND = { verse: /^V\d*$/, 'pre-chorus': /^Pre-C\d*$/, chorus: /^C\d*$/, bridge: /^B\d*$/, tag: /^Tag\d*$/i, intro: /^Intro\d*$/i, outro: /^(Outro|End)\d*$/i, interlude: /^(Int|Inst|Turn)\d*$/, turnaround: /^Turn\d*$/, refrain: /^Ref\d*$/ };
const FILL = /\b(okay|ok|so|lets|let us|please|everybody|everyone|band|guys|were|we are|we|will|going|gonna|go|take it|take|sing|play|do|hit|the|to|into|in|it|us|just|and|then|after this|after that|after|now|straight away|right away)\b/g;
const SAY = [[/^(lower|soft|softer|quiet|quieter|smaller|bring down|come down|drop|drop down|pull back|down)$/, 'Lower'], [/^(higher|loud|louder|bigger|lift|bring up|build|build up|up)$/, 'Higher'], [/^(speed up|fast|faster|quicker|pick up)$/, 'Speed up'], [/^(slow down|slower|slow)$/, 'Slow down'], [/^(last time|one last time|last one)$/, 'Last time'], [/^(wrap up|wrap|finish|end|end here|end song)$/, 'Wrap up']];

// text -> { do, ... } or null. at: { parts, now (the section that is live), key, songs: [{ k, title }], later }
function understand(text, at) {
  let s = ' ' + String(text || '').toLowerCase().replace(/['’]/g, '').replace(/♯/g, ' sharp').replace(/♭/g, ' flat').replace(/\b([a-g])#/g, '$1 sharp').replace(/[^a-z0-9/]+/g, ' ').trim() + ' ';
  for (const [a, b] of [[/\b(pre|free|3) ?(chorus|course|corus)\b/g, 'pre-chorus'], [/\b(score us|core us|course|corus|chorous|cores|choruses)\b/g, 'chorus'], [/\b(versus|vs|verses|worse)\b/g, 'verse'], [/\b(bridges|british)\b/g, 'bridge'], [/\b(target|tar it|t it|tagged)\b/g, 'tag'], [/\b(minor|miner|mynah|mina)\b/g, 'minor'], [/\b(minima|minimum|miners)\b/g, 'minor'], [/\bturn(ed)? around\b/g, 'turnaround'], [/^ pre $/, 'pre-chorus'], [/^ (oh true|all true|out row|outer|outre) $/, 'outro'], [/^ (under|and do|un do) $/, 'undo'], [/^ (rap|red|wake|rip) up $/, 'wrap up']]) s = s.replace(a, b);
  s = s.trim(); if (!s) return null;
  if (/^(undo|undo that|cancel|cancel that|never mind|scratch that)$/.test(s)) return { do: 'undo' };
  if (/^(go|yes|go ahead|do it|confirm)$/.test(s)) return { do: 'yes' };
  if (/^((back to )?(the )?(original|normal) chords?|(back )?to (the )?chart|(the )?chart)$/.test(s)) return { do: 'chart' };
  { const m = /^(?:turn )?(start|stop|on|off)?(?: the)? ?(?:metronome|click|click track)(?: (start|stop|on|off))?$/.exec(s), w = m && (m[1] || m[2]); if (w) return { do: 'metro', on: w === 'start' || w === 'on' }; }
  const digits = x => x.replace(/\b[a-z]+\b/g, w => w in NUM && NUM[w] ? String(NUM[w]) : w), pad = {}; for (const c of C.diatonic(at.key || 'C')) pad[parseInt(C.nash(c, at.key || 'C'))] = c;
  // one chord: a number in the key, or a letter -> [the chord, how many words it took]
  const chord = w => {
    let i = 1, root = '', q; if (/^[1-7]$/.test(w[0] || '')) { const c = pad[w[0]], m = /^([A-G][#b]?)(m|dim)?/.exec(c); root = m[1]; q = m[2] || ''; }
    else if (/^[a-g]$/.test(w[0] || '')) { root = w[0].toUpperCase(); if (w[i] === 'sharp' || w[i] === 'flat') root += w[i++] === 'sharp' ? '#' : 'b'; q = ''; } else return null;
    let said = false; if (w[i] === 'minor' || w[i] === 'major') { q = w[i++] === 'minor' ? 'm' : ''; said = true; }
    let x = ''; if (w[i] === 'seventh' || (said && w[i] === '7')) { x = '7'; i++; } else if (w[i] === 'sus' || w[i] === 'suspended') { i++; x = 'sus4'; q = ''; if (w[i] === '4') i++; else if (w[i] === '2') { x = 'sus2'; i++; } }
    let b = ''; if (w[i] === 'over' || w[i] === 'slash') { const y = chord([w[i + 1], ...(['sharp', 'flat'].includes(w[i + 2]) ? [w[i + 2]] : [])]); if (y) { b = /^[A-G][#b]?/.exec(y[0])[0]; i += 1 + y[1]; } }
    return [root + q + x + (b && b !== root ? '/' + b : ''), i];
  };
  { const m = /^(?:change|swap|make|replace|turn|play)(?: the)? (.+?) (?:to|two|2|for|into|with|as) (.+)$/.exec(s) || /^(?:the )?(.+?) (?:to|into|becomes) (?:the )?(.+)$/.exec(s); if (m) { const w = digits(m[1]).split(' '), v = digits(m[2]).split(' '), a = chord(w), b = chord(v); if (a && b && a[1] === w.length && b[1] === v.length) return { do: 'swap', from: a[0], to: b[0] }; } }
  const now = /\b(now|straight away|right away)\b/.test(s), later = /\b(after this|after that|then|after)\b/.test(s), when = now ? true : later ? false : !at.later;
  const r = s.replace(FILL, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, t] of SAY) if (re.test(r)) return { do: 'say', t };
  if (/^(next|next slide|next one|forward|forwards)$/.test(r)) return { do: 'step', d: 1 }; if (!/\bto\b/.test(s) && /^(back|previous|previous slide|go back|back one|one back|last slide)$/.test(r)) return { do: 'step', d: -1 };
  if (/^(again|repeat|repeat that|repeat this|one more|one more time|once more|same|same again|(repeat )?(this |that )?(section|part)( again)?)$/.test(r)) { const p = at.parts.find(p => p.name === at.now); return p ? { do: 'cue', tok: p.tok, name: p.name, now: when } : null; }
  if (/^(from )?top$/.test(r) && at.parts[0]) return { do: 'cue', tok: at.parts[0].tok, name: at.parts[0].name, now: when };
  { const m = /^(?:(?:repeat|next|last|another|final|back|on|one more) )*(first|second|third|fourth)? ?(verse|pre-chorus|chorus|bridge|tag|intro|outro|ending|interlude|instrumental|instruments|solo|turnaround|refrain)(?: (?:number )?(\w+))??(?: (?:again|one more time|once more|repeat|next))*$/.exec(r);
    if (m && (!m[3] || /^\d$/.test(digits(m[3].replace(/^to$/, 'two').replace(/^for$/, 'four'))))) {
      const n = m[1] ? NUM[m[1]] : m[3] ? +digits(m[3]) : 0, kind = { ending: 'outro', instrumental: 'interlude', instruments: 'interlude', solo: 'interlude' }[m[2]] || m[2], p = pick(kind, n, at) || (/\b(verse|chorus|bridge) (to|for)\b/.test(s) && 0); return p ? { do: 'cue', tok: p.tok, name: p.name, now: when } : null; } }
  { const w = digits(r.replace(/\bchords?\b/g, ' ').trim()).split(/\s+/), l = []; let i = 0; while (i < w.length) { const c = chord(w.slice(i)); if (!c) break; l.push(c[0]); i += c[1]; } if (i === w.length && l.length && l.length < 9 && !(l.length === 1 && w[0] === 'a' && w.length === 1)) return { do: 'chords', list: l, row: l.length > 1 }; }
  // a song of the service, by enough of its title. It only goes live after "go" or a tap
  { const q = s.replace(/^(okay |ok |so )?(lets |let us )?(go to |go into |go |move to |move on to |do |play |sing |next song |the song |song )+/, ''), words = x => [...new Set(x.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' '))], w = words(q);
    const near = (at.songs || []).map(x => { const t = words(x.title); return { x, s: w.filter(y => t.includes(y)).length / Math.max(w.length, t.length * .6) }; }).filter(o => o.s >= .6).sort((a, b) => b.s - a.s); if (near.length && (near.length === 1 || near[0].s > near[1].s)) return { do: 'song', k: near[0].x.k, title: near[0].x.title }; }
  return null;
}
// the section meant by its kind: by number if one was said; otherwise the next verse, or the chorus (bridge, tag…) that is sung or was sung last
function pick(kind, n, at) {
  const all = (at.parts || []).filter(p => KIND[kind] && KIND[kind].test(C.short(p.name))); if (!all.length) return null;
  if (n) return all.find(p => +(/(\d+)$/.exec(C.short(p.name)) || [])[1] === n) || (n === 1 && !/\d$/.test(C.short(all[0].name)) ? all[0] : null);
  const i = all.findIndex(p => p.name === (at.sung || [at.now]).find(x => all.some(p => p.name === x))); return kind === 'verse' ? all[Math.min(i + 1, all.length - 1)] : all[Math.max(i, 0)];
}

// Two recognisers listen (listener/listen.swift), and each may offer several ways to hear the same words. list: [[text, weight]]; the meaning with the most behind it wins, so that a word one of them missed is saved by the other
const WHOLE = ['chorus', 'verse', 'bridge', 'minor', 'intro', 'interlude', 'outro', 'turnaround', 'pre-chorus', 'instrumental'];
const mend = t => String(t).toLowerCase().replace(/[a-z-]{3,}/g, w => WHOLE.find(v => v !== w && v.startsWith(w)) || w);   // cut off by letting go too soon: "last chor"
function best(list, at) {
  const by = new Map(); let top = null;
  for (const [text, weight] of list) for (const [t, k] of [[text, 1], [mend(text), .5]]) {
    if (k < 1 && t === String(text).toLowerCase()) continue; const p = understand(t, at); if (!p) continue;
    const id = JSON.stringify(p), o = by.get(id) || { p, n: 0 }; o.n += weight * k * (/^\W*[a-g](\W+(do|go|to))*\W*$/i.test(t) ? .3 : p.do === 'swap' ? 1.3 : 1); by.set(id, o); if (!top || o.n > top.n) top = o;   // one letter alone may be the start of a longer word: "B" of "bridge"
  }
  return top && top.p;
}

// ---- the button. tell(message): to every device that is signed in as the MD
function make({ db, live, md, tell }) {
  const S = live.state, can = ears.canHold; let child = null, ready = false, why = '', here = 0, away = false, alone = false, idle = 0, cur = null, back = null, ask = null;
  const wanted = () => { const c = db.setGet('remote', {}); return !!(can && c.md && c.voice); }, status = () => ({ can, ready, why });
  const write = o => { try { child.stdin.write(JSON.stringify(o) + '\n'); } catch {} };
  const at = later => {
    const s = S.song, sl = s ? C.live(s.body, S.lps) : [], sung = sl.slice(0, S.slide + 1).filter(x => !x.empty).map(x => x.name).reverse();
    return { parts: s ? C.parts(s.src || s.body) : [], now: sung[0], sung, key: s && (s.key || C.guessKey(s.body)) || 'C', songs: md.list().items.filter(x => x.t === 'song').map(x => ({ k: x.k, title: x.title })), later };
  };
  function stop() { const c = child; child = null; ready = false; cur = null; if (c) { try { c.stdin.end(); } catch {} c.kill(); } }
  function start(get) {
    if (child || !can) return; why = '';
    alone = away; const c = child = spawn(ears.FILE, ['en', 'hold', ...(alone ? ['far'] : []), ...(get ? ['get'] : [])], { stdio: ['pipe', 'pipe', 'ignore'] }); let rest = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {});
    const failed = w => { if (child !== c) return; stop(); why = w; tell({ type: 'voice', on: false, bad: w.split(':')[0] }); };
    c.stdout.on('data', d => {
      if (child !== c) return; const l = (rest + d).split('\n'); rest = l.pop();
      for (const x of l) {
        let m; try { m = JSON.parse(x); } catch { continue; }
        if (m.error) return failed(m.error + (m.say === 'get' ? ':get' : '')); if (m.ready) { ready = true; why = ''; if (cur) open(); } else if (m.getting) why = 'getting';
        else if (m.done) { const o = cur; if (o && o.shut) setTimeout(() => cur === o && act(), 70); } else { if (Array.isArray(m.d)) also(m); if (m.t !== undefined) hear(String(m.t), m.f); }
      }
    });
    c.on('error', () => failed('device')); c.on('exit', () => failed('device'));
  }
  // the microphone is open only while MD voice is on and an MD's device is connected (and for a moment after it is ticked, so that macOS can ask for permission)
  function sync(get) { clearTimeout(idle); if (!wanted()) return stop(); if (get) { if (why) stop(); start(get === 'get'); } else if (here) start(); if (!here) { idle = setTimeout(() => !here && stop(), 30000); idle.unref(); } }
  // n: how many MD's devices; app: all of them use their own microphone, so this computer's is left alone
  const connected = (n, app = false) => { if (app !== away && n) { away = app; if (child && !cur) stop(); } if (n !== here || (n && !child)) { here = n; sync(); } };
  // sound from the MD's own microphone: 16 kHz, 16 bits, one channel
  function sound(b) { const o = cur; if (!o || !o.far || o.shut || b.length > 64000) return; const m = { pcm: b.toString('base64') }; if (o.opened) write(m); else if (o.snd.length < 80) o.snd.push(m); }

  const words = o => (o.sure + ' ' + o.soft).trim();
  // the second opinions: the other recogniser's words (settled so far + ways to hear the rest), and other ways to hear Apple's settled words
  function also(m) { const o = cur; if (!o) return; const l = m.d.slice(0, 6).map(String); if (m.t !== undefined) return void (o.more = l); o.two = l.map(x => (o.kept + ' ' + x).trim()); if (m.e) o.kept = o.two[0] || o.kept; }
  function hear(t, f) {
    const o = cur; if (!o) return; if (!f) o.soft = t; else if (o.shut && o.soft) return void (o.alt = t); else { o.sure = (o.sure + ' ' + (t.length >= o.soft.length * .7 ? t : o.soft)).trim(); o.soft = ''; }   // when the button is let go, Apple's settled words are often worse than those just before ("Go to verse 2." became ". to."): kept as a second opinion only
    tell({ type: 'voice', on: !o.shut, text: words(o) });
  }
  function open() { const o = cur; if (o.opened) return; o.opened = true; const s = at(); write({ words: ['chorus', 'pre-chorus', 'verse', 'verse two', 'bridge', 'tag', 'intro', 'outro', 'turnaround', 'one', 'four', 'five', 'six minor', 'two minor', 'four to six minor', 'chorus again', 'last chorus', 'again', 'slow down', 'undo', ...s.parts.map(p => p.name), ...s.songs.map(x => x.title)] }); write({ open: true, ...(o.far ? { far: true } : {}) }); for (const m of o.snd) write(m); o.snd = []; tell({ type: 'voice', on: true, text: '' }); if (o.tap) o.t = setTimeout(() => cur === o && close(), 2600); }
  function close() { const o = cur; if (!o || o.shut) return; if (!o.opened) { cur = null; return tell({ type: 'voice', on: false }); } o.shut = true; clearTimeout(o.t); write({ open: false }); o.t = setTimeout(() => cur === o && act(), 1200); }
  const fresh = b => ({ sure: '', soft: '', kept: '', two: [], more: [], snd: [], far: !!b.far, later: !!b.later, tap: !!b.tap });
  // on: the button goes down (tap: it was only touched, so listen for a moment and stop by itself); !on: it is let go; drop: the finger slid away
  function talk(b) {
    if (!wanted()) return; if (b.drop) { const o = cur; cur = null; if (o) { clearTimeout(o.t); if (o.opened && !o.shut) write({ open: false }); } return tell({ type: 'voice', on: false }); }
    if (b.tap && cur && !cur.shut && !b.on) { const o = cur; o.tap = true; if (o.opened) { clearTimeout(o.t); o.t = setTimeout(() => cur === o && close(), 2300); } return; }   // it turned out to be a tap
    if (!b.on) return close(); if (cur) return cur.tap ? close() : undefined;
    cur = fresh(b); if (why || (alone && !b.far)) { if (alone && !b.far) away = false; stop(); cur = fresh(b); } start(); if (ready) open(); else tell({ type: 'voice', on: true, wait: true, text: '' });
  }
  function act() { const o = cur; cur = null; if (!o) return; clearTimeout(o.t); done(words(o), o.later, [...o.two.map((x, i) => [x, i ? .8 : 2.5]), ...(o.alt ? [[o.alt, 1]] : []), ...o.more.map(x => [x, .5])]); }
  function done(text, later, others = []) {
    const p = best([...(text ? [[text, 3]] : []), ...others], at(later)); if (!text && others.length) text = others[0][0]; const say = (a, b, x = {}) => tell({ type: 'voice', on: false, text, a, b, ...x }); if (!p) return say(text ? 'Not understood' : 'Nothing was heard', '', { miss: true });
    if (p.do === 'yes') { const x = ask && ask.until > Date.now() && ask; ask = null; if (!x) return say('Not understood', '', { miss: true }); back = null; const r = md.item({ k: x.k }); return r && r.error ? say(r.error, '', { miss: true }) : say('Now', x.title); }
    if (p.do === 'undo') { if (undo()) say('Undone', ''); else say('Nothing to undo', '', { miss: true }); return; }
    if (p.do === 'song') { ask = { k: p.k, title: p.title, until: Date.now() + 15000 }; return say('Go to {}?', p.title, { ask: p.k }); }
    if (!S.song && ['cue', 'swap'].includes(p.do)) return say('No song is live.', '', { miss: true });
    ask = null; const was = live.snap(); let a = '', b = '';
    if (p.do === 'cue') { if (!p.now && S.cued && S.cued.tok === p.tok) { a = 'After this'; b = p.name; } else { live.cue(p.tok, p.now); a = p.now ? 'Now' : 'After this'; b = p.name; } }
    else if (p.do === 'step') { md.step(p); a = p.d > 0 ? 'Next slide' : 'Previous slide'; } else if (p.do === 'say') { md.tell(p.t); a = 'Told the band'; b = p.t; } else if (p.do === 'metro') { live.setMetro(p.on); live.bcast(); a = p.on ? 'Metronome on' : 'Metronome off'; }
    else if (p.do === 'chart') { live.chart(); a = 'Original chords'; } else if (p.do === 'chords') { md.chords({ key: at().key, list: p.list, row: p.row }); a = 'Chords'; b = p.list.join(' '); }
    else if (p.do === 'swap') { const r = md.swap({ from: p.from, to: p.to }); if (r && r.error) return say(r.error, '', { miss: true }); a = 'Chords'; b = p.from + ' → ' + p.to; }
    back = { was, until: Date.now() + 30000 }; say(a, b, { undo: true });
  }
  const undo = () => { const x = back && back.until > Date.now() && back; back = null; if (x) x.was(); return !!x; };
  process.on('exit', () => { if (child) child.kill(); });
  return { status, sync, connected, talk, sound, undo, done, on: wanted };
}
module.exports = make; Object.assign(module.exports, { understand, best });
