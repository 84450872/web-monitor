import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { UpdateCheckResult, UpdateSettings } from '../shared/types';
import './about.css';

type Tab = 'about' | 'sponsor' | 'update';

const TABS: { key: Tab; label: string }[] = [
  { key: 'about', label: '关于' },
  { key: 'sponsor', label: '赞助支持' },
  { key: 'update', label: '在线更新' },
];

const CONTACT_EMAIL = '717163616@qq.com';

function App() {
  const [tab, setTab] = useState<Tab>('about');
  const [settings, setSettings] = useState<UpdateSettings>({ updateUrl: '', currentVersion: '0.1.0' });
  const [urlDraft, setUrlDraft] = useState('');
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [savedTip, setSavedTip] = useState(false);

  useEffect(() => {
    const off = window.aboutApi.onTab((next) => setTab(next));
    void window.aboutApi.getUpdateSettings().then((value) => {
      setSettings(value);
      setUrlDraft(value.updateUrl);
    });
    return off;
  }, []);

  async function saveUrl(): Promise<void> {
    await window.aboutApi.setUpdateUrl(urlDraft);
    setSettings((prev) => ({ ...prev, updateUrl: urlDraft.trim() }));
    setSavedTip(true);
    setTimeout(() => setSavedTip(false), 2000);
  }

  async function check(): Promise<void> {
    setChecking(true);
    setResult(null);
    try {
      setResult(await window.aboutApi.checkUpdate());
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="ab-app">
      <div className="ab-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            className={tab === item.key ? 'active' : ''}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
        <button className="ab-close" title="关闭窗口" onClick={() => window.aboutApi.close()}>关闭</button>
      </div>

      {tab === 'about' && (
        <section className="ab-panel">
          <div className="ab-hero">
            <div className="ab-logo">网页监测</div>
            <h1>网页监测 · 桌面猫猫</h1>
            <p>本地桌面版网站可用性监测工具，数据仅保存在本机。</p>
            <span className="ab-version">当前版本 v{settings.currentVersion}</span>
          </div>
          <div className="ab-card">
            <h2>联系方式</h2>
            <p>使用中有问题、建议或想法，欢迎通过邮箱联系作者。</p>
            <div className="ab-contact">
              <span className="ab-email">{CONTACT_EMAIL}</span>
              <button onClick={() => void window.aboutApi.openExternal(`mailto:${CONTACT_EMAIL}`)}>发送邮件</button>
            </div>
          </div>
          <div className="ab-card">
            <h2>功能简介</h2>
            <ul className="ab-list">
              <li>定时检测网址的 HTTP 状态、响应耗时、关键词与超时</li>
              <li>连续失败告警、恢复提醒、报警声（多种预设与自定义音频）</li>
              <li>互联网 / 政务外网分类、Excel 模板与 HTML 收藏夹导入</li>
              <li>桌面猫猫实时展示监测状态，支持互动与拖拽</li>
            </ul>
          </div>
        </section>
      )}

      {tab === 'sponsor' && (
        <section className="ab-panel ab-sponsor">
          <div className="ab-hero">
            <h1>赞助支持</h1>
            <p>如果这款工具帮到了你，欢迎扫码支持作者的后续开发与维护。</p>
          </div>
          <div className="ab-qr-grid">
            <div className="ab-qr-card">
              <img src="./sponsor-alipay.jpg" alt="支付宝收款码" />
              <div className="ab-qr-label">支付宝</div>
              <div className="ab-qr-hint">打开支付宝扫一扫</div>
            </div>
            <div className="ab-qr-card">
              <img src="./sponsor-wechat.png" alt="微信收款码" />
              <div className="ab-qr-label">微信支付</div>
              <div className="ab-qr-hint">打开微信扫一扫</div>
            </div>
          </div>
          <div className="ab-card ab-thanks">感谢你的支持。</div>
        </section>
      )}

      {tab === 'update' && (
        <section className="ab-panel">
          <div className="ab-hero">
            <h1>在线更新</h1>
            <p>当前版本 v{settings.currentVersion}。填写更新清单地址后即可检查并获取新版本。</p>
          </div>
          <div className="ab-card">
            <h2>更新地址</h2>
            <div className="ab-url-row">
              <input
                type="url"
                placeholder="https://example.com/web-monitor/update.json"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
              />
              <button onClick={() => void saveUrl()}>保存</button>
            </div>
            {savedTip && <p className="ab-tip ok">更新地址已保存</p>}
            <details className="ab-help">
              <summary>更新清单（update.json）格式说明</summary>
              <pre>{`{
  "version": "0.2.0",
  "downloadUrl": "https://你的服务器/Web Monitor Setup 0.2.0.exe",
  "notes": "本次更新说明",
  "publishedAt": "2026-12-18"
}`}</pre>
              <p>把该文件放到可公开访问的网址，填入上方地址并保存。检查更新时会比对版本号，发现新版本后可一键打开下载页面。</p>
            </details>
          </div>
          <div className="ab-card">
            <button className="ab-primary" disabled={checking} onClick={() => void check()}>
              {checking ? '正在检查…' : '检查更新'}
            </button>
            {result && (
              <div className={`ab-result ${result.ok ? (result.hasUpdate ? 'update' : 'ok') : 'err'}`}>
                {!result.ok && <p>检查失败：{result.error}</p>}
                {result.ok && !result.hasUpdate && <p>当前已是最新版本（v{result.currentVersion}）。</p>}
                {result.ok && result.hasUpdate && (
                  <>
                    <h3>发现新版本 v{result.latestVersion}</h3>
                    {result.publishedAt && <p>发布日期：{result.publishedAt}</p>}
                    {result.notes && <p className="ab-notes">{result.notes}</p>}
                    <button className="ab-primary" onClick={() => void window.aboutApi.openDownload(result.downloadUrl ?? '')}>
                      下载并安装
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

createRoot(document.getElementById('about-root')!).render(<App />);
