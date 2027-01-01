// The first set of looks, made from the lights that are there. They follow the rig until somebody changes one; from then on that one is left alone.
const LOOKS = [
  ['walk', 'Walk-in', '#e0a63a', 4], ['verse', 'Verse', '#3f6bff', 2.5], ['chorus', 'Chorus', '#c04dff', 1.2], ['bridge', 'Bridge', '#ff6a3d', 2], ['prayer', 'Prayer', '#2f8fb8', 5], ['speak', 'Preaching', '#fff1da', 3], ['video', 'Video', '#5b6472', 2],
  ['waves', 'Slow waves', '#49b8c9', .8, 'layer'], ['sweep', 'Sweep', '#8f7bff', .8, 'layer'], ['rainbow', 'Colours', '#ff8fc7', .8, 'layer'], ['hit', 'Big hit', '#ffffff', .1, 'flash']];
// what a part of the service gets, until it is given something else
const KINDS = { intro: 'verse', verse: 'verse', pre: 'verse', chorus: 'chorus', bridge: 'bridge', inst: 'chorus', end: 'prayer', other: 'verse', slides: 'speak', bible: 'speak', media: 'video', timer: 'walk' };
const role = f => f.fog ? 'fog' : f.house ? 'house' : f.kind === 'mover' ? 'mover' : f.kind === 'blinder' || f.kind === 'strobe' ? 'blinder' : f.at[2] > 1 && !f.stand ? 'front' : 'back';   // front: hangs over the hall and lights the faces
const WARM = '#ffd9a8', WHITE = '#fff4e2';
function make(rig) {
  const v = Object.fromEntries(LOOKS.map(([id]) => [id, {}])), l = rig.filter(f => !f.fog && !f.house), of = r => l.filter(f => role(f) === r), put = (look, list, x) => list.forEach((f, i) => { v[look][f.id] = typeof x === 'function' ? x(f, i, list.length) : { ...x }; });
  const front = of('front'), back = of('back'), mover = of('mover'), blind = of('blinder'), faces = front.length ? front : back, two = (a, b) => (i, n) => i % 2 ? b : a, side = f => f.at[0] < 0 ? -1 : 1;
  const heads = (x, y, z) => f => [f.at[0] * x, y, z + f.at[2] * 0];
  const set = (id, fr, bk, mv, bl = 0) => { put(id, front, fr); put(id, back, bk); put(id, mover, mv); put(id, blind, { i: bl, c: WARM }); };
  set('walk', { i: .35, c: WARM }, (f, i) => ({ i: .7, c: two('#ff9a2e', '#2f6bff')(i) }), f => ({ i: .5, c: '#ff9a2e', aim: heads(.8, 0, -2)(f), z: .7 }), .15);
  set('verse', { i: .6, c: WARM }, { i: .8, c: '#2440ff' }, f => ({ i: .45, c: '#3f8bff', aim: heads(.7, 0, -1.5)(f), z: .4 }));
  set('chorus', { i: .85, c: WHITE }, (f, i) => ({ i: 1, c: two('#b02bff', '#ff2f9a')(i) }), f => ({ i: 1, c: '#d9a4ff', aim: [f.at[0] * 1.5, 3.2, 7], z: .15 }), .35);
  set('bridge', { i: .55, c: WARM }, (f, i) => ({ i: 1, c: two('#ff3a1f', '#ff8a1f')(i) }), f => ({ i: .9, c: '#ffb45a', aim: [side(f) * 1.2 - f.at[0] * .3, 2.6, 6], z: .2 }), .2);
  set('prayer', { i: .25, c: WARM }, { i: .45, c: '#1f5f8f' }, f => ({ i: .25, c: '#5fb0ff', aim: heads(.5, 0, -1)(f), z: .8 }));
  set('speak', { i: 1, c: WHITE }, { i: .3, c: '#2f5fa8' }, f => ({ i: 0, c: WHITE, aim: [0, 1.6, -1.2] }));
  set('video', { i: .1, c: WARM }, { i: .15, c: '#22305f' }, f => ({ i: 0, c: WHITE, aim: heads(.8, 0, -2)(f) }));
  if (!front.length && !back.length) for (const id of ['speak']) put(id, mover, { i: 1, c: WHITE, aim: [0, 1.6, -1.2], z: .8 });
  put('hit', [...blind, ...(blind.length ? [] : faces)], { i: 1, c: WHITE });
  const fx = { waves: [{ k: 'wave', sp: 8, amt: .7, who: back.map(f => f.id) }], sweep: mover.length ? [{ k: 'sweep', sp: 8, amt: .6, who: mover.map(f => f.id) }] : [{ k: 'chase', sp: 8, amt: .8, who: back.map(f => f.id) }], rainbow: [{ k: 'rainbow', sp: 8, amt: 1, who: [...back, ...mover].map(f => f.id) }] };
  return LOOKS.map(([id, name, col, fade, kind = 'scene']) => ({ id, name, col, fade, kind, auto: true, v: v[id], fx: fx[id] || [] }));
}
// a small church, to try LAMP's lights without any
const EXAMPLE = [['plain/rgbw', '5ch, dimmer first', 'Front', 4, 'front'], ['cameo/flat-pro-18', '', 'Back', 6, 'back'], ['cameo/auro-spot-300', '15ch', 'Head', 4, 'back'], ['plain/bar', '', 'Bar', 2, 'floor'], ['plain/white', '3ch, dimmer first', 'Blinder', 2, 'back'], ['plain/haze', '', 'Hazer', 1, 'floor']];
module.exports = { make, KINDS, EXAMPLE, role };
