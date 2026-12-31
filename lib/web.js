const path = require('path'), os = require('os');
process.on('unhandledRejection', e => console.error('LAMP carried on after:', e));   // one failed job must not end a service
const { start } = require('../server/index.js');
start(path.join(os.homedir(), 'lamp.db')).then(p => {
  const u = `http://127.0.0.1:${p}/operator.html`;
  console.log('LAMP is running. Open ' + u + '\nPress Ctrl+C to stop.');
  require('./platform')(u);
}).catch(e => { console.error(e); process.exit(1); });
