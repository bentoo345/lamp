const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');
const { start } = require('./server');
let win, out, port;

// Cmd/Ctrl+R or F5 reloads the window; a crashed renderer reloads itself
const recover = w => {
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'Escape' && w.isFullScreen()) w.setFullScreen(false);   // Esc leaves full screen (the page still gets the key)
    if (i.type === 'keyDown' && ((i.key.toLowerCase() === 'r' && (i.control || i.meta)) || i.key === 'F5')) { e.preventDefault(); w.webContents.reload(); }
  });
  w.webContents.on('render-process-gone', () => setTimeout(() => !w.isDestroyed() && w.webContents.reload(), 500));
};

app.whenReady().then(async () => {
  port = await start(path.join(app.getPath('userData'), 'gideon.db'));
  win = new BrowserWindow({
    width: 1400, height: 860, minWidth: 1180, minHeight: 640, title: 'Gideon', backgroundColor: '#14161a',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  win.setMenuBarVisibility(false);
  recover(win);
  win.loadURL(`http://127.0.0.1:${port}/operator.html`);
  win.on('closed', () => app.quit());
});

ipcMain.handle('toggle-output', () => {
  if (out) { out.close(); out = null; return false; }
  const ds = screen.getAllDisplays(), ext = ds.find(d => d.id !== screen.getPrimaryDisplay().id);
  const webPreferences = { autoplayPolicy: 'no-user-gesture-required' };
  out = new BrowserWindow(ext
    ? { ...ext.bounds, frame: false, hasShadow: false, backgroundColor: '#000', alwaysOnTop: true, skipTaskbar: true, webPreferences }
    : { width: 960, height: 540, title: 'Gideon Output', backgroundColor: '#000', webPreferences });
  if (ext) out.setAlwaysOnTop(true, 'screen-saver');
  out.setMenuBarVisibility(false);
  recover(out);
  out.loadURL(`http://127.0.0.1:${port}/output.html`);
  out.on('closed', () => { out = null; });
  return true;
});

// Desktop mode: hide the output window so the wallpaper shows on the projector display
ipcMain.handle('set-desktop', (e, hidden) => {
  if (!out) return false;
  if (hidden) out.hide(); else out.showInactive();
  return !!hidden;
});
app.on('window-all-closed', () => app.quit());
