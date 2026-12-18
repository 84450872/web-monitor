import type { BookmarkFile, BookmarkLink, DedupeResult, MonitorItem, MonitorState, NetworkType, SaveResult, SoundSettings, SoundStyle, TemplateResult, UpdateCheckResult, UpdateSettings } from './types';

export const IPC = {
  LIST: 'monitors:list',
  ADD: 'monitors:add',
  UPDATE: 'monitors:update',
  REMOVE: 'monitors:remove',
  DEDUPE: 'monitors:dedupe',
  TOGGLE: 'monitors:toggle',
  CHECK_NOW: 'monitors:checkNow',
  TOGGLE_PET: 'monitors:togglePet',
  PAUSE_ALL: 'monitors:pauseAll',
  START_ALL: 'monitors:startAll',
  STOP_ALL: 'monitors:stopAll',
  GET_SOUND_ENABLED: 'settings:getSoundEnabled',
  SET_SOUND_ENABLED: 'settings:setSoundEnabled',
  GET_SOUND_SETTINGS: 'settings:getSoundSettings',
  SET_SOUND_STYLE: 'settings:setSoundStyle',
  CHOOSE_SOUND_FILE: 'settings:chooseSoundFile',
  EXPORT_TEMPLATE: 'template:export',
  IMPORT_TEMPLATE: 'template:import',
  BOOKMARK_OPEN: 'bookmark:open',
  BOOKMARK_PARSE: 'bookmark:parse',
  BOOKMARK_IMPORT: 'bookmark:import',
  BOOKMARK_CLOSE: 'bookmark:close',
  ABOUT_OPEN: 'about:open',
  ABOUT_CLOSE: 'about:close',
  UPDATE_GET_SETTINGS: 'update:getSettings',
  UPDATE_SET_URL: 'update:setUrl',
  UPDATE_CHECK: 'update:check',
  UPDATE_DOWNLOAD: 'update:download',
  CHANGED: 'monitors:changed',
} as const;

export interface MonitorApi {
  list(): Promise<MonitorState[]>;
  add(item: MonitorItem): Promise<SaveResult>;
  update(item: MonitorItem): Promise<SaveResult>;
  remove(id: string): Promise<void>;
  dedupe(): Promise<DedupeResult>;
  toggle(id: string, enabled: boolean): Promise<void>;
  checkNow(id: string): Promise<void>;
  togglePet(): Promise<void>;
  pauseAll(): Promise<void>;
  startAll(): Promise<void>;
  stopAll(): Promise<void>;
  getSoundEnabled(): Promise<boolean>;
  setSoundEnabled(enabled: boolean): Promise<void>;
  getSoundSettings(): Promise<SoundSettings & { dataUrl?: string; fileName?: string }>;
  setSoundStyle(style: SoundStyle): Promise<void>;
  chooseSoundFile(): Promise<{ canceled: boolean; dataUrl?: string; fileName?: string; error?: string }>;
  exportTemplate(): Promise<TemplateResult>;
  importTemplate(): Promise<TemplateResult>;
  openBookmarkImport(): Promise<void>;
  openAbout(tab: 'about' | 'sponsor' | 'update'): Promise<void>;
  onChange(callback: (states: MonitorState[]) => void): () => void;
}

export interface BookmarkApi {
  parseBookmarks(): Promise<{ canceled: boolean; file?: BookmarkFile; error?: string }>;
  importBookmarks(links: BookmarkLink[], network: NetworkType): Promise<{ added: number; skipped: number; duplicates: string[] }>;
  close(): void;
}

export interface AboutApi {
  close(): void;
  getUpdateSettings(): Promise<UpdateSettings>;
  setUpdateUrl(url: string): Promise<void>;
  checkUpdate(): Promise<UpdateCheckResult>;
  openDownload(url: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  onTab(callback: (tab: 'about' | 'sponsor' | 'update') => void): () => void;
}

declare global {
  interface Window {
    api: MonitorApi;
    bookmarkApi: BookmarkApi;
    aboutApi: AboutApi;
  }
}
