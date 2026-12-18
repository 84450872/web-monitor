import { BrowserWindow } from 'electron';
import path from 'node:path';

let bookmarkWindow: BrowserWindow | null = null;

export function openBookmarkWindow(): void {
  if (bookmarkWindow && !bookmarkWindow.isDestroyed()) {
    bookmarkWindow.show();
    bookmarkWindow.focus();
    return;
  }

  bookmarkWindow = new BrowserWindow({
    width: 900,
    height: 700,
    minWidth: 720,
    minHeight: 520,
    title: '导入 HTML 收藏夹',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/bookmark.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void bookmarkWindow.loadURL(`${devUrl}/bookmark.html`);
  else void bookmarkWindow.loadFile(path.join(__dirname, '../../dist/bookmark.html'));

  bookmarkWindow.on('closed', () => {
    bookmarkWindow = null;
  });
}

export function closeBookmarkWindow(): void {
  if (bookmarkWindow && !bookmarkWindow.isDestroyed()) bookmarkWindow.close();
}
