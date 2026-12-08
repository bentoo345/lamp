const path = require('path'), os = require('os'), { exec } = require('child_process');
const { start } = require('./server');
require('./migrate')(os.homedir(), os.homedir());
start(path.join(os.homedir(), 'lamp.db')).then(p => {
  const u = `http://127.0.0.1:${p}/operator.html`;
  console.log('LAMP is running. Open ' + u + '\nPress Ctrl+C to stop.');
  exec('open ' + u);
}).catch(e => { console.error(e); process.exit(1); });
