import { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage } from 'electron';
import path from 'node:path';
import { IPC } from '../shared/ipc';
import { PET_IPC } from '../shared/pet';

let petWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let onToggleCallback: (() => void) | null = null;

const TRAY_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAdklEQVR4nO3SMQ4AIQhEUQ/qAb3g1m5lpyvCDLgJJLT8V1BKzp/nabWPdQ/uNiwMh1jiZgQirkYg48cIRlyMYMZFiFCAR/wTkYBQgGd8ikhA+A8k4AqAF2IZvwLARmzjTIQ4zkAcx5EIdRyBMMe1EGhYAtLeeAFvdDQCISUrXAAAAABJRU5ErkJggg==';

function trayIcon(): Electron.NativeImage {
  return nativeImage.createFromDataURL(TRAY_ICON_DATA_URL).resize({ width: 16, height: 16 });
}

function loadPetPage(): void {
  if (!petWindow) return;
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void petWindow.loadURL(`${devUrl}/pet.html`);
  else void petWindow.loadFile(path.join(__dirname, '../../dist/pet.html'));
}

export function createPetWindow(): void {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.show();
    return;
  }

  const display = screen.getPrimaryDisplay().workAreaSize;
  petWindow = new BrowserWindow({
    width: 300,
    height: 300,
    x: display.width - 340,
    y: display.height - 340,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/pet.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadPetPage();
  petWindow.on('closed', () => {
    petWindow = null;
  });
}

export function isPetVisible(): boolean {
  return !!petWindow && !petWindow.isDestroyed() && petWindow.isVisible();
}

export function showPet(): void {
  if (!petWindow || petWindow.isDestroyed()) createPetWindow();
  else petWindow.show();
  refreshTrayMenu();
}

export function hidePet(): void {
  if (petWindow && !petWindow.isDestroyed()) petWindow.hide();
  refreshTrayMenu();
}

export function togglePet(): void {
  if (!petWindow || petWindow.isDestroyed()) {
    createPetWindow();
  } else if (petWindow.isVisible()) {
    petWindow.hide();
  } else {
    petWindow.show();
  }
  refreshTrayMenu();
}

export function sendPetStates(states: unknown): void {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send(IPC.CHANGED, states);
  }
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const visible = isPetVisible();
  tray.setImage(trayIcon());
  tray.setToolTip('网页监测 · 桌面猫猫');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '显示主界面', click: () => onToggleCallback?.() },
    { type: 'separator' },
    { label: visible ? '隐藏猫猫' : '显示猫猫', click: () => togglePet() },
    { type: 'separator' },
    { label: '退出', click: () => appQuit() },
  ]));
}

function appQuit(): void {
  // 真正退出应用：app.quit() 会触发 before-quit，让主进程清理定时器并关闭所有窗口（含托盘猫猫）。
  // 之前用 process.emit('before-quit') 只是发了事件，不会退出进程，导致托盘"退出"点了没反应。
  app.quit();
}

export function registerPetIpc(): void {
  ipcMain.on(PET_IPC.MOVE_BY, (_event, dx: number, dy: number) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    const [x, y] = petWindow.getPosition();
    petWindow.setPosition(x + dx, y + dy);
  });

  ipcMain.on(PET_IPC.HIDE, () => hidePet());

  ipcMain.on(PET_IPC.OPEN_MAIN, () => {
    onToggleCallback?.();
  });
}

export function createTray(onShowMainWindow: () => void): void {
  onToggleCallback = onShowMainWindow;
  if (tray) return;
  tray = new Tray(trayIcon());
  refreshTrayMenu();
  tray.on('click', () => onShowMainWindow());
}
