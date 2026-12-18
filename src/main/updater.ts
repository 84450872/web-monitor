import { app, shell } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fetch as undiciFetch } from 'undici';
import type { UpdateCheckResult, UpdateManifest, UpdateSettings } from '../shared/types';

const SETTINGS_FILE = (): string => path.join(app.getPath('userData'), 'settings.json');

/** 内置默认更新地址：主地址用 GitHub raw，失败自动切换国内可访问的 jsDelivr CDN。 */
const DEFAULT_UPDATE_URL = 'https://raw.githubusercontent.com/84450872/web-monitor/main/update.json';
const FALLBACK_UPDATE_URL = 'https://cdn.jsdelivr.net/gh/84450872/web-monitor@main/update.json';

interface Settings {
  updateUrl?: string;
  [key: string]: unknown;
}

async function readSettings(): Promise<Settings> {
  try {
    return JSON.parse(await fs.readFile(SETTINGS_FILE(), 'utf-8')) as Settings;
  } catch {
    return {};
  }
}

/** 比较版本号，返回 1 表示 a 更新，-1 表示 b 更新，0 表示相同。 */
function compareVersions(a: string, b: string): number {
  const parse = (v: string): number[] =>
    v.replace(/^v/i, '').split(/[.-]/).map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export async function getUpdateSettings(): Promise<UpdateSettings> {
  const settings = await readSettings();
  return {
    updateUrl: typeof settings.updateUrl === 'string' && settings.updateUrl.trim()
      ? settings.updateUrl
      : DEFAULT_UPDATE_URL,
    currentVersion: app.getVersion(),
  };
}

export async function setUpdateUrl(url: string): Promise<void> {
  const settings = await readSettings();
  const value = url.trim();
  if (value) settings.updateUrl = value;
  else delete settings.updateUrl;
  await fs.mkdir(path.dirname(SETTINGS_FILE()), { recursive: true });
  await fs.writeFile(SETTINGS_FILE(), JSON.stringify(settings, null, 2), 'utf-8');
}

/** 从更新清单地址拉取版本信息并与当前版本比较。 */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion();
  const settings = await readSettings();
  const configured = typeof settings.updateUrl === 'string' ? settings.updateUrl.trim() : '';
  // 用户自定义地址优先；否则依次尝试内置主地址与备用 CDN。
  const candidates = configured && /^https?:\/\//i.test(configured)
    ? [configured, FALLBACK_UPDATE_URL]
    : [DEFAULT_UPDATE_URL, FALLBACK_UPDATE_URL];
  let lastError = '';

  for (const url of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await undiciFetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': `WebMonitor/${currentVersion}`, Accept: 'application/json' },
      });
      if (!response.ok) {
        lastError = `更新服务器返回 HTTP ${response.status}`;
        continue;
      }
      const manifest = (await response.json()) as UpdateManifest;
      if (!manifest || typeof manifest.version !== 'string' || typeof manifest.downloadUrl !== 'string' || !/^https?:\/\//i.test(manifest.downloadUrl)) {
        lastError = '更新清单格式不正确，需要包含 version 和 downloadUrl 字段。';
        continue;
      }
      return {
        ok: true,
        hasUpdate: compareVersions(manifest.version, currentVersion) > 0,
        currentVersion,
        latestVersion: manifest.version,
        notes: typeof manifest.notes === 'string' ? manifest.notes : '',
        publishedAt: typeof manifest.publishedAt === 'string' ? manifest.publishedAt : '',
        downloadUrl: manifest.downloadUrl,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      lastError = `检查更新失败：${message.includes('abort') ? '连接超时' : message}`;
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, hasUpdate: false, currentVersion, error: lastError || '无法连接更新服务器。' };
}

/** 用系统默认浏览器打开下载地址，避免在主进程里处理大文件下载。 */
export async function openDownload(url: string): Promise<void> {
  if (/^https?:\/\//i.test(url)) await shell.openExternal(url);
}
