const { app, BrowserWindow, screen, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { start } = require('./server');
let win, out, port;

// Only one LAMP at a time: a second copy would fight over the library and the port
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } });

// Cmd/Ctrl+R or F5 reloads the window; a crashed renderer reloads itself
const recover = w => {
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'Escape' && w.isFullScreen()) w.setFullScreen(false);   // Esc leaves full screen (the page still gets the key)
    if (i.type === 'keyDown' && ((i.key.toLowerCase() === 'r' && (i.control || i.meta)) || i.key === 'F5')) { e.preventDefault(); w.webContents.reload(); }
  });
  w.webContents.on('render-process-gone', () => setTimeout(() => !w.isDestroyed() && w.webContents.reload(), 500));
};

app.whenReady().then(async () => {
  try { port = await start(path.join(app.getPath('userData'), 'lamp.db')); }
  catch (e) { dialog.showErrorBox('LAMP could not start', 'Your library has not been changed.\n\n' + e.message); return app.exit(1); }
  win = new BrowserWindow({
    width: 1400, height: 860, minWidth: 1180, minHeight: 640, title: 'LAMP', backgroundColor: '#14161a',
    acceptFirstMouse: true,   // the first click on the window is a click, not just "bring the window forward"
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }   // the Screens preview keeps updating even when the window is covered
  });
  // Links to other websites (Google sign-in, Drive) open in the normal browser, where passkeys and saved logins work
  win.webContents.setWindowOpenHandler(({ url }) => /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) ? { action: 'allow' } : (shell.openExternal(url), { action: 'deny' }));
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
  if (ext) process.platform === 'darwin' ? out.setSimpleFullScreen(true) : out.setFullScreen(true);   // cover the whole display, menu bar area included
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
// Added screens open as their own windows; on a spare display (not the main or projector one) they fill it
const extra = new Map();
ipcMain.handle('toggle-screen', (e, id) => {
  id = String(id).replace(/[^\w-]/g, '');
  if (extra.has(id)) { extra.get(id).close(); extra.delete(id); return false; }
  const main = screen.getPrimaryDisplay().id, used = [out, ...extra.values()].filter(Boolean).map(w => screen.getDisplayMatching(w.getBounds()).id);
  const spare = screen.getAllDisplays().find(d => d.id !== main && !used.includes(d.id));
  const w = new BrowserWindow({ ...(spare ? spare.bounds : { width: 960, height: 540 }), title: 'LAMP screen', backgroundColor: '#000', webPreferences: { autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  w.setMenuBarVisibility(false);
  recover(w);
  w.loadURL(`http://127.0.0.1:${port}/screen.html?id=${id}`);
  if (spare) process.platform === 'darwin' ? w.setSimpleFullScreen(true) : w.setFullScreen(true);
  w.webContents.on('before-input-event', (ev, i) => { if (i.type === 'keyDown' && i.key === 'Escape' && w.isSimpleFullScreen()) w.setSimpleFullScreen(false); });
  extra.set(id, w);
  w.on('closed', () => { if (extra.get(id) === w) extra.delete(id); if (!extra.has(id) && win && !win.isDestroyed()) win.webContents.send('screen-closed', id); });
  return true;
});
ipcMain.handle('close-screen', (e, id) => { const w = extra.get(String(id)); if (w) w.close(); });
ipcMain.handle('open-screens', () => [...extra.keys()]);
// Settings > Network: open macOS Sharing settings (Internet Sharing lives there); LAMP never changes the Mac's network itself
ipcMain.handle('open-sharing', async () => { if (process.platform === 'win32') return shell.openExternal('ms-settings:network-mobilehotspot'); if (process.platform !== 'darwin') return; try { await shell.openExternal('x-apple.systempreferences:com.apple.Sharing-Settings.extension'); } catch { try { await shell.openExternal('x-apple.systempreferences:com.apple.preferences.sharing'); } catch {} } });
app.on('window-all-closed', () => app.quit());
