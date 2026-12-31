// The process that one part of LAMP works in (parts.js starts it). The part's file gives a function: ({ state, tell }) => ({ do(what) {} }).
// state: what it last told, also from before it was started again. tell(state): what everybody should see now.
const file = process.argv[2]; let part = null;
process.on('disconnect', () => process.exit(0));   // LAMP has gone
process.on('message', m => {
  if (!part) { part = require(file)({ state: m.state, tell: state => process.connected && process.send({ state }) }); process.send({ up: true }); return; }
  if (m.do) part.do(m.do);
});
