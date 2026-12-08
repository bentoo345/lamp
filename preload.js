const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lamp', {
  toggleOutput: () => ipcRenderer.invoke('toggle-output'),
  setDesktop: hidden => ipcRenderer.invoke('set-desktop', hidden)
});
