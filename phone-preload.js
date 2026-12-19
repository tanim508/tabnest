'use strict';
// Preload of the phone screen page: it can only show the phone's screen and send touch / key input to it.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tnPhone', {
  start: (avd, url, pkg, via) => ipcRenderer.invoke('phoneview:start', String(avd || ''), String(url || ''), String(pkg || ''), String(via || '')),
  frame: id => ipcRenderer.invoke('phoneview:frame', String(id || '')),
  store: id => ipcRenderer.invoke('phoneview:store', String(id || '')),
  get: (id, pkg) => ipcRenderer.invoke('phoneview:get', String(id || ''), String(pkg || '')),
  launch: (id, pkg) => ipcRenderer.invoke('phoneview:launch', String(id || ''), String(pkg || '')),
  storeWeb: id => ipcRenderer.invoke('phoneview:storeweb', String(id || '')),
  status: () => ipcRenderer.invoke('phoneview:status'),
  apps: () => ipcRenderer.invoke('phoneview:apps'),
  clones: () => ipcRenderer.invoke('phoneview:clones'),
  clone: (pkg, n) => ipcRenderer.invoke('phoneview:clone', String(pkg || ''), Number(n) || 1),
  cloneOpen: id => ipcRenderer.invoke('phoneview:cloneopen', String(id || '')),
  cloneDel: id => ipcRenderer.invoke('phoneview:clonedel', String(id || '')),
  top: () => ipcRenderer.invoke('phoneview:top'),
  popout: (avd, label) => ipcRenderer.invoke('phoneview:popout', String(avd || ''), String(label || '')),
  input: (id, kind, a) => ipcRenderer.invoke('phoneview:input', String(id || ''), String(kind || ''), a || {})
});
