'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nkPrompt', { setAddress: (a) => ipcRenderer.invoke('nk:set-address', a) });
