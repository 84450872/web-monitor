import { app } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { AppData, CheckResult, MonitorItem } from '../shared/types';
import seedMonitors from './seed-monitors.json';

const FILE = path.join(app.getPath('userData'), 'monitors.json');
const MAX_HISTORY = 100;

function normalizeItem(raw: MonitorItem): MonitorItem {
  return {
    ...raw,
    network: raw.network === '政务外网' ? ('政务外网' as const) : ('互联网' as const),
  };
}

/** 全新安装（数据文件不存在）时使用的内置监测项种子数据 */
function seedData(): AppData {
  const items = Array.isArray(seedMonitors) ? (seedMonitors as MonitorItem[]).map(normalizeItem) : [];
  return { items, history: {}, paused: false };
}

export async function loadData(): Promise<AppData> {
  try {
    const raw = await fs.readFile(FILE, 'utf-8');
    const parsed = JSON.parse(raw) as AppData;
    return {
      items: Array.isArray(parsed.items) ? parsed.items.map(normalizeItem) : [],
      history: parsed.history && typeof parsed.history === 'object' ? parsed.history : {},
      paused: parsed.paused === true,
    };
  } catch {
    // 文件不存在或解析失败：首次启动载入种子数据并立即落盘，避免每次启动重复写入。
    const data = seedData();
    if (data.items.length) {
      try {
        await saveData(data);
      } catch {
        // 落盘失败不影响本次运行，继续用内存中的种子数据。
      }
    }
    return data;
  }
}

export async function saveData(data: AppData): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmp, FILE);
}

export function pushHistory(data: AppData, id: string, result: CheckResult): CheckResult[] {
  const list = data.history[id] ?? [];
  list.push(result);
  if (list.length > MAX_HISTORY) list.splice(0, list.length - MAX_HISTORY);
  data.history[id] = list;
  return list;
}
