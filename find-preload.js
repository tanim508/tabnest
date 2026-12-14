'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('find', {
  run: (text, forward, again) => ipcRenderer.invoke('find:run', String(text || '').slice(0, 200), !!forward, !!again),
  close: () => ipcRenderer.send('find:close')
});
