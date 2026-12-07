'use strict';
// What NkwaCare's web pages can ask of the desktop app: print, and basic info. Nothing else is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nkwacareDesktop', {
  print: () => ipcRenderer.invoke('nk:print'),
  info: () => ipcRenderer.invoke('nk:info'),
});
