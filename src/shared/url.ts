/** 统一网址格式，用于保存和重复检测。 */
export function normalizeMonitorUrl(raw: string): string {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = `https://${value}`;

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return value;

    url.hash = '';
    url.hostname = url.hostname.toLowerCase();
    if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
      url.port = '';
    }
    url.pathname = url.pathname.replace(/\/{2,}/g, '/');
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.toString();
  } catch {
    return value;
  }
}

/** 重复检测使用规范化后的网址；忽略大小写主机、默认端口、末尾斜杠和hash。 */
export function monitorUrlKey(raw: string): string {
  return normalizeMonitorUrl(raw);
}
