'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['cp:state', 'cp:ctl', 'cp:auto', 'cp:pin']);
contextBridge.exposeInMainWorld('panel', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  onState: cb => ipcRenderer.on('cp:state', (_e, s) => cb(s))
});
