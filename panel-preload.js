'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['cp:state', 'cp:ctl', 'cp:auto', 'cp:script', 'cp:pin', 'cp:limit', 'cp:awake', 'cp:mobile', 'cp:focus', 'cp:links', 'cp:forget', 'cp:swing', 'cp:login']);
contextBridge.exposeInMainWorld('panel', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  onState: cb => ipcRenderer.on('cp:state', (_e, s) => cb(s))
});
