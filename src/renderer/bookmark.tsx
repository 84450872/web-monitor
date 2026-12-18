import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { BookmarkFile, BookmarkFolder, BookmarkLink, NetworkType } from '../shared/types';
import './bookmark.css';

type Notice = { text: string; ok: boolean } | null;

function collectLinks(folder: BookmarkFolder): BookmarkLink[] {
  const result = [...folder.links];
  for (const child of folder.children) result.push(...collectLinks(child));
  return result;
}

function App() {
  const [file, setFile] = useState<BookmarkFile | null>(null);
  const [network, setNetwork] = useState<NetworkType>('互联网');
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const chooseFile = useCallback(async () => {
    setNotice(null);
    setBusy(true);
    try {
      const result = await window.bookmarkApi.parseBookmarks();
      setBusy(false);
      if (result.canceled) return;
      if (result.error) {
        setNotice({ text: result.error, ok: false });
        return;
      }
      if (result.file) {
        setFile(result.file);
        setChecked(new Set());
        setExpanded(new Set([result.file.root.id]));
      }
    } catch (e) {
      setBusy(false);
      setNotice({ text: `读取失败：${e instanceof Error ? e.message : String(e)}`, ok: false });
    }
  }, []);

  const importLinks = useCallback(async (links: BookmarkLink[], label: string) => {
    if (!links.length) return;
    setNotice(null);
    setBusy(true);
    try {
      const result = await window.bookmarkApi.importBookmarks(links, network);
      setBusy(false);
      const dup = result.duplicates ?? [];
      const dupText = dup.length ? `；重复跳过 ${dup.length} 个` : '';
      setNotice({
        text: `${label}：新增 ${result.added} 项，跳过 ${result.skipped} 项${dupText}`,
        ok: true,
      });
    } catch (e) {
      setBusy(false);
      setNotice({ text: `导入失败：${e instanceof Error ? e.message : String(e)}`, ok: false });
    }
  }, [network]);

  const toggleCheck = useCallback((id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allLinks = file ? collectLinks(file.root) : [];
  const checkedLinks = allLinks.filter((link) => checked.has(link.id));

  const renderFolder = (folder: BookmarkFolder, depth: number) => {
    const folderLinks = collectLinks(folder);
    const isOpen = expanded.has(folder.id);
    return (
      <div className="bm-folder" key={folder.id}>
        <div className="bm-folder-head" style={{ paddingLeft: depth * 18 }}>
          <button className="bm-twisty" onClick={() => toggleExpand(folder.id)} title="展开/折叠">
            {isOpen ? '▾' : '▸'}
          </button>
          <span className="bm-folder-name">📁 {folder.name}</span>
          <span className="bm-count">{folderLinks.length} 个网址</span>
          <button className="bm-mini primary" disabled={busy} onClick={() => void importLinks(folderLinks, `已导入文件夹「${folder.name}」`)}>
            导入此文件夹
          </button>
        </div>
        {isOpen && (
          <div className="bm-folder-body">
            {folder.links.map((link) => (
              <div className="bm-link" key={link.id}>
                <input type="checkbox" checked={checked.has(link.id)} onChange={() => toggleCheck(link.id)} />
                <a href={link.url} target="_blank" rel="noreferrer" className="bm-link-name" title={link.name}>
                  {link.name}
                </a>
                <span className="bm-link-url" title={link.url}>{link.url}</span>
                <button className="bm-mini" disabled={busy} onClick={() => void importLinks([link], '已导入网址')}>导入</button>
              </div>
            ))}
            {folder.children.map((child) => renderFolder(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bm-app">
      <header className="bm-header">
        <div>
          <h1>导入 HTML 收藏夹</h1>
          <p>从浏览器导出的收藏夹中批量添加监测项，自动去重</p>
        </div>
        <button className="bm-close" onClick={() => window.bookmarkApi.close()}>关闭</button>
      </header>

      <div className="bm-toolbar">
        <button className="bm-btn primary" disabled={busy} onClick={() => void chooseFile()}>
          {busy ? '读取中…' : file ? '重新选择文件' : '选择 HTML 文件'}
        </button>
        <label className="bm-network">
          网络分类
          <select value={network} onChange={(e) => setNetwork(e.target.value as NetworkType)}>
            <option value="互联网">互联网</option>
            <option value="政务外网">政务外网</option>
          </select>
        </label>
        {file && (
          <>
            <button className="bm-btn" disabled={busy} onClick={() => void importLinks(allLinks, '已导入全部网址')}>
              导入全部网址（{allLinks.length}）
            </button>
            <button className="bm-btn" disabled={busy || checkedLinks.length === 0} onClick={() => void importLinks(checkedLinks, '已导入勾选网址')}>
              导入勾选（{checkedLinks.length}）
            </button>
          </>
        )}
      </div>

      {notice && (
        <div className={`bm-notice ${notice.ok ? 'ok' : 'err'}`} onClick={() => setNotice(null)}>
          {notice.text}
        </div>
      )}

      {!file && (
        <div className="bm-empty">
          <div className="bm-empty-icon">📚</div>
          <p>请先选择浏览器导出的 HTML 收藏夹文件</p>
          <p className="bm-hint">支持谷歌、Edge、360 等浏览器导出的书签文件</p>
        </div>
      )}

      {file && (
        <div className="bm-tree">
          <div className="bm-file-info">
            <b>{file.fileName}</b>
            <span>共 {file.totalLinks} 个网址</span>
          </div>
          {renderFolder(file.root, 0)}
          {file.root.links.length === 0 && file.root.children.length === 0 && (
            <div className="bm-empty">该文件中没有可导入的网址。</div>
          )}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('bookmark-root')!).render(<App />);
