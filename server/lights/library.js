// The lights that LAMP knows: 630 from the Open Fixture Library (scripts/fixtures.js), and plain ones for everything else.
const c = (...l) => l.map(k => typeof k === 'string' ? { k } : k), SHUT = { k: 'shut', o: 0, s: [10, 255], d: 0 };
const PLAIN = [
  { id: 'plain/dimmer', n: 'Dimmer', t: ['Dimmer'], b: [30, 30], modes: [{ n: '1ch', c: c('dim') }] },
  { id: 'plain/rgb', n: 'LED par, RGB', t: ['Color Changer'], b: [25, 25], modes: [{ n: '3ch', c: c('r', 'g', 'b') }, { n: '4ch, dimmer first', c: c('dim', 'r', 'g', 'b') }, { n: '4ch, dimmer last', c: c('r', 'g', 'b', 'dim') }, { n: '7ch, dimmer, RGB, strobe', c: c('dim', 'r', 'g', 'b', SHUT, 'x', 'x') }] },
  { id: 'plain/rgbw', n: 'LED par, RGBW', t: ['Color Changer'], b: [25, 25], modes: [{ n: '4ch', c: c('r', 'g', 'b', 'w') }, { n: '5ch, dimmer first', c: c('dim', 'r', 'g', 'b', 'w') }, { n: '8ch, dimmer, RGBW, strobe', c: c('dim', 'r', 'g', 'b', 'w', SHUT, 'x', 'x') }] },
  { id: 'plain/rgbwauv', n: 'LED par, RGBWA+UV', t: ['Color Changer'], b: [25, 25], modes: [{ n: '6ch', c: c('r', 'g', 'b', 'w', 'a', 'u') }, { n: '10ch, dimmer, colours, strobe', c: c('dim', 'r', 'g', 'b', 'w', 'a', 'u', SHUT, 'x', 'x') }] },
  { id: 'plain/white', n: 'White light, warm and cold', t: ['Blinder'], b: [40, 40], modes: [{ n: '2ch', c: c('ww', 'cw') }, { n: '3ch, dimmer first', c: c('dim', 'ww', 'cw') }] },
  { id: 'plain/bar', n: 'LED bar, 8 sections', t: ['Pixel Bar'], b: [30, 30], s: [1000, 80, 80], modes: [{ n: '24ch', c: Array.from({ length: 8 }, (_, i) => ['r', 'g', 'b'].map(k => ({ k, p: +(i / 7).toFixed(3) }))).flat() }] },
  { id: 'plain/fog', n: 'Fog machine', t: ['Smoke'], modes: [{ n: '1ch', c: c({ k: 'fog', r: [0, 255] }) }] },
  { id: 'plain/haze', n: 'Hazer', t: ['Hazer'], modes: [{ n: '2ch, haze and fan', c: c({ k: 'fog', r: [0, 255] }, 'fan') }] },
].map(f => ({ ...f, m: 'Plain' }));
let all = null; const load = () => all || (all = [...PLAIN, ...require('./fixtures.json')]);
const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const FOG = f => f.t.includes('Smoke') || f.t.includes('Hazer');
const kind = f => f.t.includes('Hazer') ? 'hazer' : f.t.includes('Smoke') ? 'fog' : f.modes.some(m => m.c.some(c => c.k === 'pan')) ? 'mover' : f.t.includes('Pixel Bar') ? 'bar' : f.t.includes('Blinder') ? 'blinder' : f.t.includes('Strobe') && !f.t.includes('Color Changer') ? 'strobe' : 'par';
// the ways a light can be set that mix any colour come first, before those with fixed colours only
const fixed = m => m.c.some(c => c.k === 'wheel') && !m.c.some(c => c.k === 'r' || c.k === 'c'), ways = f => { const l = f.modes.filter(lit); return [...l.filter(m => !fixed(m)), ...l.filter(fixed)]; };
const lit = m => m.c.some(c => /^(dim|r|g|b|w|a|u|c|m|y|l|ww|cw|fog|wheel)$/.test(c.k));
// every word of what was typed must be in the maker or the name
function find(q) { const w = plain(q).split(' ').filter(Boolean), one = plain(q).replace(/ /g, ''); const l = load().filter(f => f.modes.some(lit)).map(f => { const t = plain(f.m + ' ' + f.n), s = t.replace(/ /g, ''); return [f, !w.length ? (f.m === 'Plain' ? 2 : 0) : w.every(x => t.includes(x)) ? t.startsWith(w[0]) ? 3 : 2 : one.length > 2 && s.includes(one) ? 1 : 0]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1]); return { n: l.length, list: l.slice(0, 60).map(([f]) => ({ id: f.id, make: f.m, name: f.n, kind: kind(f), modes: ways(f).map(m => ({ n: m.n, ch: m.c.length })) })) }; }
const get = (id, mode) => { const f = load().find(x => x.id === id), m = f && (f.modes.find(x => x.n === mode) || ways(f)[0]); return m ? { lib: f.id, make: f.m, model: f.n, kind: kind(f), fog: FOG(f), mode: m.n, ch: m.c, ...(f.b ? { b: f.b } : {}), ...(f.s ? { s: f.s } : {}), ...(f.pan ? { pan: f.pan } : {}), ...(f.tilt ? { tilt: f.tilt } : {}) } : null; };
module.exports = { find, get, load, lit };
