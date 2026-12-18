import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
import type { AboutApi } from '../shared/ipc';

const api: AboutApi = {
  close: () => ipcRenderer.invoke(IPC.ABOUT_CLOSE),
  getUpdateSettings: () => ipcRenderer.invoke(IPC.UPDATE_GET_SETTINGS),
  setUpdateUrl: (url) => ipcRenderer.invoke(IPC.UPDATE_SET_URL, url),
  checkUpdate: () => ipcRenderer.invoke(IPC.UPDATE_CHECK),
  openDownload: (url) => ipcRenderer.invoke(IPC.UPDATE_DOWNLOAD, url),
  openExternal: (url) => ipcRenderer.invoke(IPC.UPDATE_DOWNLOAD, url),
  onTab: (callback) => {
    const listener = (_event: unknown, tab: 'about' | 'sponsor' | 'update') => callback(tab);
    ipcRenderer.on('about:tab', listener);
    return () => ipcRenderer.removeListener('about:tab', listener);
  },
};

contextBridge.exposeInMainWorld('aboutApi', api);
