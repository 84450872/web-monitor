import { BrowserWindow } from 'electron';
import path from 'node:path';

export type AboutTab = 'about' | 'sponsor' | 'update';

let aboutWindow: BrowserWindow | null = null;

export function openAboutWindow(tab: AboutTab = 'about'): void {
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    aboutWindow.show();
    aboutWindow.focus();
    aboutWindow.webContents.send('about:tab', tab);
    return;
  }

  aboutWindow = new BrowserWindow({
    width: 760,
    height: 660,
    minWidth: 620,
    minHeight: 520,
    title: '关于 · 赞助 · 更新',
    show: true,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/about.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void aboutWindow.loadURL(`${devUrl}/about.html`);
  else void aboutWindow.loadFile(path.join(__dirname, '../../dist/about.html'));

  aboutWindow.webContents.on('did-finish-load', () => {
    aboutWindow?.webContents.send('about:tab', tab);
  });

  aboutWindow.on('closed', () => {
    aboutWindow = null;
  });
}

export function closeAboutWindow(): void {
  if (aboutWindow && !aboutWindow.isDestroyed()) aboutWindow.close();
}
