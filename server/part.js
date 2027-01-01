// The process that one part of LAMP works in (parts.js starts it). The part's file gives a function: ({ state, tell, say, file }) => ({ do(what) {}, live(what) {} }).
// say(message): to its own windows, and kept by nobody. file: where it may keep its things. live: what LAMP shows now.
// state: what it last told, also from before it was started again. tell(state): what everybody should see now.
const file = process.argv[2]; let part = null;
process.on('disconnect', () => process.exit(0));   // LAMP has gone
process.on('message', m => {
  if (!part) { part = require(file)({ state: m.state, tell: state => process.connected && process.send({ state }), say: say => process.connected && process.send({ say }), file: m.file || '' }); process.send({ up: true }); return; }
  if (m.do) part.do(m.do); if (m.live && part.live) part.live(m.live);
});
