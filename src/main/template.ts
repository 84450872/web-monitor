import { dialog } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { MonitorItem, NetworkType, TemplateResult } from '../shared/types';

const COLUMNS = [
  { key: 'name', header: '名称', width: 24 },
  { key: 'url', header: '网址', width: 46 },
  { key: 'network', header: '网络分类', width: 14 },
  { key: 'intervalSec', header: '检测间隔（秒）', width: 16 },
  { key: 'timeoutSec', header: '超时（秒）', width: 14 },
  { key: 'method', header: '请求方法', width: 12 },
  { key: 'expectStatus', header: '期望状态码', width: 14 },
  { key: 'keyword', header: '包含关键词', width: 28 },
  { key: 'failThreshold', header: '连续失败次数', width: 16 },
  { key: 'enabled', header: '启用', width: 10 },
  { key: 'ignoreTls', header: '忽略证书校验', width: 18 },
] as const;

type ColumnKey = (typeof COLUMNS)[number]['key'];

function parseNetwork(value: string | undefined): NetworkType {
  const text = String(value ?? '').trim();
  return /政务外网|外网|内网/.test(text) ? '政务外网' : '互联网';
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if ('text' in value) return String(value.text ?? '').trim();
    if ('result' in value) return String(value.result ?? '').trim();
    if (value instanceof Date) return value.toISOString();
  }
  return String(value).trim();
}

/** 导出为带中文表头的 Excel 模板 */
export async function exportTemplate(items: MonitorItem[]): Promise<TemplateResult> {
  const date = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: '导出监测模板',
    defaultPath: `监测模板-${date}.xlsx`,
    filters: [{ name: 'Excel 模板', extensions: ['xlsx'] }],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };

  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Web Monitor';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet('监测模板');

    sheet.columns = COLUMNS.map((column) => ({ header: column.header, key: column.key, width: column.width }));
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: 'A1', to: 'K1' };

    const header = sheet.getRow(1);
    header.height = 26;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFBFDBFE' } },
        left: { style: 'thin', color: { argb: 'FFBFDBFE' } },
        bottom: { style: 'thin', color: { argb: 'FFBFDBFE' } },
        right: { style: 'thin', color: { argb: 'FFBFDBFE' } },
      };
    });

    for (const item of items) {
      const row = sheet.addRow({
        name: item.name,
        url: item.url,
        network: item.network ?? '互联网',
        intervalSec: item.intervalSec,
        timeoutSec: item.timeoutSec,
        method: item.method,
        expectStatus: item.expectStatus,
        keyword: item.keyword,
        failThreshold: item.failThreshold,
        enabled: item.enabled ? '是' : '否',
        ignoreTls: item.ignoreTls ? '是' : '否',
      });
      row.height = 22;
      row.eachCell((cell) => {
        cell.alignment = { vertical: 'middle', wrapText: false };
        cell.border = {
          bottom: { style: 'hair', color: { argb: 'FFE5E7EB' } },
        };
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    await fs.writeFile(filePath, Buffer.from(buffer));
    return { ok: true, canceled: false, path: filePath };
  } catch (e) {
    return { ok: false, canceled: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 导入 Excel 模板 */
export async function importTemplate(): Promise<TemplateResult & { items?: MonitorItem[] }> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '导入监测模板',
    filters: [{ name: 'Excel 模板', extensions: ['xlsx'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths.length) return { ok: false, canceled: true };

  try {
    const filePath = filePaths[0];
    const raw = await fs.readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    if (extension !== '.xlsx') throw new Error('请选择 .xlsx 格式的 Excel 模板');

    const items = await readExcelTemplate(raw);
    if (!items.length) throw new Error('模板中没有可导入的监测项');
    return { ok: true, canceled: false, items };
  } catch (e) {
    return { ok: false, canceled: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function readExcelTemplate(buffer: Buffer): Promise<MonitorItem[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<ExcelJS.Workbook['xlsx']['load']>[0]);
  {
    const sheet = workbook.getWorksheet('监测模板') ?? workbook.worksheets[0];
    if (!sheet) throw new Error('Excel 文件中没有工作表');

    const headerMap = new Map<string, ColumnKey>();
    const headers = sheet.getRow(1);
    headers.eachCell((cell) => {
      const text = cellText(cell.value).replace(/\s/g, '');
      const match = COLUMNS.find((column) => column.header.replace(/\s/g, '') === text || column.key.toLowerCase() === text.toLowerCase());
      if (match) headerMap.set(cell.col.toString(), match.key);
    });
    if (![...headerMap.values()].includes('name') || ![...headerMap.values()].includes('url')) {
      throw new Error('Excel 表头不正确：至少需要“名称”和“网址”两列');
    }

    const items: MonitorItem[] = [];
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
      const row = sheet.getRow(rowNumber);
      const values = new Map<ColumnKey, string>();
      headerMap.forEach((key, columnNumber) => values.set(key, cellText(row.getCell(Number(columnNumber)).value)));
      const name = values.get('name') ?? '';
      const url = values.get('url') ?? '';
      if (!name && !url) continue;
      const enabledText = (values.get('enabled') ?? '是').toLowerCase();
      items.push({
        id: '',
        name,
        url,
        network: parseNetwork(values.get('network')),
        intervalSec: Number(values.get('intervalSec')) || 60,
        timeoutSec: Number(values.get('timeoutSec')) || 10,
        method: (values.get('method') ?? 'GET').toUpperCase() === 'HEAD' ? 'HEAD' : 'GET',
        expectStatus: Number(values.get('expectStatus')) || 0,
        keyword: values.get('keyword') ?? '',
        failThreshold: Number(values.get('failThreshold')) || 2,
        enabled: !['否', 'false', '0', '禁用', '暂停'].includes(enabledText),
        ignoreTls: ['是', 'true', '1', '忽略'].includes((values.get('ignoreTls') ?? '').toLowerCase()),
        createdAt: 0,
      });
    }
    return items;
  }
}
