import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
import type { MonitorApi } from '../shared/ipc';
import type { MonitorState } from '../shared/types';

const api: MonitorApi = {
  list: () => ipcRenderer.invoke(IPC.LIST),
  add: (item) => ipcRenderer.invoke(IPC.ADD, item),
  update: (item) => ipcRenderer.invoke(IPC.UPDATE, item),
  remove: (id) => ipcRenderer.invoke(IPC.REMOVE, id),
  dedupe: () => ipcRenderer.invoke(IPC.DEDUPE),
  toggle: (id, enabled) => ipcRenderer.invoke(IPC.TOGGLE, id, enabled),
  checkNow: (id) => ipcRenderer.invoke(IPC.CHECK_NOW, id),
  togglePet: () => ipcRenderer.invoke(IPC.TOGGLE_PET),
  pauseAll: () => ipcRenderer.invoke(IPC.PAUSE_ALL),
  startAll: () => ipcRenderer.invoke(IPC.START_ALL),
  stopAll: () => ipcRenderer.invoke(IPC.STOP_ALL),
  getSoundEnabled: () => ipcRenderer.invoke(IPC.GET_SOUND_ENABLED),
  setSoundEnabled: (enabled) => ipcRenderer.invoke(IPC.SET_SOUND_ENABLED, enabled),
  getSoundSettings: () => ipcRenderer.invoke(IPC.GET_SOUND_SETTINGS),
  setSoundStyle: (style) => ipcRenderer.invoke(IPC.SET_SOUND_STYLE, style),
  chooseSoundFile: () => ipcRenderer.invoke(IPC.CHOOSE_SOUND_FILE),
  exportTemplate: () => ipcRenderer.invoke(IPC.EXPORT_TEMPLATE),
  importTemplate: () => ipcRenderer.invoke(IPC.IMPORT_TEMPLATE),
  openBookmarkImport: () => ipcRenderer.invoke(IPC.BOOKMARK_OPEN),
  openAbout: (tab) => ipcRenderer.invoke(IPC.ABOUT_OPEN, tab),
  onChange: (callback) => {
    const listener = (_event: unknown, states: MonitorState[]) => callback(states);
    ipcRenderer.on(IPC.CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC.CHANGED, listener);
  },
};

contextBridge.exposeInMainWorld('api', api);
