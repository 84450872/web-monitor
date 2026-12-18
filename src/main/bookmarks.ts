import { dialog } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { BookmarkFile, BookmarkFolder, BookmarkLink } from '../shared/types';

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_full, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_full, dec: string) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/gi, '&');
}

function stripTags(text: string): string {
  return text.replace(/<[^>]*>/g, '');
}

function extractHref(attrs: string): string {
  const match =
    attrs.match(/HREF\s*=\s*"([^"]*)"/i) ||
    attrs.match(/HREF\s*=\s*'([^']*)'/i) ||
    attrs.match(/HREF\s*=\s*([^\s>]+)/i);
  return match ? decodeEntities(match[1]).trim() : '';
}

function decodeBuffer(buffer: Buffer): string {
  const head = buffer.subarray(0, 2048).toString('latin1');
  const charsetMatch = head.match(/charset\s*=\s*["']?([\w-]+)/i);
  const charset = (charsetMatch?.[1] ?? 'utf-8').toLowerCase();
  try {
    if (/gbk|gb2312|gb18030/.test(charset)) return new TextDecoder('gb18030').decode(buffer);
    return new TextDecoder('utf-8').decode(buffer);
  } catch {
    return buffer.toString('utf8');
  }
}

function countLinks(folder: BookmarkFolder): number {
  return folder.links.length + folder.children.reduce((sum, child) => sum + countLinks(child), 0);
}

/** 解析 Netscape 书签格式的 HTML（Chrome / Edge / 360 等浏览器导出的收藏夹） */
export function parseBookmarksHtml(html: string, fileName: string): BookmarkFile {
  let seq = 0;
  const makeId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

  const root: BookmarkFolder = { id: makeId('root'), name: fileName, links: [], children: [] };
  const stack: BookmarkFolder[] = [root];
  let pendingFolder: string | null = null;

  const tokenRe = /<H3\b([^>]*)>([\s\S]*?)<\/H3>|<A\b([^>]*)>([\s\S]*?)<\/A>|<DL\b[^>]*>|<\/DL\s*>/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(html)) !== null) {
    const token = match[0];
    if (/^<H3/i.test(token)) {
      pendingFolder = decodeEntities(stripTags(match[2] ?? '')).trim() || '未命名文件夹';
    } else if (/^<A/i.test(token)) {
      const url = extractHref(match[3] ?? '');
      if (!url || !/^https?:\/\//i.test(url)) continue;
      const name = decodeEntities(stripTags(match[4] ?? '')).trim() || url;
      const link: BookmarkLink = { id: makeId('link'), name, url };
      stack[stack.length - 1].links.push(link);
    } else if (/^<DL/i.test(token)) {
      if (pendingFolder !== null) {
        const folder: BookmarkFolder = {
          id: makeId('folder'),
          name: pendingFolder,
          links: [],
          children: [],
        };
        stack[stack.length - 1].children.push(folder);
        stack.push(folder);
        pendingFolder = null;
      }
    } else if (/^<\/DL/i.test(token)) {
      if (stack.length > 1) stack.pop();
    }
  }

  return { fileName, root, totalLinks: countLinks(root) };
}

/** 弹出文件对话框，读取并解析 HTML 收藏夹文件 */
export async function chooseBookmarkFile(): Promise<
  { canceled: boolean; file?: BookmarkFile; error?: string }
> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '选择浏览器收藏夹 HTML 文件',
    filters: [
      { name: 'HTML 收藏夹', extensions: ['html', 'htm'] },
      { name: '所有文件', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (canceled || !filePaths.length) return { canceled: true };

  try {
    const filePath = filePaths[0];
    const buffer = await fs.readFile(filePath);
    const html = decodeBuffer(buffer);
    const file = parseBookmarksHtml(html, path.basename(filePath));
    if (file.totalLinks === 0) {
      return { canceled: false, error: '没有在文件中发现可导入的网址（仅支持 http/https 链接）' };
    }
    return { canceled: false, file };
  } catch (e) {
    return { canceled: false, error: e instanceof Error ? e.message : String(e) };
  }
}
