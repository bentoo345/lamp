// One-off copy of data saved under the app's old name (Gideon, up to v0.5.5) to LAMP.
// The old files are left untouched as a backup. The database is copied last, so an
// interrupted copy is simply repeated at the next start.
const fs = require('fs'), path = require('path');

module.exports = (oldDir, newDir) => {
  const db = path.join(newDir, 'lamp.db'), oldDb = path.join(oldDir, 'gideon.db');
  if (fs.existsSync(db) || !fs.existsSync(oldDb)) return false;
  fs.mkdirSync(newDir, { recursive: true });
  const copy = (from, to) => {
    const a = path.join(oldDir, from), b = path.join(newDir, to);
    if (a !== b && fs.existsSync(a)) fs.cpSync(a, b, { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
  };
  copy('gideon-media', 'lamp-media');
  copy('gideon-fonts', 'lamp-fonts');
  copy('Local Storage', 'Local Storage');   // service list, column widths and other window settings
  copy('gideon.db-wal', 'lamp.db-wal');
  copy('gideon.db-journal', 'lamp.db-journal');
  fs.copyFileSync(oldDb, db + '.tmp');
  fs.renameSync(db + '.tmp', db);
  return true;
};
