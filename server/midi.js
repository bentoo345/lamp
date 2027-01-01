// What MIDI does: a pad, pedal or key learnt for an action, and the chords played on a keyboard called out to every musician (midi.js brings the notes)
const { C } = require('../lib/pdf'), midi = require('../lib/midi');
// the chord held down: the best of the usual shapes, the lowest note counting most. pcs: 0 = C
const SHAPES = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['dim', [0, 3, 6]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]], ['maj7', [0, 4, 7, 11]]];
const S = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], F = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
function chordOf(notes, key) {
  const low = Math.min(...notes) % 12, pcs = [...new Set(notes.map(n => n % 12))]; if (pcs.length < 3) return '';
  let best = null, top = -1;
  for (const r of pcs) for (const [q, shape] of SHAPES) if (shape.every(x => pcs.includes((r + x) % 12)) && (!q.startsWith('sus') || pcs.length === 3)) { const s = shape.length * 10 - (pcs.length - shape.length) * 3 + (r === low ? 15 : 0) - (q.startsWith('sus') ? 2 : 0); if (s > top) { top = s; best = [r, q]; } }
  const N = C.useFlat(key, 0) ? F : S; return best ? N[best[0]] + best[1] + (best[0] === low ? '' : '/' + N[low]) : '';
}
const ACTIONS = [['next', 'Next slide'], ['prev', 'Previous slide'], ['again', 'This section again'], ['verse', 'Verse'], ['pre', 'Pre-Chorus'], ['chorus', 'Chorus'], ['bridge', 'Bridge'], ['black', 'Black'], ['talk', 'Voice command'], ['follow', 'Follow my keyboard'], ['chart', 'Back to the chart'], ['loop', 'Loop this section'], ['countin', 'Count in']];

module.exports = ({ db, live, md, voice, tell }) => {
  const cfg = () => ({ on: false, map: {}, ...db.setGet('midi', {}) }), st = live.state, held = new Set(), was = {}; let conf = cfg(), learn = '', timer = 0, looks = () => [], press = () => {};
  const status = () => ({ can: midi.can, on: conf.on, devices: midi.devices(), map: conf.map, learn, actions: [...ACTIONS, ...looks()] });
  const news = () => { tell({ type: 'midi', ...status() }); live.setKeys(midi.devices().length); };
  const key = () => { const s = st.song; return s && (s.key || C.guessKey(s.body)) || (st.call && st.call.key) || 'C'; };
  function act(id) {
    if (id.startsWith('look:')) return press(id);   // the lights
    if (['next', 'prev'].includes(id)) md.step({ d: id === 'next' ? 1 : -1 }); else if (id === 'again') md.again(); else if (id === 'chart') live.call(null); else if (id === 'loop') md.loop({ on: !st.loop }); else if (id === 'countin') md.countin();
    else if (id === 'black') live.go({ blank: !st.blank }); else if (id === 'talk') voice().talk({ on: true, tap: true, later: true }); else if (id === 'follow') live.follow(!st.follow); else md.section({ kind: id, now: true });
  }
  function hear(m) {
    if (m.devices) { held.clear(); return news(); } if (!m.k || !conf.on) return;
    const id = m.k + m.n + '/' + m.ch, down = m.v >= (m.k === 'c' ? 64 : 1), edge = m.k === 'p' || (down && !was[id]); was[id] = down;
    if (edge && learn) { for (const k of Object.keys(conf.map)) if (conf.map[k] === learn) delete conf.map[k]; conf.map[id] = learn; learn = ''; db.setSet('midi', conf); return news(); }
    if (conf.map[id]) return void (edge && act(conf.map[id]));
    if (m.k !== 'n') return; if (!down) return void held.delete(m.n); held.add(m.n); if (!st.follow) return;
    clearTimeout(timer); timer = setTimeout(() => { if (!st.follow) return; const k = key(), c = held.size > 2 && chordOf([...held], k); if (c && (!st.call || st.call.row || st.call.list[0] !== c)) live.call({ key: k, list: [c], row: false }); }, 70);   // once the fingers have landed
  }
  function set(b) {
    if ('on' in b) { conf.on = !!b.on; learn = ''; held.clear(); if (conf.on) midi.start(hear); else { midi.stop(); live.follow(false); } }
    if ('learn' in b) learn = conf.on && [...ACTIONS, ...looks()].some(a => a[0] === b.learn) ? b.learn : '';
    if (b.forget) { for (const k of Object.keys(conf.map)) if (conf.map[k] === b.forget) delete conf.map[k]; learn = ''; }
    db.setSet('midi', conf); news(); return status();
  }
  if (conf.on) midi.start(hear);
  return { status, set, hear, chordOf, more: (l, f) => { looks = l; press = f; } };
};
module.exports.chordOf = chordOf;
