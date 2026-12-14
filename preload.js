'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// Only these channels can be called from the app UI. Anything else is rejected.
const INVOKE = new Set([
  'state:get', 'app:ready', 'mode:set', 'ui:overlay', 'ui:metrics',
  'profile:save', 'profile:select', 'profile:delete',
  'tab:new', 'app:open', 'apps:closeAll', 'suggest', 'tab:close', 'tab:select', 'tab:go', 'tab:device', 'nav',
  'history:list', 'clear', 'clear:site', 'settings:set',
  'update:check', 'update:install', 'update:open',
  'play:add', 'play:remove', 'play:clear', 'play:layout', 'play:ctl', 'play:mobile', 'play:focus', 'play:go', 'play:nav', 'play:ua', 'app:show', 'app:ctl', 'panel:open', 'link:list', 'link:add', 'link:login', 'link:logout', 'email:list', 'email:add', 'email:login', 'email:pass', 'email:account', 'email:remove',
  'ext:add', 'ext:remove',
  'ua:generate', 'ualib:get', 'ualib:give', 'link:import', 'net:warm', 'ualib:add', 'ualib:del', 'ualib:update', 'ua:update', 'app:save', 'app:remove', 'bookmark:toggle', 'bookmark:remove', 'downloads:list', 'downloads:show',
  'vpn:save', 'vpn:remove', 'vpn:connect', 'vpn:check', 'lock:now', 'lock:unlock', 'lock:set',
  'proxy:test', 'proxy:parse', 'history:remove', 'trash:list', 'trash:restore', 'trash:purge', 'data:binAll', 'mac:list', 'mac:random', 'mac:set'
]);
const ON = new Set(['state', 'focus-url']);
// NOTE: exposed as "tabnest" (not "api"): a page script that declares `const api`
// would otherwise clash with the exposed name and stop the whole UI from starting.
contextBridge.exposeInMainWorld('tabnest', {
  invoke: (ch, ...a) => INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  on: (ch, cb) => { if (ON.has(ch)) ipcRenderer.on(ch, (_e, ...a) => cb(...a)); }
});
