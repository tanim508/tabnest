'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['state:get','app:ready','profile:create','profile:select','profile:rename','profile:ua','profile:delete','tab:new','tab:close','tab:select','tab:go','nav','history:list','clear','settings:set','ui:overlay','app:install-update','player:add','player:remove','player:play','ext:add','ext:remove','tab:device']);
const ON = new Set(['state','focus-url']);
contextBridge.exposeInMainWorld('api', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  on: (ch, cb) => { if (ON.has(ch)) ipcRenderer.on(ch, (_e, ...a) => cb(...a)); }
});
