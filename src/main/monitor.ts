import { Notification } from 'electron';
import { randomUUID } from 'node:crypto';
import { Agent, fetch as undiciFetch } from 'undici';
import type { AppData, CheckResult, DedupeResult, MonitorItem, MonitorState, SaveResult } from '../shared/types';
import { monitorUrlKey, normalizeMonitorUrl } from '../shared/url';
import { loadData, pushHistory, saveData } from './store';

const insecureTlsAgent = new Agent({ connect: { rejectUnauthorized: false } });

function isCertificateError(error: unknown): boolean {
  const cause = error instanceof Error ? (error as Error & { cause?: { code?: string } }).cause : undefined;
  const code = cause?.code ?? '';
  return [
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'SELF_SIGNED_CERT_IN_CHAIN',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'ERR_TLS_CERT_ALTNAME_INVALID',
    'CERT_HAS_EXPIRED',
    'CERT_NOT_YET_VALID',
  ].includes(code);
}

export class MonitorEngine {
  private states = new Map<string, MonitorState>();
  private timers = new Map<string, ReturnType<typeof setInterval>>();
  private data: AppData = { items: [], history: {} };
  private onChange: (states: MonitorState[]) => void = () => {};
  private busy = new Set<string>();

  setOnChange(callback: (states: MonitorState[]) => void): void {
    this.onChange = callback;
  }

  async init(): Promise<void> {
    this.data = await loadData();
    for (const item of this.data.items) {
      this.register(item);
      if (item.enabled) this.schedule(item.id);
    }
    this.emit();
  }

  list(): MonitorState[] {
    return [...this.states.values()].map((s) => ({ ...s, item: { ...s.item } }));
  }

  private register(item: MonitorItem): void {
    const history = this.data.history[item.id] ?? [];
    this.states.set(item.id, {
      item,
      lastResult: history.length ? history[history.length - 1] : null,
      consecutiveFails: 0,
      history,
      status: item.enabled && !this.data.paused ? 'pending' : 'paused',
    });
  }

  async add(item: MonitorItem): Promise<SaveResult> {
    const normalized = { ...item, url: normalizeMonitorUrl(item.url) };
    const duplicate = this.data.items.find((i) => monitorUrlKey(i.url) === monitorUrlKey(normalized.url));
    if (duplicate) {
      return { ok: false, error: '网址重复，已存在相同网址的监测项', duplicateName: duplicate.name };
    }
    this.data.items.push(normalized);
    this.register(normalized);
    await saveData(this.data);
    this.schedule(normalized.id);
    this.emit();
    return { ok: true };
  }

  async update(next: MonitorItem): Promise<SaveResult> {
    const idx = this.data.items.findIndex((i) => i.id === next.id);
    if (idx < 0) return { ok: false, error: '监测项不存在' };
    const normalized = { ...next, url: normalizeMonitorUrl(next.url) };
    const duplicate = this.data.items.find((i) => i.id !== next.id && monitorUrlKey(i.url) === monitorUrlKey(normalized.url));
    if (duplicate) {
      return { ok: false, error: '网址重复，已存在相同网址的监测项', duplicateName: duplicate.name };
    }
    const wasEnabled = this.data.items[idx].enabled;
    next = normalized;
    this.data.items[idx] = next;
    this.stopTimer(next.id);
    const prev = this.states.get(next.id);
    this.states.set(next.id, {
      item: next,
      lastResult: prev?.lastResult ?? null,
      consecutiveFails: prev?.consecutiveFails ?? 0,
      history: prev?.history ?? [],
      status: next.enabled && !this.data.paused ? 'pending' : 'paused',
    });
    await saveData(this.data);
    if (next.enabled) this.schedule(next.id);
    else if (wasEnabled) this.notify(`${next.name} 已暂停监测`);
    this.emit();
    return { ok: true };
  }

  async remove(id: string): Promise<void> {
    this.stopTimer(id);
    this.states.delete(id);
    this.data.items = this.data.items.filter((i) => i.id !== id);
    delete this.data.history[id];
    await saveData(this.data);
    this.emit();
  }

  /** 按规范化网址一键去重，保留列表中第一条监测项。 */
  async dedupe(): Promise<DedupeResult> {
    const seen = new Set<string>();
    const removeIds: string[] = [];
    const duplicates: string[] = [];

    for (const item of this.data.items) {
      const key = monitorUrlKey(item.url);
      if (seen.has(key)) {
        removeIds.push(item.id);
        duplicates.push(item.url);
      } else {
        seen.add(key);
      }
    }

    if (!removeIds.length) return { removed: 0, duplicates: [] };

    const ids = new Set(removeIds);
    for (const id of removeIds) {
      this.stopTimer(id);
      this.states.delete(id);
      delete this.data.history[id];
    }
    this.data.items = this.data.items.filter((item) => !ids.has(item.id));
    await saveData(this.data);
    this.emit();
    return { removed: removeIds.length, duplicates };
  }

  /** 导出当前所有监测项配置（不含历史检测数据） */
  exportItems(): MonitorItem[] {
    return this.data.items.map((i) => ({ ...i }));
  }

  /** 批量导入：按规范化网址去重，重建 id 与创建时间，规范化字段后追加 */
  async importItems(items: MonitorItem[]): Promise<{ added: number; skipped: number; duplicates: string[] }> {
    let added = 0;
    let skipped = 0;
    const seen = new Map(this.data.items.map((i) => [monitorUrlKey(i.url), i.url]));
    const duplicates = new Set<string>();
    const now = Date.now();

    for (const raw of items) {
      if (!raw || typeof raw !== 'object') {
        skipped++;
        continue;
      }
      const url = normalizeMonitorUrl(String(raw.url ?? ''));
      const key = monitorUrlKey(url);
      if (!url) {
        skipped++;
        continue;
      }
      if (seen.has(key)) {
        skipped++;
        duplicates.add(url);
        continue;
      }
      const item: MonitorItem = {
        id: randomUUID(),
        name: String(raw.name ?? '').trim() || url,
        url,
        network: raw.network === '政务外网' ? '政务外网' : '互联网',
        intervalSec: Math.max(5, Number(raw.intervalSec) || 60),
        timeoutSec: Math.max(1, Number(raw.timeoutSec) || 10),
        method: raw.method === 'HEAD' ? 'HEAD' : 'GET',
        expectStatus: Number(raw.expectStatus) || 0,
        keyword: String(raw.keyword ?? '').trim(),
        failThreshold: Math.max(1, Number(raw.failThreshold) || 2),
        enabled: raw.enabled !== false,
        ignoreTls: raw.ignoreTls === true,
        createdAt: now,
      };
      seen.set(key, url);
      this.data.items.push(item);
      this.register(item);
      if (item.enabled) this.schedule(item.id);
      added++;
    }

    if (added > 0) {
      await saveData(this.data);
      this.emit();
    }
    return { added, skipped, duplicates: [...duplicates] };
  }

  /** 临时暂停全部监测，保留每个项目的启用状态 */
  async pauseAll(): Promise<void> {
    this.data.paused = true;
    for (const id of [...this.timers.keys()]) this.stopTimer(id);
    for (const state of this.states.values()) state.status = 'paused';
    await saveData(this.data);
    this.emit();
  }

  /** 开始全部监测 */
  async startAll(): Promise<void> {
    this.data.paused = false;
    for (const item of this.data.items) {
      item.enabled = true;
      const state = this.states.get(item.id);
      if (state) {
        state.item = item;
        state.status = 'pending';
        state.consecutiveFails = 0;
      }
    }
    await saveData(this.data);
    for (const item of this.data.items) this.schedule(item.id);
    this.emit();
  }

  /** 停止全部监测并保存为停用状态 */
  async stopAll(): Promise<void> {
    this.data.paused = false;
    for (const id of [...this.timers.keys()]) this.stopTimer(id);
    for (const item of this.data.items) {
      item.enabled = false;
      const state = this.states.get(item.id);
      if (state) {
        state.item = item;
        state.status = 'paused';
        state.consecutiveFails = 0;
      }
    }
    await saveData(this.data);
    this.emit();
  }

  async toggle(id: string, enabled: boolean): Promise<void> {
    const item = this.data.items.find((i) => i.id === id);
    if (!item) return;
    await this.update({ ...item, enabled });
  }

  async checkNow(id: string): Promise<void> {
    const item = this.data.items.find((i) => i.id === id);
    if (item) await this.check(item);
    this.emit();
  }

  private schedule(id: string): void {
    this.stopTimer(id);
    const item = this.data.items.find((i) => i.id === id);
    if (!item || !item.enabled || this.data.paused) return;
    const ms = Math.max(5, item.intervalSec) * 1000;
    void this.check(item);
    const timer = setInterval(() => void this.check(item), ms);
    this.timers.set(id, timer);
  }

  private stopTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(id);
    }
  }

  private async check(item: MonitorItem): Promise<void> {
    if (this.busy.has(item.id)) return;
    this.busy.add(item.id);

    const start = Date.now();
    let status: number | null = null;
    let error: string | null = null;
    let ok = false;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.max(1, item.timeoutSec) * 1000);
      try {
        let response: Awaited<ReturnType<typeof undiciFetch>>;
        try {
          response = await undiciFetch(item.url, {
            method: item.method,
            signal: controller.signal,
            headers: { 'User-Agent': 'WebMonitor/0.1' },
            dispatcher: item.ignoreTls ? insecureTlsAgent : undefined,
          });
        } catch (requestError) {
          if (item.ignoreTls || !isCertificateError(requestError)) throw requestError;
          // 仅对明确的证书错误自动降级重试，并持久化该站点设置
          item.ignoreTls = true;
          await saveData(this.data);
          response = await undiciFetch(item.url, {
            method: item.method,
            signal: controller.signal,
            headers: { 'User-Agent': 'WebMonitor/0.1' },
            dispatcher: insecureTlsAgent,
          });
        }
        status = response.status;
        ok = item.expectStatus > 0 ? status === item.expectStatus : status >= 200 && status < 300;
        if (ok && item.keyword) {
          const body = await response.text();
          ok = body.includes(item.keyword);
        } else if (!ok || !item.keyword) {
          void response.body?.cancel().catch(() => {});
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        error = '请求超时';
      } else {
        const cause = e instanceof Error ? (e as Error & { cause?: { code?: string; message?: string } }).cause : undefined;
        error = cause?.message ?? (e instanceof Error ? e.message : String(e));
      }
      ok = false;
    } finally {
      this.busy.delete(item.id);
    }

    const result: CheckResult = {
      time: Date.now(),
      ok,
      status,
      latencyMs: Date.now() - start,
      error,
    };

    const state = this.states.get(item.id);
    if (!state) return;
    state.lastResult = result;
    state.history = pushHistory(this.data, item.id, result);
    state.consecutiveFails = ok ? 0 : state.consecutiveFails + 1;

    const previous = state.status;
    // 暂停或停止后，已在途的请求不得把界面重新标成正常/异常
    if (this.data.paused || !state.item.enabled) {
      await saveData(this.data);
      this.emit();
      return;
    }
    if (ok) {
      state.status = 'up';
      if (previous === 'down') this.notify(`${item.name} 已恢复`, '网站恢复正常访问');
    } else if (state.consecutiveFails >= Math.max(1, item.failThreshold)) {
      state.status = 'down';
      if (previous !== 'down') {
        this.notify(`${item.name} 访问异常`, error ?? `HTTP ${status ?? '—'}`);
      }
    } else if (previous === 'pending' || previous === 'up') {
      state.status = 'pending';
    }

    await saveData(this.data);
    this.emit();
  }

  private notify(title: string, body = ''): void {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
  }

  private emit(): void {
    this.onChange(this.list());
  }

  dispose(): void {
    for (const id of [...this.timers.keys()]) this.stopTimer(id);
    void insecureTlsAgent.close();
  }
}
