const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('gideon', {
  toggleOutput: () => ipcRenderer.invoke('toggle-output'),
  setDesktop: hidden => ipcRenderer.invoke('set-desktop', hidden)
});
