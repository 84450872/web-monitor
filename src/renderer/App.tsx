import { useCallback, useEffect, useRef, useState } from 'react';
import type { MonitorItem, MonitorState, NetworkType, SoundStyle, TemplateResult } from '../shared/types';
import { monitorUrlKey, normalizeMonitorUrl } from '../shared/url';
import { playAlarmSound, SOUND_STYLE_LABELS, unlockAlarmAudio } from './sound';

type Form = {
  name: string;
  url: string;
  network: NetworkType;
  intervalSec: number;
  timeoutSec: number;
  method: 'GET' | 'HEAD';
  expectStatus: number;
  keyword: string;
  failThreshold: number;
  ignoreTls: boolean;
};

type NetworkFilter = '全部' | NetworkType;

const blank: Form = {
  name: '',
  url: '',
  network: '互联网',
  intervalSec: 60,
  timeoutSec: 10,
  method: 'GET',
  expectStatus: 0,
  keyword: '',
  failThreshold: 2,
  ignoreTls: false,
};

const statusText: Record<MonitorState['status'], string> = {
  up: '正常',
  down: '异常',
  pending: '检测中',
  paused: '已暂停',
};

function toForm(item: MonitorItem): Form {
  return {
    name: item.name,
    url: item.url,
    network: item.network === '政务外网' ? '政务外网' : '互联网',
    intervalSec: item.intervalSec,
    timeoutSec: item.timeoutSec,
    method: item.method,
    expectStatus: item.expectStatus,
    keyword: item.keyword,
    failThreshold: item.failThreshold,
    ignoreTls: item.ignoreTls === true,
  };
}

function formatTime(time: number | null): string {
  if (!time) return '—';
  return new Date(time).toLocaleTimeString('zh-CN', { hour12: false });
}

export default function App() {
  const [states, setStates] = useState<MonitorState[]>([]);
  const [form, setForm] = useState<Form>(blank);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('全部');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const [soundStyle, setSoundStyle] = useState<SoundStyle>('classic');
  const soundStyleRef = useRef<SoundStyle>('classic');
  const [customSound, setCustomSound] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const customSoundRef = useRef<{ dataUrl: string; fileName: string } | null>(null);
  const previousStatuses = useRef(new Map<string, MonitorState['status']>());

  const fireAlarm = useCallback(() => {
    playAlarmSound(soundStyleRef.current, customSoundRef.current?.dataUrl);
  }, []);

  const applyStates = useCallback((next: MonitorState[]) => {
    if (soundEnabledRef.current) {
      for (const state of next) {
        const previous = previousStatuses.current.get(state.item.id);
        if (previous && previous !== 'down' && state.status === 'down') fireAlarm();
      }
    }
    const currentIds = new Set(next.map((state) => state.item.id));
    for (const id of [...previousStatuses.current.keys()]) {
      if (!currentIds.has(id)) previousStatuses.current.delete(id);
    }
    for (const state of next) previousStatuses.current.set(state.item.id, state.status);
    setStates(next);
  }, [fireAlarm]);

  useEffect(() => {
    window.addEventListener('pointerdown', unlockAlarmAudio, { once: true });
    void window.api.list().then(applyStates);
    void window.api.getSoundSettings().then((settings) => {
      soundEnabledRef.current = settings.enabled;
      setSoundEnabled(settings.enabled);
      soundStyleRef.current = settings.style;
      setSoundStyle(settings.style);
      if (settings.dataUrl && settings.fileName) {
        const custom = { dataUrl: settings.dataUrl, fileName: settings.fileName };
        customSoundRef.current = custom;
        setCustomSound(custom);
      }
    });
    return window.api.onChange(applyStates);
  }, [applyStates]);

  async function toggleSound(): Promise<void> {
    const next = !soundEnabled;
    await window.api.setSoundEnabled(next);
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    if (next) fireAlarm();
  }

  async function changeSoundStyle(style: SoundStyle): Promise<void> {
    soundStyleRef.current = style;
    setSoundStyle(style);
    await window.api.setSoundStyle(style);
    if (style === 'custom') {
      if (customSoundRef.current) fireAlarm();
      else await pickCustomSound();
    } else {
      playAlarmSound(style);
    }
  }

  async function pickCustomSound(): Promise<void> {
    const result = await window.api.chooseSoundFile();
    if (result.canceled) {
      if (result.error) setNotice({ text: result.error, ok: false });
      return;
    }
    if (result.dataUrl && result.fileName) {
      const custom = { dataUrl: result.dataUrl, fileName: result.fileName };
      customSoundRef.current = custom;
      setCustomSound(custom);
      soundStyleRef.current = 'custom';
      setSoundStyle('custom');
      setNotice({ text: `已设置自定义报警音：${result.fileName}`, ok: true });
      playAlarmSound('custom', result.dataUrl);
    }
  }

  function previewSound(): void {
    playAlarmSound(soundStyleRef.current, customSoundRef.current?.dataUrl);
  }

  function setField<K extends keyof Form,>(key: K, value: Form[K]): void {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openAdd(): void {
    setForm(blank);
    setEditingId(null);
    setError('');
    setShowForm((v) => !v);
  }

  function openEdit(state: MonitorState): void {
    setForm(toForm(state.item));
    setEditingId(state.item.id);
    setError('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save(): Promise<void> {
    setError('');
    if (!form.name.trim() || !form.url.trim()) {
      setError('请填写名称和网址');
      return;
    }
    const url = normalizeMonitorUrl(form.url.trim());
    const duplicate = states.find((s) => s.item.id !== editingId && monitorUrlKey(s.item.url) === monitorUrlKey(url));
    if (duplicate) {
      setError(`网址重复：已存在于“${duplicate.item.name}”，请勿重复添加。`);
      return;
    }
    const common = {
      name: form.name.trim(),
      url,
      network: form.network,
      intervalSec: Math.max(5, form.intervalSec || 60),
      timeoutSec: Math.max(1, form.timeoutSec || 10),
      method: form.method,
      expectStatus: form.expectStatus,
      keyword: form.keyword.trim(),
      failThreshold: Math.max(1, form.failThreshold || 2),
      ignoreTls: form.ignoreTls,
    };

    let result;
    if (editingId) {
      const existing = states.find((s) => s.item.id === editingId);
      if (!existing) return;
      result = await window.api.update({
        ...common,
        id: editingId,
        enabled: existing.item.enabled,
        createdAt: existing.item.createdAt,
      });
    } else {
      result = await window.api.add({
        ...common,
        id: crypto.randomUUID(),
        enabled: true,
        createdAt: Date.now(),
      });
    }
    if (!result.ok) {
      setError(`${result.error ?? '保存失败'}${result.duplicateName ? `：${result.duplicateName}` : ''}`);
      return;
    }

    setForm(blank);
    setEditingId(null);
    setShowForm(false);
  }

  async function doExport(): Promise<void> {
    setNotice(null);
    const r: TemplateResult = await window.api.exportTemplate();
    if (r.canceled) return;
    if (r.ok) setNotice({ text: `已导出 ${r.path ?? '模板文件'}`, ok: true });
    else setNotice({ text: `导出失败：${r.error ?? '未知错误'}`, ok: false });
  }

  async function doImport(): Promise<void> {
    setNotice(null);
    const r: TemplateResult = await window.api.importTemplate();
    if (r.canceled) return;
    if (r.ok) {
      const duplicates = r.duplicates ?? [];
      const duplicateText = duplicates.length
        ? `；网址重复已跳过：${duplicates.slice(0, 5).join('、')}${duplicates.length > 5 ? ` 等 ${duplicates.length} 个` : ''}`
        : '';
      setNotice({
        text: `导入完成：新增 ${r.added ?? 0} 项，跳过 ${r.skipped ?? 0} 项${duplicateText}`,
        ok: duplicates.length === 0,
      });
      void window.api.list().then(applyStates);
    } else {
      setNotice({ text: `导入失败：${r.error ?? '未知错误'}`, ok: false });
    }
  }

  async function doDedupe(): Promise<void> {
    setNotice(null);
    const groups = new Map<string, MonitorState[]>();
    for (const state of states) {
      const key = monitorUrlKey(state.item.url);
      const group = groups.get(key) ?? [];
      group.push(state);
      groups.set(key, group);
    }
    const duplicateGroups = [...groups.values()].filter((group) => group.length > 1);
    if (!duplicateGroups.length) {
      setNotice({ text: '没有发现重复网址，无需去重。', ok: true });
      return;
    }

    const details = duplicateGroups.slice(0, 5).map((group, index) => {
      const keep = group[0].item;
      return `${index + 1}. 保留：${keep.name}\n   ${keep.url}\n   删除后续重复项：${group.length - 1} 项`;
    }).join('\n\n');
    const more = duplicateGroups.length > 5 ? `\n\n另有 ${duplicateGroups.length - 5} 组重复网址未展开显示。` : '';
    const confirmed = window.confirm(`确定按网址一键去重吗？将保留以下网址：\n\n${details}${more}\n\n重复项及其历史记录会被永久删除，此操作不可撤销。`);
    if (!confirmed) return;
    try {
      const result = await window.api.dedupe();
      if (!result.removed) {
        setNotice({ text: '没有发现重复网址，无需去重。', ok: true });
        return;
      }
      const duplicateText = result.duplicates.slice(0, 5).join('、');
      setNotice({
        text: `去重完成：已删除 ${result.removed} 个重复监测项${duplicateText ? `（${duplicateText}${result.duplicates.length > 5 ? ' 等' : ''}）` : ''}。`,
        ok: true,
      });
    } catch (e) {
      setNotice({ text: `去重失败：${e instanceof Error ? e.message : String(e)}`, ok: false });
    }
  }

  const up = states.filter((s) => s.status === 'up').length;
  const down = states.filter((s) => s.status === 'down').length;
  const internetCount = states.filter((s) => s.item.network !== '政务外网').length;
  const govCount = states.length - internetCount;
  const statusOrder: Record<MonitorState['status'], number> = { down: 0, pending: 1, up: 2, paused: 3 };
  const sortedStates = [...states].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
  const visibleStates = networkFilter === '全部'
    ? sortedStates
    : sortedStates.filter((state) => (state.item.network ?? '互联网') === networkFilter);
  const duplicatePreview = showForm && form.url.trim()
    ? states.find((s) => s.item.id !== editingId && monitorUrlKey(s.item.url) === monitorUrlKey(form.url))
    : undefined;

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>网页监测</h1>
          <p>本地桌面版 · 数据仅保存在本机</p>
        </div>
        <div className="header-right">
          <span className="stat"><b>{states.length}</b> 个项目</span>
          <span className="stat good"><b>{up}</b> 正常</span>
          <span className="stat bad"><b>{down}</b> 异常</span>
          <button title="临时暂停全部监测，保留启用状态" onClick={() => void window.api.pauseAll()}>⏸ 一键暂停</button>
          <button title="开始全部监测" onClick={() => void window.api.startAll()}>▶ 一键开始</button>
          <button title="停止并停用全部监测项" onClick={() => void window.api.stopAll()}>⏹ 一键停止</button>
          <button title="导出所有监测项为 Excel 模板" onClick={() => void doExport()}>⬇ 导出 Excel</button>
          <button title="从 Excel 模板导入监测项" onClick={() => void doImport()}>⬆ 导入 Excel</button>
          <button title="从浏览器 HTML 收藏夹导入（全部/文件夹/单网址）" onClick={() => void window.api.openBookmarkImport()}>📚 导入收藏夹</button>
          <button title="保留第一条，删除后续重复网址的监测项" onClick={() => void doDedupe()}>网址去重</button>
          <button className={soundEnabled ? 'sound-on' : ''} title="网站发生新异常时播放报警声" onClick={() => void toggleSound()}>
            {soundEnabled ? '🔔 报警声开' : '🔕 报警声关'}
          </button>
          <select
            className="sound-style"
            title="报警声音风格"
            value={soundStyle}
            onChange={(e) => void changeSoundStyle(e.target.value as SoundStyle)}
          >
            {(Object.keys(SOUND_STYLE_LABELS) as SoundStyle[]).map((key) => (
              <option key={key} value={key}>{SOUND_STYLE_LABELS[key]}</option>
            ))}
          </select>
          {soundStyle === 'custom' && (
            <button title="选择本地音频文件作为报警声" onClick={() => void pickCustomSound()}>
              {customSound ? `🎵 ${customSound.fileName}` : '选择音频文件'}
            </button>
          )}
          <button title="试听报警声" onClick={previewSound}>试听</button>
          <button title="显示/隐藏桌面猫猫" onClick={() => void window.api.togglePet()}>🐱 猫猫</button>
          <button title="关于、联系方式与赞助" onClick={() => void window.api.openAbout('about')}>关于</button>
          <button title="检查在线更新" onClick={() => void window.api.openAbout('update')}>检查更新</button>
          <button className="primary" onClick={openAdd}>{showForm ? '收起' : '+ 添加监测'}</button>
        </div>
      </header>

      {notice && (
        <div className={`notice ${notice.ok ? 'ok' : 'err'}`} onClick={() => setNotice(null)}>
          {notice.text}
        </div>
      )}

      <div className="filter-bar">
        <span>网络分类</span>
        <button className={networkFilter === '全部' ? 'active' : ''} onClick={() => setNetworkFilter('全部')}>全部 {states.length}</button>
        <button className={networkFilter === '互联网' ? 'active' : ''} onClick={() => setNetworkFilter('互联网')}>互联网 {internetCount}</button>
        <button className={networkFilter === '政务外网' ? 'active' : ''} onClick={() => setNetworkFilter('政务外网')}>政务外网 {govCount}</button>
      </div>

      {showForm && (
        <section className="panel form">
          <div className="form-title">{editingId ? '编辑监测项' : '新增监测项'}</div>
          <div className="grid">
            <label>
              <span>名称</span>
              <input value={form.name} placeholder="例如：公司官网" onChange={(e) => setField('name', e.target.value)} />
            </label>
            <label>
              <span>网址</span>
              <input value={form.url} placeholder="https://example.com" onChange={(e) => setField('url', e.target.value)} />
              {duplicatePreview && (
                <small className="duplicate-hint">网址重复：已存在于“{duplicatePreview.item.name}”</small>
              )}
            </label>
            <label>
              <span>网络分类</span>
              <select value={form.network} onChange={(e) => setField('network', e.target.value as NetworkType)}>
                <option value="互联网">互联网</option>
                <option value="政务外网">政务外网</option>
              </select>
            </label>
            <label>
              <span>检测间隔（秒）</span>
              <input type="number" min="5" value={form.intervalSec} onChange={(e) => setField('intervalSec', Number(e.target.value))} />
            </label>
            <label>
              <span>超时（秒）</span>
              <input type="number" min="1" value={form.timeoutSec} onChange={(e) => setField('timeoutSec', Number(e.target.value))} />
            </label>
            <label>
              <span>请求方法</span>
              <select value={form.method} onChange={(e) => setField('method', e.target.value as Form['method'])}>
                <option value="GET">GET</option>
                <option value="HEAD">HEAD</option>
              </select>
            </label>
            <label>
              <span>期望状态码（0 = 任意 2xx）</span>
              <input type="number" min="0" value={form.expectStatus} onChange={(e) => setField('expectStatus', Number(e.target.value))} />
            </label>
            <label>
              <span>包含关键词（可选）</span>
              <input value={form.keyword} placeholder="留空则不检查正文" onChange={(e) => setField('keyword', e.target.value)} />
            </label>
            <label>
              <span>连续失败次数才告警</span>
              <input type="number" min="1" value={form.failThreshold} onChange={(e) => setField('failThreshold', Number(e.target.value))} />
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={form.ignoreTls} onChange={(e) => setField('ignoreTls', e.target.checked)} />
              <span>忽略 HTTPS 证书校验（仅用于确认可信的内网/自签名证书网站）</span>
            </label>
          </div>
          {error && <p className="error">{error}</p>}
          <div className="form-actions">
            <button className="primary" onClick={() => void save()}>{editingId ? '保存修改' : '添加'}</button>
            <button onClick={() => { setShowForm(false); setEditingId(null); }}>取消</button>
          </div>
        </section>
      )}

      <section className="cards">
        {states.length === 0 && (
          <div className="empty">还没有监测项，点击右上角「添加监测」开始。</div>
        )}
        {states.length > 0 && visibleStates.length === 0 && (
          <div className="empty">当前分类下没有监测项。</div>
        )}
        {visibleStates.map((state) => {
          const result = state.lastResult;
          return (
            <article key={state.item.id} className="card">
              <div className="card-top">
                <span className={`badge ${state.status}`}>{statusText[state.status]}</span>
                <span className={`network-tag ${state.item.network === '政务外网' ? 'gov' : 'internet'}`}>
                  {state.item.network ?? '互联网'}
                </span>
                <h2>{state.item.name}</h2>
                <a className="url" href={state.item.url} target="_blank" rel="noreferrer" title={state.item.url}>
                  {state.item.url}
                </a>
                <div className="actions">
                  <button onClick={() => void window.api.checkNow(state.item.id)}>立即检测</button>
                  <button onClick={() => void window.api.toggle(state.item.id, !state.item.enabled)}>
                    {state.item.enabled ? '暂停' : '启用'}
                  </button>
                  <button onClick={() => openEdit(state)}>编辑</button>
                  <button className="danger" onClick={() => void window.api.remove(state.item.id)}>删除</button>
                </div>
              </div>
              <div className="metrics">
                <span>HTTP <b>{result?.status ?? '—'}</b></span>
                <span>耗时 <b>{result?.latencyMs != null ? `${result.latencyMs} ms` : '—'}</b></span>
                <span>检测于 <b>{formatTime(result?.time ?? null)}</b></span>
                <span>间隔 <b>{state.item.intervalSec}s</b></span>
                {state.item.keyword && <span>关键词 <b>{state.item.keyword}</b></span>}
                {state.item.ignoreTls && <span title="该监测项未校验 HTTPS 证书">证书 <b>跳过校验</b></span>}
                {state.consecutiveFails > 0 && (
                  <span className="fails">连续失败 {state.consecutiveFails}</span>
                )}
              </div>
              {result?.error && <p className="error-line">{result.error}</p>}
              <div className="history" title="最近 30 次检测结果">
                {state.history.slice(-30).map((check, index) => (
                  <i
                    key={index}
                    className={check.ok ? 'ok' : 'bad'}
                    title={`${formatTime(check.time)} · ${check.ok ? '正常' : '异常'}`}
                  />
                ))}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
