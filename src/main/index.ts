import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';
import { IPC } from '../shared/ipc';
import { registerIpc } from './ipc';
import { MonitorEngine } from './monitor';
import { createPetWindow, createTray, registerPetIpc, sendPetStates, showPet } from './pet';
import { chooseBrowser, getBrowserPath, initializeDefaultBrowser, openInConfiguredBrowser, setBrowserPath } from './browser';
import { openBookmarkWindow } from './bookmarkWindow';
import { openAboutWindow } from './aboutWindow';

const engine = new MonitorEngine();
let mainWindow: BrowserWindow | null = null;
let quitting = false;

async function buildChineseMenu(): Promise<Menu> {
  const browserPath = await getBrowserPath();
  const browserName = browserPath ? path.basename(browserPath, '.exe') : '系统默认';
  return Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        { label: '显示主界面', click: () => showMainWindow() },
        { label: '导入 HTML 收藏夹…', click: () => openBookmarkWindow() },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', role: 'minimize' },
        { label: '关闭', role: 'close' },
      ],
    },
    {
      label: '设置',
      submenu: [
        {
          label: `打开网址的浏览器：${browserName}`,
          enabled: false,
        },
        {
          label: '选择浏览器…',
          click: async () => {
            await chooseBrowser();
            Menu.setApplicationMenu(await buildChineseMenu());
          },
        },
        {
          label: '恢复系统默认浏览器',
          click: async () => {
            await setBrowserPath('');
            Menu.setApplicationMenu(await buildChineseMenu());
          },
        },
        { type: 'separator' },
        { label: '在线更新与更新地址…', click: () => openAboutWindow('update') },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于', click: () => openAboutWindow('about') },
        { label: '赞助支持', click: () => openAboutWindow('sponsor') },
        { type: 'separator' },
        { label: '检查更新…', click: () => openAboutWindow('update') },
      ],
    },
  ]);
}

function showMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  } else {
    createWindow();
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 820,
    minHeight: 560,
    title: '网页监测',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  engine.setOnChange((states) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.CHANGED, states);
    }
    sendPetStates(states);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void openInConfiguredBrowser(url);
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow?.hide();
    showPet();
  });
}

void app.whenReady().then(async () => {
  await initializeDefaultBrowser();
  Menu.setApplicationMenu(await buildChineseMenu());
  registerIpc(engine);
  registerPetIpc();
  await engine.init();
  createWindow();
  mainWindow?.hide();
  createTray(showMainWindow);
  createPetWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showMainWindow();
  });
});

app.on('before-quit', () => {
  quitting = true;
  engine.dispose();
});
