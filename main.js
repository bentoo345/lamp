const { app, BrowserWindow, screen, ipcMain, dialog } = require('electron');
const path = require('path');
const { start } = require('./server');
let win, out, port;

// Bring across songs and media from the old app name before anything opens the data folder
try { require('./migrate')(path.join(app.getPath('appData'), 'gideon'), app.getPath('userData')); }
catch (e) {
  dialog.showErrorBox('LAMP could not copy your library', 'Your old data is unchanged. Close any other copy of the app and try again.\n\n' + e.message);
  process.exit(1);
}

// Cmd/Ctrl+R or F5 reloads the window; a crashed renderer reloads itself
const recover = w => {
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'Escape' && w.isFullScreen()) w.setFullScreen(false);   // Esc leaves full screen (the page still gets the key)
    if (i.type === 'keyDown' && ((i.key.toLowerCase() === 'r' && (i.control || i.meta)) || i.key === 'F5')) { e.preventDefault(); w.webContents.reload(); }
  });
  w.webContents.on('render-process-gone', () => setTimeout(() => !w.isDestroyed() && w.webContents.reload(), 500));
};

app.whenReady().then(async () => {
  port = await start(path.join(app.getPath('userData'), 'lamp.db'));
  win = new BrowserWindow({
    width: 1400, height: 860, minWidth: 1180, minHeight: 640, title: 'LAMP', backgroundColor: '#14161a',
    acceptFirstMouse: true,   // the first click on the window is a click, not just "bring the window forward"
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }   // the Screens preview keeps updating even when the window is covered
  });
  win.setMenuBarVisibility(false);
  recover(win);
  win.loadURL(`http://127.0.0.1:${port}/operator.html`);
  win.on('closed', () => app.quit());
});

ipcMain.handle('toggle-output', () => {
  if (out) { out.close(); out = null; return false; }
  const ds = screen.getAllDisplays(), ext = ds.find(d => d.id !== screen.getPrimaryDisplay().id);
  const webPreferences = { autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false };
  out = new BrowserWindow(ext
    ? { ...ext.bounds, frame: false, hasShadow: false, backgroundColor: '#000', alwaysOnTop: true, skipTaskbar: true, webPreferences }
    : { width: 960, height: 540, title: 'LAMP Output', backgroundColor: '#000', webPreferences });
  if (ext) out.setAlwaysOnTop(true, 'screen-saver');
  out.setMenuBarVisibility(false);
  recover(out);
  out.loadURL(`http://127.0.0.1:${port}/output.html`);
  if (ext && process.platform === 'darwin') out.setSimpleFullScreen(true);   // cover the whole display, menu bar area included
  const me = out;
  out.on('closed', () => { if (out === me) out = null; if (!out && win && !win.isDestroyed()) win.webContents.send('output-closed'); });
  return true;
});

// Desktop mode: hide the output window so the wallpaper shows on the projector display
ipcMain.handle('set-desktop', (e, hidden) => {
  if (!out) return false;
  if (hidden) out.hide(); else out.showInactive();
  return !!hidden;
});
app.on('window-all-closed', () => app.quit());
