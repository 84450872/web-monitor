import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
import type { BookmarkApi } from '../shared/ipc';
import type { BookmarkFile, BookmarkLink, NetworkType } from '../shared/types';

const api: BookmarkApi = {
  parseBookmarks: () => ipcRenderer.invoke(IPC.BOOKMARK_PARSE),
  importBookmarks: (links: BookmarkLink[], network: NetworkType) =>
    ipcRenderer.invoke(IPC.BOOKMARK_IMPORT, links, network),
  close: () => ipcRenderer.invoke(IPC.BOOKMARK_CLOSE),
};

contextBridge.exposeInMainWorld('bookmarkApi', api);
