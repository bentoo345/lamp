const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');
const { start } = require('./server');
let win, out, port;

app.whenReady().then(async () => {
  port = await start(path.join(app.getPath('userData'), 'gideon.db'));
  win = new BrowserWindow({
    width: 1360, height: 840, title: 'Gideon', backgroundColor: '#14161a',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  win.setMenuBarVisibility(false);
  win.loadURL(`http://127.0.0.1:${port}/operator.html`);
  win.on('closed', () => app.quit());
});

ipcMain.handle('toggle-output', () => {
  if (out) { out.close(); out = null; return false; }
  const ds = screen.getAllDisplays(), primary = screen.getPrimaryDisplay();
  const ext = ds.find(d => d.id !== primary.id);
  out = new BrowserWindow(ext
    ? { x: ext.bounds.x, y: ext.bounds.y, width: ext.bounds.width, height: ext.bounds.height, fullscreen: true, frame: false, backgroundColor: '#000' }
    : { width: 960, height: 540, title: 'Gideon Output', backgroundColor: '#000' });
  out.setMenuBarVisibility(false);
  out.loadURL(`http://127.0.0.1:${port}/output.html`);
  out.on('closed', () => { out = null; });
  return true;
});
ipcMain.handle('toggle-desktop', () => {
  if (!out) return false;
  if (out.isVisible()) { out.hide(); return true; }
  out.show(); return false;
});
app.on('window-all-closed', () => app.quit());
