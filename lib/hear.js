// LAMP's ears on Windows, Linux and older Macs: a process of its own that turns sound into words, on this computer only, with the files of packs.js (sherpa-onnx). Same lines in and out as listener/listen.swift, so listen.js and server/voice.js need not know which one is running.
// node hear.js <engine folder> <model folder> <small|best> [hold] [far] [file <wav>]
// In also: {"own":"base64"}: sound from this computer's microphone, 16 kHz, 16 bits, one channel (server/mic.js); {"pcm":"base64"}: from the music director's own device. Out also: {"mic":true}: please send me the microphone
const fs = require('fs'), path = require('path'), [,, ENG, DIR, KIND, ...rest] = process.argv, hold = rest.includes('hold'), away = rest.includes('far'), wav = rest.includes('file') ? rest[rest.indexOf('file') + 1] : '';
const put = o => process.stdout.write(JSON.stringify(o) + '\n'), fail = (error, say = '') => { fs.writeSync(1, JSON.stringify({ error, say }) + '\n'); process.exit(1); };
let A; try { A = require(path.join(ENG, 'sherpa-onnx.node')); } catch (e) { fail('engine', String(e.message).slice(0, 200)); }
const best = KIND === 'best', at = f => path.join(DIR, f), RATE = 16000;

// the word pieces of the small model, as the text file the engine wants (it comes as a sentencepiece model)
function pieces() {
  const to = at('bpe.vocab'); if (fs.existsSync(to)) return to; const b = fs.readFileSync(at('bpe.model')), out = []; let i = 0;
  const num = (b, o) => { let r = 0, s = 0, c; do { c = b[o.i++]; r |= (c & 127) << s; s += 7; } while (c > 127); return r >>> 0; }, o = { i: 0 };
  while (o.i < b.length) { const k = num(b, o), w = k & 7; if (w === 2) { const n = num(b, o), m = b.subarray(o.i, o.i += n); if (k >> 3 !== 1) continue; const p = { i: 0 }; let t = '', s = 0; while (p.i < m.length) { const q = num(m, p); if (q === 10) { const l = num(m, p); t = m.toString('utf8', p.i, p.i += l); } else if (q === 21) { s = m.readFloatLE(p.i); p.i += 4; } else num(m, p); } out.push(t + '\t' + +s.toPrecision(6)); } else if (w === 0) num(b, o); else if (w === 5) o.i += 4; else break; }
  fs.writeFileSync(to, out.join('\n') + '\n'); return to;
}
// the small model can be told which words to expect; for that it has to be opened anew (about a second). The best one needs no help
let rec = null, stream = null, expect = [], told = null, toldAt = 0, news = 0;
function open() {
  const hot = path.join(require('os').tmpdir(), `lamp-words-${process.pid}.txt`); if (!best && expect.length) fs.writeFileSync(hot, expect.join('\n') + '\n');
  rec = stream = null; if (global.gc) global.gc();
  rec = A.createOnlineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: at('encoder.onnx'), decoder: at('decoder.onnx'), joiner: at('joiner.onnx') }, tokens: at('tokens.txt'), numThreads: best ? 2 : 1, provider: 'cpu', debug: 0, ...(best ? {} : { modelingUnit: 'bpe', bpeVocab: pieces() }) },
    ...(best ? { decodingMethod: 'greedy_search' } : { decodingMethod: 'modified_beam_search', maxActivePaths: 4, ...(expect.length ? { hotwordsFile: hot, hotwordsScore: 2.5 } : {}) }), enableEndpoint: !hold, rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: .9, rule3MinUtteranceLength: 20 });
  if (!rec) fail('engine', 'model'); told = expect.join('|'); toldAt = Date.now(); fresh(); try { fs.rmSync(hot, { force: true }); } catch {}
}
const fresh = () => { stream = A.createOnlineStream(rec); last = ''; }; let last = '';
// what the small model writes is all capitals without punctuation
const nice = t => { t = t.replace(/<unk>|⁇/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(?:and|the|a|uh|um|oh|ah|in|i|he|mm|hmm)[.,]?$/i.test(t)) return '';   // what a cough or a chair is taken for
  return best || !t ? t : (s => s[0].toUpperCase() + s.slice(1))(t.toLowerCase().replace(/\bi\b(?=$| |')/g, 'I')); };
const text = () => nice(JSON.parse(A.getOnlineStreamResultAsJson(rec, stream)).text || '');
const run = () => { while (A.isOnlineStreamReady(rec, stream)) A.decodeOnlineStream(rec, stream); };
const feed = s => { A.acceptWaveformOnline(stream, { sampleRate: RATE, samples: s }); run(); };
const tail = () => feed(new Float32Array(RATE * (best ? 1.3 : .8)));   // both look a little ahead, so the last word needs some silence after it

let peak = .1, sum = 0, n = 0, said = 0;
function level(s) {   // a quiet microphone is made louder, never a loud one softer than it was; slowly, so that words keep their shape
  let p = 0; for (const v of s) { const a = Math.abs(v); if (a > p) p = a; sum += v * v; } n += s.length; peak = Math.max(p, peak * .985, .03); const g = Math.min(15, .6 / peak); if (n >= RATE / 4) { put({ level: +Math.sqrt(sum / n).toFixed(4) }); sum = n = 0; }
  return s.map(v => v * g);
}
const floats = b64 => { const b = Buffer.from(b64, 'base64'), s = new Float32Array(b.length >> 1); for (let i = 0; i < s.length; i++) s[i] = b.readInt16LE(i * 2) / 32768; return s; };

// ---- listening all the time: AI control and subtitles
let idle = 0;
function hear(s) {
  feed(level(s)); const t = text(); if (t && t !== last) { last = t; put({ t }); }
  if (A.isEndpoint(rec, stream)) { if (t) put({ t, f: true }); fresh(); } idle = t ? 0 : idle + s.length / RATE;
  if (!best && idle > .5 && expect.join('|') !== told && Date.now() - toldAt > (news < 3 ? 1000 : 12000)) open();   // between two sentences
}
// ---- the music director's button: only what is said while it is down, and the moment before
let down = false, far = false, before = [];
const press = f => { down = true; far = f; if (!best && expect.join('|') !== told) open(); else fresh(); peak = .1; feed(new Float32Array(RATE * .3)); if (!far) for (const s of before) held(s); before = []; };
const held = s => { feed(level(s)); const t = text(); if (t && t !== last) { last = t; put({ t }); } };
function lift() { if (!down) return; down = false; tail(); const t = text(); if (t) put({ t, f: true }); put({ done: true }); }

function take(o) {
  if (Array.isArray(o.words)) { news++; const have = new Set(); expect = o.words.map(w => String(w).toUpperCase().replace(/[^A-Z' ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(w => w.length > 2 && w.length < 50 && !have.has(w) && have.add(w)).slice(0, 100); return; }
  if (o.open === true && hold) return press(!!o.far); if (o.open === false && hold) return far ? lift() : void setTimeout(lift, 150);
  const s = o.own ? floats(o.own) : o.pcm ? floats(o.pcm) : null; if (!s || !s.length) return; if (!hold) return hear(s);
  if (down) { if (!!o.pcm === far) held(s); } else if (o.own) { before.push(s); let k = before.reduce((n, x) => n + x.length, 0); while (k > RATE * .4) k -= before.shift().length; }
}
const lines = []; let lost = 0, rl = '', going = false;
process.stdin.setEncoding('utf8'); process.stdin.on('data', d => { const l = (rl + d).split('\n'); rl = l.pop(); for (const x of l) try { lines.push(JSON.parse(x)); } catch {} pump(); }); process.stdin.on('end', () => { if (!wav || hold) process.exit(0); });
// sound waits here while the model is busy. If this computer cannot keep up, the oldest is left out, so that LAMP never lags further and further behind
function pump() { if (going || !rec) return; going = true; setImmediate(function next() { if (lines.length > 160) { const k = lines.findIndex(o => o.own); if (k >= 0) { lines.splice(k, 1); if (++lost === 40) put({ slow: true }); } } const o = lines.shift(); if (!o) { going = false; return; } take(o); setImmediate(next); }); }
setTimeout(() => {   // the words to expect usually come within a moment
  for (const o of lines.splice(0)) if (o.words) take(o); else lines.push(o);
  open(); put({ ready: 'en' }); if (wav && !hold) return void file(); if (!wav && !away) put({ mic: true }); pump();
}, best ? 0 : 60);
function file() { const b = fs.readFileSync(wav); let i = 12; while (b.toString('latin1', i, i + 4) !== 'data') i += 8 + b.readUInt32LE(i + 4); const s = b.subarray(i + 8); for (let k = 0; k < s.length; k += 3200) hear(floats(s.subarray(k, k + 3200).toString('base64'))); tail(); const t = text(); if (t) put({ t, f: true }); process.stdout.write('', () => process.exit(0)); }
