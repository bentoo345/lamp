// Live subtitles (v2.15.1): the words heard by listen.js, sent to the added screens as they are spoken. Nothing is kept. Which screens show them, and how, is up to screen.html.
const { written } = require('../public/commands');   // "John 316" is John 3:16
module.exports = ({ live, send, wait = 6000 }) => {
  let done = [], part = '', t = 0, was = '[]';
  const put = l => { const k = JSON.stringify(l); if (k !== was) { was = k; send({ type: 'sub', l }, c => !!c.screen); } };
  const clear = () => { clearTimeout(t); done = []; part = ''; put([]); };
  const singing = () => !!live.state.song && !live.state.clear;   // a song has its own words. After Clear somebody may be praying
  function hear(m, on) {
    if (m.state) return on ? undefined : clear(); if (m.t === undefined || !on) return; if (singing()) return clear();
    const x = written(String(m.t).replace(/\s+/g, ' ').replace(/\.,/g, ',')).trim().slice(-600); if (m.f) { if (x) done = [...done, x].slice(-2); part = ''; } else part = x;
    clearTimeout(t); t = setTimeout(clear, wait); t.unref(); put([...done, part].filter(Boolean));   // gone a moment after the last word
  }
  return { hear, clear };
};
