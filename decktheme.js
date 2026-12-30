// The slide editor in LAMP's colours. The editor carries its theme as a piece of JSON inside its .wasm file; as the file is served,
// that piece is replaced by one of the same length made from the chosen colour scheme (public/theme.js). Files on disk stay as downloaded.
const fs = require('fs');
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, pc, b) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * pc / 100 + y[i] * (1 - pc / 100))); };
const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
// "f9f0f1-fffafb-…": background, panel, border, text, muted text and accent, for light and then for dark
const read = s => { const l = String(s || '').toLowerCase().split('-'); return l.length === 12 && l.every(x => /^[0-9a-f]{6}$/.test(x)) ? [l.slice(0, 6), l.slice(6)].map(x => x.map(h => '#' + h)) : null; };
function side([bg, p, b, t, m, a], dark) {
  const on = ['#ffffff', '#14161a', bg].sort((x, y) => contrast(y, a) - contrast(x, a))[0];
  return { 'accent.solid': a, 'accent.text': a, 'accent.soft': mix(a, 22, p), 'text.on_accent': on, 'line.border': b, 'line.divider': b, 'line.control_edge': mix(t, 40, p),
    'state.hover': mix(t, 7, p), 'state.pressed': mix(t, 15, p), 'state.selected': mix(a, 16, p), 'surface.background': bg, 'surface.canvas': bg, 'surface.chrome': bg, 'surface.panel': p,
    'surface.raised': dark ? mix(t, 5, p) : p, 'surface.sunken': dark ? bg : mix('#ffffff', 60, p), 'text.normal': t, 'text.muted': mix(t, 65, m), 'text.faint': m,
    'caption.close_hover': '#c42b1c', 'caption.close_text': '#ffffff', 'line.knob_edge': dark ? '#282828' : b };
}
const theme = ([light, dark]) => ({ schema: 'craft-design-theme', schema_version: 1, id: 'craft.artcraft', name: 'LAMP', version: 1, variants: 'both', contrast_intent: 'standard',
  seeds: { accent: dark[5], neutral: dark[1], status: { bad: '#ff8080', good: '#85dc6a', info: dark[5], warn: '#e8b046' } }, shape: null, light: side(light), dark: side(dark, true), high_contrast: { dark: { 'surface.raised': mix(dark[3], 5, dark[1]) } },
  apps: { deckcraft: { controls: 'distinct' } } });
const spots = new Map();   // file -> where its theme is
function spot(file) {
  if (!spots.has(file)) { const b = fs.readFileSync(file), id = b.indexOf('"id": "craft.artcraft"'), from = id < 0 ? -1 : b.lastIndexOf('{', id), to = b.indexOf('\n}\n', id); spots.set(file, from > 0 && to > 0 && to - from < 20000 ? { from, len: to + 2 - from, size: b.length } : null); }
  return spots.get(file);
}
// the .wasm in LAMP's colours: { from, bytes, size }; nothing if this version of the editor keeps its theme elsewhere (it is then served as it is)
function patch(file, look) {
  const c = read(look), at = c && spot(file); if (!at) return null;
  const j = Buffer.from(JSON.stringify(theme(c))); return j.length > at.len ? null : { from: at.from, size: at.size, bytes: Buffer.concat([j, Buffer.alloc(at.len - j.length, ' ')]) };
}
// Packed inside the app the .wasm is compressed (80 MB -> 18), and scripts/prepare.js has written down where the theme is, in a .json beside it.
// stream(file, look) gives it as it was, in LAMP's colours: { size, pipe(res) }
const zip = f => fs.existsSync(f + '.br') && !fs.existsSync(f) ? f + '.br' : '';
function pack(file) {
  const z = require('zlib'), K = z.constants, b = fs.readFileSync(file), at = spot(file); spots.delete(file);
  fs.writeFileSync(file + '.br', z.brotliCompressSync(b, { params: { [K.BROTLI_PARAM_QUALITY]: 6, [K.BROTLI_PARAM_LGWIN]: 24, [K.BROTLI_PARAM_SIZE_HINT]: b.length } }));
  if (!z.brotliDecompressSync(fs.readFileSync(file + '.br')).equals(b)) throw new Error('The slide editor could not be compressed'); fs.writeFileSync(file + '.json', JSON.stringify({ size: b.length, spot: at })); fs.rmSync(file);
}
function unpack(file, look) {
  const o = JSON.parse(fs.readFileSync(file + '.json', 'utf8')); if (o.spot) spots.set(file, o.spot); const t = look && patch(file, look); let at = 0;
  const fix = new (require('stream').Transform)({ transform(b, e, ok) {
    if (t && at < t.from + t.bytes.length && at + b.length > t.from) { b = Buffer.from(b); const a = Math.max(0, t.from - at); t.bytes.copy(b, a, Math.max(0, at - t.from)); } at += b.length; ok(null, b); } });
  return { size: o.size, pipe: res => { const bad = () => res.destroy(); fs.createReadStream(zip(file)).on('error', bad).pipe(require('zlib').createBrotliDecompress()).on('error', bad).pipe(fix).pipe(res); } };
}
// the editor's page: asks for that .wasm, and waits on LAMP's background
function page(html, look) {
  const c = read(look); if (!c) return html;
  const [l, d] = c, q = c.flat().map(x => x.slice(1)).join('-');
  return html.replace(/<link rel="preload"[^>]*_bg\.wasm"[^>]*>/, '').replace(/(module_or_path: '[^']*_bg\.wasm)'/, `$1?look=${q}'`).replace(/Loading DeckCraft/, 'Loading')
    .replace('</head>', `<style>html,body{background:${l[0]}!important}#deckcraft_loading{color:${l[4]}!important}html.dark,html.dark body{background:${d[0]}!important}html.dark #deckcraft_loading{color:${d[4]}!important}</style><script>if(/[?&]dark/.test(location.search))document.documentElement.className='dark'</script></head>`);
}
module.exports = { zip, pack, unpack, read, theme, patch, page, contrast };
