'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['tw:state', 'tw:go', 'tw:nav', 'tw:home', 'tw:mute', 'tw:pin', 'tw:zoom', 'tw:close', 'tw:device']);
const ON = new Set(['tw:state', 'tw:focus-url']);
contextBridge.exposeInMainWorld('tabwin', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  on: (ch, cb) => { if (ON.has(ch)) ipcRenderer.on(ch, (_e, ...a) => cb(...a)); }
});
