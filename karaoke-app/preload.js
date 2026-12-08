// Ponte sicuro tra le pagine (sito SpinRequest e pagine locali) e l'app: solo queste funzioni.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('srApp', {
  info: () => ipcRenderer.invoke('sr:info'),
  salvaLicenza: (testo) => ipcRenderer.invoke('sr:salva-licenza', String(testo || '')),
  salvaLink: (link) => ipcRenderer.invoke('sr:salva-link', String(link || '')),
  apriSchermo: (url) => ipcRenderer.invoke('sr:schermo', String(url || '')),
  esci: () => ipcRenderer.invoke('sr:esci'),
});
