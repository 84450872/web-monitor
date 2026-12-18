export type CheckStatus = 'pending' | 'up' | 'down' | 'paused';
export type NetworkType = '互联网' | '政务外网';

// 报警音风格：四种内置预设 + 本地自定义音频文件
export type SoundStyle = 'classic' | 'chime' | 'rapid' | 'siren' | 'custom';

export interface SoundSettings {
  enabled: boolean;
  style: SoundStyle;
  // 自定义音频文件完整路径（仅 style === 'custom' 时有效）
  path?: string;
}

export interface MonitorItem {
  // 网络分类，旧数据默认按“互联网”处理
  network?: NetworkType;
  id: string;
  name: string;
  url: string;
  intervalSec: number;
  timeoutSec: number;
  method: 'GET' | 'HEAD';
  // 0 表示接受任意 2xx；非 0 表示必须精确匹配该状态码
  expectStatus: number;
  // 非空时要求响应正文包含该关键词
  keyword: string;
  // 连续失败达到该次数才判定为 down，避免单次抖动误报
  failThreshold: number;
  enabled: boolean;
  // 仅对证书不受信任或域名不匹配的内网 HTTPS 站点开启
  ignoreTls?: boolean;
  createdAt: number;
}

export interface CheckResult {
  time: number;
  ok: boolean;
  status: number | null;
  latencyMs: number | null;
  error: string | null;
}

export interface MonitorState {
  item: MonitorItem;
  lastResult: CheckResult | null;
  consecutiveFails: number;
  history: CheckResult[];
  status: CheckStatus;
}

export interface AppData {
  items: MonitorItem[];
  history: Record<string, CheckResult[]>;
  // 全局临时暂停标记；重启后仍保持暂停
  paused?: boolean;
}

export interface SaveResult {
  ok: boolean;
  error?: string;
  duplicateName?: string;
}

export interface DedupeResult {
  removed: number;
  duplicates: string[];
}

// HTML 收藏夹解析结果（Netscape 书签格式）
export interface BookmarkLink {
  id: string;
  name: string;
  url: string;
}

export interface BookmarkFolder {
  id: string;
  name: string;
  links: BookmarkLink[];
  children: BookmarkFolder[];
}

export interface BookmarkFile {
  fileName: string;
  root: BookmarkFolder;
  totalLinks: number;
}

// 导入/导出操作的结果
export interface TemplateResult {
  ok: boolean;
  canceled: boolean;
  added?: number;
  skipped?: number;
  duplicates?: string[];
  path?: string;
  error?: string;
}

// 在线更新：更新清单（update.json）格式
export interface UpdateManifest {
  version: string;
  downloadUrl: string;
  notes?: string;
  publishedAt?: string;
  mandatory?: boolean;
}

export interface UpdateSettings {
  updateUrl: string;
  currentVersion: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion?: string;
  notes?: string;
  publishedAt?: string;
  downloadUrl?: string;
  error?: string;
}
