'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['tp:state', 'tp:ctl', 'tp:auto', 'tp:script', 'tp:pin', 'tp:open']);
contextBridge.exposeInMainWorld('tpanel', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  onState: cb => ipcRenderer.on('tp:state', (_e, s) => cb(s))
});
