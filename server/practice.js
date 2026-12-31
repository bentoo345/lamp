// Practice (v3.4): a window that practises has a "what is live" of its own, which nobody else is told about. The real one, the screens and the phones stay as they are.
// It reads the same library, but writes nothing: no song counts as sung, and the metronome is not remembered.
const makeLive = require('./live');
module.exports = ({ db, fonts, tell }) => {
  let metro = false;
  const quiet = Object.assign(Object.create(db), { play() {}, setSet(k, v) { if (k === 'metroOn') metro = v; }, setGet: (k, d) => k === 'metroOn' ? metro : db.setGet(k, d) });
  return makeLive({ db: quiet, fonts, send: m => { if (m.type === 'state') tell({ ...m, practice: true }); } });
};
