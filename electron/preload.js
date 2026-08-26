const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronDesktop', {
  isDesktop: true,
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  sendNotification: (title, body) => ipcRenderer.send('app:notify', { title, body }),
  notionApi: (args) => ipcRenderer.invoke('notion:api', args),
});
