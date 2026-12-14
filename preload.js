const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lamp', {
  onOutputClosed: fn => ipcRenderer.on('output-closed', () => fn()),
  toggleOutput: () => ipcRenderer.invoke('toggle-output'),
  setDesktop: hidden => ipcRenderer.invoke('set-desktop', hidden)
});
