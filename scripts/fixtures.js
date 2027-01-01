// Makes server/lights/fixtures.json, the lights that LAMP knows, from the Open Fixture Library (MIT licence):  node scripts/fixtures.js <its folder>
// LAMP needs far less than that library holds: what each channel does, where it is open, and what to leave it at. Run it again to take in new lights.
// Lasers are left out: they need a trained person, not a button.
const fs = require('fs'), path = require('path');
const from = process.argv[2], dir = path.join(from, 'fixtures'), makers = JSON.parse(fs.readFileSync(path.join(dir, 'manufacturers.json'), 'utf8'));
const COLOUR = { Red: 'r', Green: 'g', Blue: 'b', White: 'w', Amber: 'a', UV: 'u', Cyan: 'c', Magenta: 'm', Yellow: 'y', Lime: 'l', 'Warm White': 'ww', 'Cold White': 'cw', Indigo: 'in' };
const deg = v => { const m = /^(-?[\d.]+)deg$/.exec(v); return m ? +m[1] : null; };
const rank = { off: 0, dark: 0, slow: 1, bright: 2, fast: 2, weak: 1, strong: 2, stop: 0 }, size = v => v === undefined ? null : v in rank ? rank[v] : parseFloat(v);
const falls = (a, b) => { const x = size(a), y = size(b); return x !== null && y !== null && x > y; };

function channel(ch, wheels, name) {
  const caps = (ch.capabilities || [{ ...ch.capability, dmxRange: null }]).map(c => ({ ...c })), top = caps[0].dmxRange ? caps.at(-1).dmxRange[1] : 255, eight = v => Math.round(v * 255 / top);
  for (const c of caps) c.at = c.dmxRange ? [Math.ceil(c.dmxRange[0] * 255 / top), Math.floor(c.dmxRange[1] * 255 / top)] : [0, 255];
  const res = ch.dmxValueResolution === '8bit' || top === 255 && !ch.fineChannelAliases ? 255 : ch.dmxValueResolution === '16bit' ? 65535 : top, dv = ch.defaultValue;
  const of = t => caps.filter(c => c.type === t), wide = l => l.reduce((a, b) => b.at[1] - b.at[0] > a.at[1] - a.at[0] ? b : a), mid = c => Math.round((c.at[0] + c.at[1]) / 2);
  const o = { k: 'x' }, open = of('ShutterStrobe').find(c => c.shutterEffect === 'Open'), strobe = of('ShutterStrobe').filter(c => c.shutterEffect === 'Strobe'), none = of('NoFunction')[0];
  if (dv !== undefined) o.d = typeof dv === 'string' ? Math.round(parseFloat(dv) * 2.55) : Math.min(255, Math.round(dv * 255 / res)); else if (none) o.d = mid(none); else if (open) o.d = mid(open);
  if (strobe.length) { const c = wide(strobe); o.s = falls(c.speedStart, c.speedEnd) ? [c.at[1], c.at[0]] : c.at; }
  const ci = of('ColorIntensity'), it = of('Intensity').filter(c => c.brightness === undefined || c.brightness === 'bright'), pt = of('Pan')[0] || of('Tilt')[0];
  if (ci.length) { const c = wide(ci); o.k = COLOUR[c.color] || 'x'; if (caps.length > 1) o.r = c.at; }
  else if (it.length) { const c = wide(it); o.k = 'dim'; if (falls(c.brightnessStart, c.brightnessEnd)) o.r = [c.at[1], c.at[0]]; else if (c.at[0] > 0 || c.at[1] < 255) o.r = c.at; }
  else if (pt) { const l = of(pt.type), a = l.map(c => [deg(c.angleStart ?? c.angle), deg(c.angleEnd ?? c.angle)]).flat().filter(x => x !== null), c = wide(l); o.k = pt.type.toLowerCase(); if (a.length) o.x = Math.max(...a) - Math.min(...a); if (caps.length > 1) o.r = c.at; o.d = 128; }
  else if (of('Zoom').length) { const c = wide(of('Zoom')), a = deg(c.angleStart), b = deg(c.angleEnd); o.k = 'zoom'; o.x = a !== null && b !== null ? [a, b] : c.angleStart === 'wide' ? [40, 10] : [10, 40]; if (caps.length > 1) o.r = c.at; }
  else if (of('Fog').length || of('FogOutput').length) { const c = wide(of('FogOutput').length ? of('FogOutput') : of('Fog')); o.k = 'fog'; o.r = c.at; o.d = none ? mid(none) : 0; }
  else if (strobe.length || open) { o.k = 'shut'; if (open) o.o = mid(open); else if (none) o.o = mid(none); }
  else if (of('ColorPreset').length || of('WheelSlot').length) {
    const slots = [], hue = [], gobo = [];
    for (const c of caps) {
      if (c.type === 'ColorPreset' && c.colors && c.colors.length === 1) hue.push([mid(c), c.colors[0]]);
      if (c.type === 'WheelSlot' && Number.isInteger(c.slotNumber)) { const w = wheels[[].concat(c.wheel || name)[0]], s = w && w.slots[c.slotNumber - 1]; if (!s) continue; slots.push(s); if (s.type === 'Open') { hue.push([mid(c), '#ffffff']); gobo.unshift([mid(c), '']); } else if (s.type === 'Color' && s.colors && s.colors.length === 1) hue.push([mid(c), s.colors[0]]); else if (s.type === 'Gobo') gobo.push([mid(c), s.name || 'Gobo ' + (gobo.length + 1)]); }
    }
    if (gobo.length > 1 && slots.some(s => s.type === 'Gobo')) { o.k = 'gobo'; o.w = gobo.slice(0, 16); if (dv === undefined && gobo[0][1] === '') o.d = gobo[0][0]; }
    else if (hue.length > 1) { o.k = 'wheel'; const seen = new Set(); o.w = hue.map(([v, h]) => [v, h.toLowerCase()]).filter(([, h]) => !seen.has(h) && seen.add(h)); }
  } else if (of('Speed').length + of('Rotation').length + of('Generic').length && /\bfan\b/i.test(name)) o.k = 'fan';
  return o;
}

function pixels(m) {   // key -> how far along the light it is, 0 to 1
  const keys = m.pixelKeys, at = {}; let l = [];
  if (keys) keys.forEach((z, zi) => z.forEach((y, yi) => y.forEach((k, xi) => k !== null && l.push([k, xi, yi, zi]))));
  else { const [X, Y, Z] = m.pixelCount; for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) l.push([X * Y * Z === Math.max(X, Y, Z) ? String(x + y + z + 1) : Z === 1 ? `(${x + 1}, ${y + 1})` : `(${x + 1}, ${y + 1}, ${z + 1})`, x, y, z]); }
  const top = i => Math.max(1, ...l.map(p => p[i])), axis = l.some(p => p[1]) ? 1 : l.some(p => p[2]) ? 2 : 3; for (const p of l) at[p[0]] = +(p[axis] / top(axis)).toFixed(3);
  const sorted = o => [...l].sort((a, b) => { for (const c of [...o].reverse()) { const i = 'XYZ'.indexOf(c) + 1; if (a[i] !== b[i]) return a[i] - b[i]; } return 0; }).map(p => p[0]);
  return { at, list: how => Array.isArray(how) ? how : how === 'eachPixelGroup' ? Object.keys(m.pixelGroups || {}) : how === 'eachPixelABC' ? l.map(p => p[0]).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : sorted(how.slice(9)) };
}

const all = [], skipped = [];
for (const maker of fs.readdirSync(dir).filter(d => fs.statSync(path.join(dir, d)).isDirectory()).sort()) for (const f of fs.readdirSync(path.join(dir, maker)).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, maker, f), 'utf8')), id = maker + '/' + f.slice(0, -5); if (j.redirectTo) continue; if (j.categories.includes('Laser')) { skipped.push(id + ' (laser)'); continue; }
  try {
    const wheels = j.wheels || {}, know = {}, fine = {}, alias = {}, px = j.matrix ? pixels(j.matrix) : { at: {}, list: () => [] };
    const add = (name, ch, key) => { const c = channel(ch, wheels, name); if (key !== undefined) { c.p = key in px.at ? px.at[key] : 0; c.h = key; } know[name] = c; for (const [i, a] of (ch.fineChannelAliases || []).entries()) fine[a] = i ? null : c.k;
      const caps = ch.capabilities || [ch.capability], sw = caps.filter(c => c.switchChannels); if (sw.length) { const top = caps[0].dmxRange ? caps.at(-1).dmxRange[1] : 255, v = (c.d || 0) * top / 255, on = sw.find(s => v >= s.dmxRange[0] - .5 && v <= s.dmxRange[1] + .5) || sw[0]; for (const s of sw) for (const a in s.switchChannels) alias[a] = alias[a] || on.switchChannels[a]; } };
    for (const [n, ch] of Object.entries(j.availableChannels || {})) add(n, ch);
    const keys = j.matrix ? [...Object.keys(px.at), ...Object.keys(j.matrix.pixelGroups || {})] : []; for (const [n, ch] of Object.entries(j.templateChannels || {})) for (const k of keys) add(n.replace('$pixelKey', k), JSON.parse(JSON.stringify(ch).replaceAll('$pixelKey', k)), k);
    const modes = j.modes.map(m => {
      const names = m.channels.flatMap(c => { if (c === null || typeof c === 'string') return [c]; const l = px.list(c.repeatFor), t = c.templateChannels, put = (n, k) => n && n.replace('$pixelKey', k); return c.channelOrder === 'perPixel' ? l.flatMap(k => t.map(n => put(n, k))) : t.flatMap(n => l.map(k => put(n, k))); });
      const c = names.map(n => { const r = n in alias ? alias[n] : n; if (r === null) return { k: 'x' }; if (r in know) return know[r]; if (r in fine) return { k: fine[r] && fine[r] !== 'x' ? fine[r] + '+' : 'x' }; return { k: 'x' }; });
      return { n: m.shortName || m.name, c };
    }).filter(m => m.c.length && m.c.length <= 512);
    const p = j.physical || {}, l = p.lens && p.lens.degreesMinMax, focus = p.focus || {};
    all.push({ id, m: makers[maker].name, n: j.name, t: j.categories, ...(l ? { b: l } : {}), ...(p.dimensions ? { s: p.dimensions.map(Math.round) } : {}), ...(Number.isFinite(focus.panMax) ? { pan: focus.panMax } : {}), ...(Number.isFinite(focus.tiltMax) ? { tilt: focus.tiltMax } : {}), modes });
  } catch (e) { skipped.push(id + ' (' + e.message + ')'); }
}
const out = path.join(__dirname, '../server/lights/fixtures.json'); fs.writeFileSync(out, '[\n' + all.map(f => JSON.stringify(f)).join(',\n') + '\n]\n');
console.log(`${all.length} lights, ${Math.round(fs.statSync(out).size / 1024)} KB. Left out: ${skipped.length}`); console.log(skipped.filter(s => !s.includes('laser')).join('\n'));
