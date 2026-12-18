import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
import { PET_IPC } from '../shared/pet';
import type { PetApi } from '../shared/pet';
import type { MonitorState } from '../shared/types';

const petApi: PetApi = {
  list: () => ipcRenderer.invoke(IPC.LIST),
  onChange: (callback) => {
    const listener = (_event: unknown, states: MonitorState[]) => callback(states);
    ipcRenderer.on(IPC.CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC.CHANGED, listener);
  },
  moveBy: (dx, dy) => ipcRenderer.send(PET_IPC.MOVE_BY, dx, dy),
  hide: () => ipcRenderer.send(PET_IPC.HIDE),
  openMain: () => ipcRenderer.send(PET_IPC.OPEN_MAIN),
};

contextBridge.exposeInMainWorld('petApi', petApi);
