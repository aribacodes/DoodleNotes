const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('doodleAPI', {
  getNote: (id) => ipcRenderer.invoke('get-note', id),
  updateNote: (note) => ipcRenderer.send('update-note', note),
  createNewNote: (template) => ipcRenderer.send('create-new-note', template),
  deleteNote: (id) => ipcRenderer.send('delete-note', id),
  togglePin: (id, alwaysOnTop) => ipcRenderer.send('toggle-pin', { id, alwaysOnTop }),
  togglePinAll: (alwaysOnTop) => ipcRenderer.send('toggle-pin-all', alwaysOnTop),
  moveWindow: (id, deltaX, deltaY) => ipcRenderer.send('move-window', { id, deltaX, deltaY }),
  resizeWindow: (id, width, height) => ipcRenderer.send('resize-window', { id, width, height }),
  pickPolaroidImages: (allowMultiple = true) => ipcRenderer.invoke('pick-polaroid-images', allowMultiple),
  getStartupStatus: () => ipcRenderer.invoke('get-startup-status'),
  toggleStartup: (openAtLogin) => ipcRenderer.send('toggle-startup', openAtLogin)
});