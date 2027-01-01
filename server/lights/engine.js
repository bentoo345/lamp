// Lights: what every light should do at this moment, and the channels that make it so. No clock and no network here, so that it can be tested by itself.
// What a light does is kept in plain words, the same for every make: { i: brightness 0-1, c: '#colour', aim: [x, y, z] (a point in the room) or p, t (degrees), z: beam 0-1, s: strobe 0-1, g: gobo, f: fog 0-1 }.
// The room: x to the right as the audience sees it, y up, z towards the audience; 0,0,0 is the middle of the front edge of the stage, on the hall's floor. Metres.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, R = Math.PI / 180, ease = k => k * k * (3 - 2 * k);
const rgb = h => { const n = parseInt(String(h || '#ffffff').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const hsv = (h, s = 1, v = 1) => { const f = n => { const k = (n + (((h % 1) + 1) % 1) * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };

// ---- where a moving head must turn to throw its light on a point. Hanging, it looks straight down when it is in the middle; standing, straight up
function turn(f, to) {
  const dx = to[0] - f.at[0], dy = to[1] - f.at[1], dz = to[2] - f.at[2], a = (f.yaw || 0) * R, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a), far = Math.hypot(x, dy, z) || 1;
  let p = Math.atan2(x, z) / R, t = Math.acos(clamp((f.stand ? dy : -dy) / far, -1, 1)) / R; if (p > 90) { p -= 180; t = -t; } else if (p < -90) { p += 180; t = -t; }   // the short way round
  return [p, t];
}
// and back: the direction of the light, for the picture
function dir(f, p, t) { const u = t * R, q = p * R, a = -(f.yaw || 0) * R, x = Math.sin(u) * Math.sin(q), z = Math.sin(u) * Math.cos(q), y = (f.stand ? 1 : -1) * Math.cos(u); return [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)]; }
const moves = f => f.ch.some(c => c.k === 'pan') && f.ch.some(c => c.k === 'tilt');

// ---- effects: they change what a look has set, in time with the song. n: which light of how many. t: beats since the song's first beat
const FX = {
  pulse: (v, n, t, x) => { v.i *= 1 - x.amt * (.5 - .5 * Math.cos(2 * Math.PI * t / x.sp)); },
  breathe: (v, n, t, x) => { v.i *= 1 - x.amt * (.5 - .5 * Math.cos(2 * Math.PI * t / x.sp)); },   // all together, so that nothing runs along the lights
  wave: (v, n, t, x) => { v.i *= 1 - x.amt * (.5 - .5 * Math.cos(2 * Math.PI * (t / x.sp - n))); },
  chase: (v, n, t, x) => { const d = Math.abs(((t / x.sp - n) % 1 + 1) % 1 - .5) * 2; v.i *= 1 - x.amt * (1 - clamp((d - .45) * 4)); },
  sparkle: (v, n, t, x) => { const k = t / x.sp + n * 7.31, a = Math.floor(k), r = Math.abs(Math.sin(a * 127.1 + n * 311.7) * 43758.5) % 1; v.i *= 1 - x.amt * (1 - (r > .6 ? Math.sin(Math.PI * (k - a)) : 0)); },
  colours: (v, n, t, x) => { const l = x.cols && x.cols.length > 1 ? x.cols : ['#ff3a2f', '#ff9a1f', '#2f6bff'], k = t / x.sp + n * l.length, a = Math.floor(k), at = i => rgb(l[((i % l.length) + l.length) % l.length]), m = ease(clamp((k - a - .7) / .3)), A = at(a), B = at(a + 1); v.c = A.map((y, i) => lerp(y, B[i], m)); },
  rainbow: (v, n, t, x) => { v.c = hsv(t / x.sp / 4 + n); },
  sweep: (v, n, t, x) => { v.p += x.amt * 35 * Math.sin(2 * Math.PI * (t / x.sp / 2 + n)); },
  circle: (v, n, t, x) => { const a = 2 * Math.PI * (t / x.sp / 2 + n); v.p += x.amt * 25 * Math.sin(a); v.t += x.amt * 18 * Math.cos(a); },
};
const BRIGHT = new Set(['pulse', 'breathe', 'wave', 'chase', 'sparkle', 'colours']);
// a light at rest: dark, in the place it was hung to point at
const rest = f => { const [p, t] = moves(f) ? turn(f, f.aim) : [0, 0]; return { i: 0, c: [1, 1, 1], p, t, z: .3, s: 0, g: 0, f: 0 }; };
// the words of a look about one light, as numbers. on: what it starts from
function read(f, x, on = rest(f)) {
  const v = { ...on, c: [...on.c] }; if (!x) return v; for (const k of ['i', 'z', 's', 'g', 'f']) if (x[k] !== undefined) v[k] = x[k]; if (x.c) v.c = rgb(x.c);
  if (x.aim && moves(f)) [v.p, v.t] = turn(f, x.aim); else if (x.p !== undefined) { v.p = x.p; v.t = x.t; } return v;
}
// a light with a wheel has only the colours on it. Halfway through a fade it changes once, from the old colour to the new one; the nearest colour all the way went through others that nobody asked for (v4.1.2)
const steps = f => { const h = f.ch.some(c => c.k === 'wheel'); return h && !f.ch.some(c => c.k === 'r' || c.k === 'c'); };
const mix = (a, b, k, step) => { if (k <= 0) return a; if (k >= 1) return b; const v = {}, dark = a.i < .02; for (const n of ['i', 'z', 's', 'f']) v[n] = lerp(a[n], b[n], k); v.c = dark ? b.c : b.i < .02 ? a.c : step ? (k < .5 ? a.c : b.c) : a.c.map((x, i) => lerp(x, b.c[i], k)); v.p = dark ? b.p : lerp(a.p, b.p, k); v.t = dark ? b.t : lerp(a.t, b.t, k); v.g = k < .5 && !dark ? a.g : b.g; return v; };   // a head that is dark turns before it is seen

// which places along a light have a colour of their own (a bar of twelve): [0] for most
const spots = f => { const l = [...new Set(f.ch.filter(c => c.p !== undefined).map(c => c.p))].sort((a, b) => a - b); return l.length > 1 ? l.slice(0, 64) : [0]; };

// effects of a look on one light. order: the lights that take part, from left to right
function effects(v, f, list, t, spot, rig, soft) {
  for (const x of list || []) { const who = x.who && x.who.length ? x.who : rig.filter(r => !r.fog).map(r => r.id), l = rig.filter(r => who.includes(r.id)).sort((a, b) => a.at[0] - b.at[0]), n = l.indexOf(f); if (n < 0 || !Object.hasOwn(FX, x.k)) continue;
    FX[x.k](v, (n + spot) / l.length, t, { amt: x.amt ?? 1, sp: Math.max(BRIGHT.has(x.k) ? soft : .25, x.sp || 4), cols: x.cols }); }   // soft: the least beats for one flash, so that nothing flashes more than twice a second
  return v;
}

// ---- the channels. seen: what the light really shows with what it has, for the picture
const scale = (r, v) => Math.round(r ? lerp(r[0], r[1], clamp(v)) : 255 * clamp(v));
const near = (w, c) => { let best = 0, d = 9; w.forEach(([, h], i) => { const q = rgb(h), e = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (e < d) { d = e; best = i; } }); return best; };
function write(f, at, u, gain, strobe) {   // at(spot): the values there; u: 512 bytes; gain: master, 0 = black
  const has = f.has || (Object.defineProperty(f, 'has', { value: new Set(f.ch.map(c => c.k)), configurable: true, enumerable: false }), f.has), mixes = has.has('r') || has.has('c'), v0 = at(0), warm = has.has('ww') || has.has('cw');
  for (let n = 0; n < f.ch.length; n++) {
    const c = f.ch[n], k = f.a - 1 + n; if (k > 511) break; const v = c.p === undefined ? v0 : at(c.p), i = clamp(v.i * gain), [r, g, b] = v.c, low = has.has('dim') ? 1 : i; let x = c.d || 0;   // low: without a dimmer the colours themselves get darker
    switch (c.k) {
      case 'dim': x = scale(c.r, i); break;
      case 'r': x = scale(c.r, r * low); break; case 'g': x = scale(c.r, g * low); break; case 'b': x = scale(c.r, b * low); break;
      case 'w': x = scale(c.r, (mixes ? Math.min(r, g, b) : 1) * low); break;
      case 'a': x = scale(c.r, clamp(Math.min(r, g / .55) - b) * low); break;
      case 'l': x = scale(c.r, clamp(Math.min(r, g) - b) * low); break;
      case 'in': x = scale(c.r, clamp(b - g) * low); break;
      case 'ww': x = scale(c.r, (mixes ? Math.min(r, g, b) : clamp(1.6 - b)) * low); break; case 'cw': x = scale(c.r, (mixes ? Math.min(r, g, b) : clamp(b)) * low); break;
      case 'c': x = scale(c.r, 1 - r); break; case 'm': x = scale(c.r, 1 - g); break; case 'y': x = scale(c.r, 1 - b); break;
      case 'shut': x = v.s > 0 && strobe && c.s && i > 0 ? Math.round(lerp(c.s[0], c.s[1], v.s)) : c.o ?? c.d ?? 255; break;
      case 'wheel': x = mixes ? c.w[near(c.w, [1, 1, 1])][0] : c.w[near(c.w, v.c)][0]; break;
      case 'gobo': x = (c.w[v.g] || c.w[0])[0]; break;
      case 'zoom': { const [a, z] = c.x, lo = Math.min(a, z), hi = Math.max(a, z), want = lerp(lo, hi, v.z); x = scale(c.r, (want - a) / (z - a || 1)); break; }
      case 'pan': case 'tilt': { const range = c.x || (c.k === 'pan' ? f.pan || 540 : f.tilt || 270), q = clamp(.5 + (f.flip && f.flip[c.k] ? -1 : 1) * v[c.k === 'pan' ? 'p' : 't'] / range), w = Math.round(q * 65535); if ((f.ch[n + 1] || {}).k === c.k + '+') { u[k] = w >> 8; if (k < 511) u[k + 1] = w & 255; n++; continue; } x = Math.round(q * 255); break; }
      case 'pan+': case 'tilt+': { const o = f.ch.find(y => y.k === c.k.slice(0, -1)); if (o) { const range = o.x || (o.k === 'pan' ? f.pan || 540 : f.tilt || 270); x = Math.round(clamp(.5 + (f.flip && f.flip[o.k] ? -1 : 1) * v[o.k === 'pan' ? 'p' : 't'] / range) * 65535) & 255; } break; }
      case 'dim+': x = i >= 1 ? 255 : 0; break;
      case 'fog': x = v.f > 0 ? scale(c.r, v.f) : c.d || 0; break; case 'fan': x = v.f > 0 ? 160 : 0; break;
      default: if (/^(r|g|b|w|a)\+$/.test(c.k)) x = u[k - 1] === 255 ? 255 : 0;
    }
    u[k] = clamp(x, 0, 255);
  }
  if (f.fog) return [Math.round(v0.f * 255), 0, 0, 0, 0, 0, 0, 0];
  const wheel = f.ch.find(c => c.k === 'wheel'), show = v => mixes ? v.c : wheel ? rgb(wheel.w[near(wheel.w, v.c)][1]) : warm ? [1, .8 + .15 * v.c[2], .6 + .4 * v.c[2]] : f.lamp ? rgb(f.lamp) : [1, .86, .68], zoom = f.ch.find(c => c.k === 'zoom');
  const beam = zoom ? lerp(Math.min(...zoom.x), Math.max(...zoom.x), v0.z) : f.b ? (f.b[0] + f.b[1]) / 2 : 25, l = f.sp || (Object.defineProperty(f, 'sp', { value: spots(f), configurable: true, enumerable: false }), f.sp);
  const d = moves(f) ? dir(f, v0.p, v0.t) : null, out = [Math.round(clamp(v0.i * gain) * 255), ...show(v0).map(x => Math.round(x * 255)), d ? Math.round(d[0] * 1000) : 0, d ? Math.round(d[1] * 1000) : 0, d ? Math.round(d[2] * 1000) : 0, Math.round(beam), strobe && v0.s > 0 && has.has('shut') ? Math.round(v0.s * 100) : 0];
  if (l.length > 1) for (const p of l) { const v = at(p), i = clamp(v.i * gain); out.push(...show(v).map(x => Math.round(x * i * 255))); }
  return out;
}
module.exports = { clamp, lerp, ease, rgb, turn, dir, moves, FX, rest, read, mix, steps, spots, effects, write };
