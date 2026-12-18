import { app, dialog, shell } from 'electron';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { existsSync } from 'node:fs';
import type { SoundSettings, SoundStyle } from '../shared/types';

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULT_360 = 'C:\\Users\\Administrator\\AppData\\Roaming\\360se6\\Application\\360se.exe';

interface Settings {
  browserPath?: string;
  soundAlert?: boolean;
  soundStyle?: SoundStyle;
  // 自定义报警音频的 data URL（内嵌进 settings，便于跨机器/移动目录后仍可用）
  soundDataUrl?: string;
  soundFileName?: string;
}

async function readSettings(): Promise<Settings> {
  try {
    return JSON.parse(await fs.readFile(SETTINGS_FILE(), 'utf-8')) as Settings;
  } catch {
    return {};
  }
}

export async function getBrowserPath(): Promise<string> {
  const settings = await readSettings();
  return settings.browserPath && existsSync(settings.browserPath) ? settings.browserPath : '';
}

export async function setBrowserPath(browserPath: string): Promise<void> {
  const settings = await readSettings();
  if (browserPath) settings.browserPath = browserPath;
  else delete settings.browserPath;
  await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf-8');
}

export async function getSoundEnabled(): Promise<boolean> {
  const settings = await readSettings();
  return settings.soundAlert !== false;
}

export async function setSoundEnabled(enabled: boolean): Promise<void> {
  const settings = await readSettings();
  settings.soundAlert = enabled;
  await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf-8');
}

export async function getSoundSettings(): Promise<SoundSettings & { dataUrl?: string; fileName?: string }> {
  const settings = await readSettings();
  const style = settings.soundStyle ?? 'classic';
  return {
    enabled: settings.soundAlert !== false,
    style,
    path: settings.soundFileName,
    dataUrl: settings.soundDataUrl,
    fileName: settings.soundFileName,
  };
}

export async function setSoundStyle(style: SoundStyle): Promise<void> {
  const settings = await readSettings();
  settings.soundStyle = style;
  await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf-8');
}

/** 选择本地音频文件，读取为 data URL 存入设置。返回给渲染进程用于立即试听。 */
export async function chooseSoundFile(): Promise<{ canceled: boolean; dataUrl?: string; fileName?: string; error?: string }> {
  const result = await dialog.showOpenDialog({
    title: '选择报警声音频文件',
    properties: ['openFile'],
    filters: [
      { name: '音频文件', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const file = result.filePaths[0];
  try {
    const ext = path.extname(file).slice(1).toLowerCase();
    const mimeMap: Record<string, string> = {
      mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
      aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac',
    };
    const mime = mimeMap[ext] ?? 'application/octet-stream';
    const data = await fs.readFile(file);
    if (data.length > 8 * 1024 * 1024) {
      return { canceled: true, error: '音频文件过大（超过 8MB），请换一个小文件。' };
    }
    const dataUrl = `data:${mime};base64,${data.toString('base64')}`;
    const settings = await readSettings();
    settings.soundDataUrl = dataUrl;
    settings.soundFileName = path.basename(file);
    settings.soundStyle = 'custom';
    await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf-8');
    return { canceled: false, dataUrl, fileName: path.basename(file) };
  } catch (e) {
    return { canceled: true, error: `读取音频文件失败：${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function chooseBrowser(): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    title: '选择用于打开监测网址的浏览器',
    properties: ['openFile'],
    filters: [
      { name: '浏览器程序', extensions: ['exe'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  await setBrowserPath(result.filePaths[0]);
  return result.filePaths[0];
}

export async function initializeDefaultBrowser(): Promise<void> {
  if (!(await getBrowserPath()) && existsSync(DEFAULT_360)) {
    await setBrowserPath(DEFAULT_360);
  }
}

export async function openInConfiguredBrowser(url: string): Promise<void> {
  const browserPath = await getBrowserPath();
  if (!browserPath) {
    await shell.openExternal(url);
    return;
  }
  const child = spawn(browserPath, [url], { detached: true, stdio: 'ignore' });
  child.on('error', () => { void shell.openExternal(url); });
  child.unref();
}
