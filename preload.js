const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lamp', {
  onOutputClosed: fn => ipcRenderer.on('output-closed', () => fn()),
  toggleScreen: id => ipcRenderer.invoke('toggle-screen', id),
  closeScreen: id => ipcRenderer.invoke('close-screen', id),
  openScreens: () => ipcRenderer.invoke('open-screens'),
  onScreenClosed: fn => ipcRenderer.on('screen-closed', (e, id) => fn(id)),
  openSharing: () => ipcRenderer.invoke('open-sharing'),
  toggleOutput: () => ipcRenderer.invoke('toggle-output'),
  setDesktop: hidden => ipcRenderer.invoke('set-desktop', hidden)
});
