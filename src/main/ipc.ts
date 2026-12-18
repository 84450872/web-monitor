import { ipcMain } from 'electron';
import { IPC } from '../shared/ipc';
import type { BookmarkLink, MonitorItem, NetworkType, SoundStyle } from '../shared/types';
import type { MonitorEngine } from './monitor';
import { togglePet } from './pet';
import { chooseSoundFile, getSoundEnabled, getSoundSettings, setSoundEnabled, setSoundStyle } from './browser';
import { exportTemplate, importTemplate } from './template';
import { chooseBookmarkFile } from './bookmarks';
import { closeBookmarkWindow, openBookmarkWindow } from './bookmarkWindow';
import { closeAboutWindow, openAboutWindow, type AboutTab } from './aboutWindow';
import { checkForUpdates, getUpdateSettings, openDownload, setUpdateUrl } from './updater';

export function registerIpc(engine: MonitorEngine): void {
  ipcMain.handle(IPC.LIST, () => engine.list());
  ipcMain.handle(IPC.ADD, (_event, item: MonitorItem) => engine.add(item));
  ipcMain.handle(IPC.UPDATE, (_event, item: MonitorItem) => engine.update(item));
  ipcMain.handle(IPC.REMOVE, (_event, id: string) => engine.remove(id));
  ipcMain.handle(IPC.DEDUPE, () => engine.dedupe());
  ipcMain.handle(IPC.TOGGLE, (_event, id: string, enabled: boolean) => engine.toggle(id, enabled));
  ipcMain.handle(IPC.CHECK_NOW, (_event, id: string) => engine.checkNow(id));
  ipcMain.handle(IPC.TOGGLE_PET, () => togglePet());
  ipcMain.handle(IPC.PAUSE_ALL, () => engine.pauseAll());
  ipcMain.handle(IPC.START_ALL, () => engine.startAll());
  ipcMain.handle(IPC.STOP_ALL, () => engine.stopAll());
  ipcMain.handle(IPC.GET_SOUND_ENABLED, () => getSoundEnabled());
  ipcMain.handle(IPC.SET_SOUND_ENABLED, (_event, enabled: boolean) => setSoundEnabled(enabled));
  ipcMain.handle(IPC.GET_SOUND_SETTINGS, () => getSoundSettings());
  ipcMain.handle(IPC.SET_SOUND_STYLE, (_event, style: SoundStyle) => setSoundStyle(style));
  ipcMain.handle(IPC.CHOOSE_SOUND_FILE, () => chooseSoundFile());
  ipcMain.handle(IPC.EXPORT_TEMPLATE, () => exportTemplate(engine.exportItems()));
  ipcMain.handle(IPC.IMPORT_TEMPLATE, async () => {
    const result = await importTemplate();
    if (!result.ok || !result.items) {
      const { items: _items, ...rest } = result;
      return rest;
    }
    const { added, skipped, duplicates } = await engine.importItems(result.items);
    const { items: _items, ...rest } = result;
    return { ...rest, added, skipped, duplicates };
  });

  ipcMain.handle(IPC.BOOKMARK_OPEN, () => openBookmarkWindow());
  ipcMain.handle(IPC.BOOKMARK_PARSE, () => chooseBookmarkFile());
  ipcMain.handle(IPC.BOOKMARK_IMPORT, async (_event, links: BookmarkLink[], network: NetworkType) => {
    const items: MonitorItem[] = (links ?? [])
      .filter((link) => link && typeof link.url === 'string' && /^https?:\/\//i.test(link.url))
      .map((link) => ({
        id: '',
        name: String(link.name ?? '').trim() || link.url,
        url: link.url,
        network: network === '政务外网' ? '政务外网' : '互联网',
        intervalSec: 60,
        timeoutSec: 10,
        method: 'GET',
        expectStatus: 0,
        keyword: '',
        failThreshold: 2,
        enabled: true,
        createdAt: 0,
      }));
    const { added, skipped, duplicates } = await engine.importItems(items);
    return { added, skipped, duplicates };
  });
  ipcMain.handle(IPC.BOOKMARK_CLOSE, () => closeBookmarkWindow());

  ipcMain.handle(IPC.ABOUT_OPEN, (_event, tab: AboutTab) => openAboutWindow(tab));
  ipcMain.handle(IPC.ABOUT_CLOSE, () => closeAboutWindow());
  ipcMain.handle(IPC.UPDATE_GET_SETTINGS, () => getUpdateSettings());
  ipcMain.handle(IPC.UPDATE_SET_URL, (_event, url: string) => setUpdateUrl(url));
  ipcMain.handle(IPC.UPDATE_CHECK, () => checkForUpdates());
  ipcMain.handle(IPC.UPDATE_DOWNLOAD, (_event, url: string) => openDownload(url));
}
