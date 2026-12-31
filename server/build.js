// Which build of LAMP's pages this is: a short mark that changes when any page, script or style does (v3.6). Pages carry it (pages.js) and hear it with what is live, so one that stayed open on an iPad since an older LAMP opens itself again
const fs = require('fs'), path = require('path'), PUB = path.join(__dirname, '../public'), h = require('crypto').createHash('sha1');
const look = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'deckcraft') look(f); } else if (/\.(js|css|html|json)$/.test(e.name)) h.update(e.name).update(fs.readFileSync(f)); } };
look(PUB); module.exports = h.digest('hex').slice(0, 10);
