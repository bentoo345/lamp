// Started by the desktop app: node desktop.js <data folder>
const path = require('path'), fs = require('fs'), shell = require('./shell');
process.on('unhandledRejection', e => console.error('LAMP carried on after:', e));   // one failed job must not end a service
const tell = (cmd, arg) => console.log('@@' + JSON.stringify({ cmd, arg }));
shell.listen();
(async () => {
  fs.mkdirSync(process.argv[2], { recursive: true });
  tell('ready', await require('../server/index.js').start(path.join(process.argv[2], 'lamp.db')));
})().catch(e => tell('fail', e.message));
