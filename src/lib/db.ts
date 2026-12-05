import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AppSettings, Bean, BrewRecord } from '../types';
import { consumedG } from './beanStatus';

interface CoffeeDB extends DBSchema {
  beans: {
    key: string;
    value: Bean;
  };
  brews: {
    key: string;
    value: BrewRecord;
    indexes: { 'by-createdAt': string };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
  fieldOptions: {
    key: string;
    value: { key: string; values: string[] };
  };
}

let dbPromise: Promise<IDBPDatabase<CoffeeDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<CoffeeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CoffeeDB>('coffee-log-lite', 3, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('beans')) {
          db.createObjectStore('beans', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('brews')) {
          const store = db.createObjectStore('brews', { keyPath: 'id' });
          store.createIndex('by-createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('fieldOptions')) {
          db.createObjectStore('fieldOptions', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveBean(bean: Bean): Promise<void> {
  await (await getDB()).put('beans', bean);
}

export async function listBeans(): Promise<Bean[]> {
  return (await getDB()).getAll('beans');
}

export async function saveBrew(brew: BrewRecord): Promise<void> {
  await (await getDB()).put('brews', brew);
}

export async function deleteBrew(id: string): Promise<void> {
  await (await getDB()).delete('brews', id);
}

export async function listBrews(): Promise<BrewRecord[]> {
  return (await getDB()).getAllFromIndex('brews', 'by-createdAt');
}

/** 删除豆子：只删豆子本身，冲煮记录保留（beanId 置空，历史里仍按记录的豆名快照显示）。 */
export async function deleteBean(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['beans', 'brews'], 'readwrite');
  await tx.objectStore('beans').delete(id);
  const brews = await tx.objectStore('brews').getAll();
  for (const brew of brews) {
    if (brew.beanId === id) {
      brew.beanId = undefined;
      await tx.objectStore('brews').put(brew);
    }
  }
  await tx.done;
}

export interface ExportedBean extends Omit<Bean, 'photoBlob' | 'remainingG'> {
  photoDataUrl?: string;
}

export interface ExportPayload {
  version: number;
  exportedAt: string;
  beans: ExportedBean[];
  brews: BrewRecord[];
  fieldOptions?: Record<string, string[]>;
}

async function blobToDataUrl(blob?: Blob): Promise<string | undefined> {
  if (!blob) return undefined;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

function dataUrlToBlob(dataUrl?: string): Blob | undefined {
  if (!dataUrl || !dataUrl.includes(',')) return undefined;
  const [header, content] = dataUrl.split(',');
  const mime = header.match(/^data:([^;]+)/)?.[1] ?? 'application/octet-stream';
  const binary = atob(content);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function validateSourced(value: unknown, label: string, numeric = false): void {
  if (value === undefined) return;
  if (!isRecord(value) || !['stated', 'inferred', 'ai'].includes(String(value.source))) {
    throw new Error(`${label} 的来源字段格式不正确`);
  }
  if (numeric ? typeof value.value !== 'number' || !Number.isFinite(value.value) || value.value < 0 : typeof value.value !== 'string') {
    throw new Error(`${label} 的内容格式不正确`);
  }
}

export function validateExportPayload(data: unknown): asserts data is ExportPayload {
  if (!isRecord(data) || typeof data.version !== 'number' || !Number.isInteger(data.version) || data.version < 1 || data.version > 3) {
    throw new Error('备份版本不受支持');
  }
  if (!Array.isArray(data.beans) || !Array.isArray(data.brews) || data.beans.length > 10000 || data.brews.length > 50000) {
    throw new Error('文件格式不正确：缺少 beans 或 brews 数组，或记录数量异常');
  }
  const beanIds = new Set<string>();
  for (const [index, item] of data.beans.entries()) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim() || typeof item.country !== 'string' || !validDate(item.createdAt)) {
      throw new Error(`第 ${index + 1} 包豆子的必填字段无效`);
    }
    if (beanIds.has(item.id)) throw new Error(`豆子 ID 重复：${item.id}`);
    beanIds.add(item.id);
    for (const key of ['price', 'purchaseWeightG', 'adjustmentG', 'restDays', 'remainingG']) {
      const value = item[key];
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || (key !== 'adjustmentG' && value < 0))) {
        throw new Error(`第 ${index + 1} 包豆子的 ${key} 不是有效数字`);
      }
    }
    if (item.flavorNotes !== undefined && (!Array.isArray(item.flavorNotes) || item.flavorNotes.some((note) => typeof note !== 'string'))) {
      throw new Error(`第 ${index + 1} 包豆子的风味标签格式不正确`);
    }
    if (item.photoDataUrl !== undefined) {
      if (typeof item.photoDataUrl !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+={0,2}$/i.test(item.photoDataUrl)) {
        throw new Error(`第 ${index + 1} 包豆子的照片不是有效的图片 data URL`);
      }
      try {
        const photo = dataUrlToBlob(item.photoDataUrl);
        if (!photo || photo.size === 0 || photo.size > 8 * 1024 * 1024) throw new Error('照片为空或超过 8MB');
      } catch (error) {
        throw new Error(`第 ${index + 1} 包豆子的照片损坏：${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  const brewIds = new Set<string>();
  for (const [index, item] of data.brews.entries()) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || !['lazy', 'pro'].includes(String(item.mode)) || typeof item.rawText !== 'string' || !validDate(item.createdAt)) {
      throw new Error(`第 ${index + 1} 条冲煮记录的必填字段无效`);
    }
    if (brewIds.has(item.id)) throw new Error(`冲煮记录 ID 重复：${item.id}`);
    brewIds.add(item.id);
    if (item.beanId !== undefined && typeof item.beanId !== 'string') throw new Error(`第 ${index + 1} 条记录的 beanId 无效`);
    validateSourced(item.beanName, `第 ${index + 1} 条记录的豆名`);
    for (const key of ['doseG', 'waterG', 'tempC']) validateSourced(item[key], `第 ${index + 1} 条记录的 ${key}`, true);
    for (const key of ['ratio', 'method', 'flavor', 'grindSize', 'brewTime']) validateSourced(item[key], `第 ${index + 1} 条记录的 ${key}`);
    if (item.pourStages !== undefined) {
      if (!Array.isArray(item.pourStages) || item.pourStages.length > 6 || item.pourStages.some((stage) => (
        !isRecord(stage) || typeof stage.waterG !== 'number' || !Number.isFinite(stage.waterG) || stage.waterG < 0
        || typeof stage.timeSec !== 'number' || !Number.isFinite(stage.timeSec) || stage.timeSec < 0
      ))) throw new Error(`第 ${index + 1} 条记录的分段注水格式不正确`);
    }
  }
  if (data.fieldOptions !== undefined) {
    if (!isRecord(data.fieldOptions) || Object.values(data.fieldOptions).some((values) => !Array.isArray(values) || values.some((value) => typeof value !== 'string'))) {
      throw new Error('自定义选项格式不正确');
    }
  }
}

export async function exportAll(): Promise<ExportPayload> {
  const db = await getDB();
  const beans = await db.getAll('beans');
  const exported: ExportedBean[] = [];
  for (const bean of beans) {
    const { photoBlob, ...rest } = bean;
    delete rest.remainingG;
    exported.push({ ...rest, photoDataUrl: await blobToDataUrl(photoBlob) });
  }
  const optionRecords = await db.getAll('fieldOptions');
  const fieldOptions: Record<string, string[]> = {};
  for (const record of optionRecords) fieldOptions[record.key] = record.values;
  const payload: ExportPayload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    beans: exported,
    brews: await db.getAll('brews'),
    fieldOptions,
  };
  validateExportPayload(payload);
  return payload;
}

const DEFAULT_OPTIONS: Record<string, string[]> = {
  country: ['埃塞俄比亚', '肯尼亚', '哥伦比亚', '巴西', '危地马拉', '巴拿马', '哥斯达黎加', '秘鲁', '印尼', '越南', '中国'],
  process: ['日晒', '水洗', '蜜处理', '厌氧', '厌氧日晒', '湿刨'],
  variety: ['铁皮卡', '波旁', '瑰夏', '卡杜拉', '原生种'],
  roaster: [],
  method: ['V60', '蛋糕杯', '折纸杯', '爱乐压', '法压壶'],
};

/** 取字段选项：内置默认 + 用户自定义（首次输入的新值会自动加入）。 */
export async function getFieldOptions(field: string): Promise<string[]> {
  const db = await getDB();
  const custom = await db.get('fieldOptions', field);
  const base = DEFAULT_OPTIONS[field] ?? [];
  return [...new Set([...base, ...(custom?.values ?? [])])];
}

/** 输入新值时加入自定义选项，下次就在下拉里。 */
export async function addFieldOption(field: string, value: string): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) return;
  const db = await getDB();
  const record = (await db.get('fieldOptions', field)) ?? { key: field, values: [] };
  if (record.values.includes(trimmed)) return;
  record.values = [...record.values, trimmed];
  await db.put('fieldOptions', record);
}

export async function importAll(data: ExportPayload): Promise<{ beans: number; brews: number; photos: number }> {
  validateExportPayload(data);
  const db = await getDB();
  const tx = db.transaction(['beans', 'brews', 'fieldOptions'], 'readwrite');
  // 替换语义：先清空当前数据，再导入备份，恢复到导出时的快照
  await tx.objectStore('beans').clear();
  await tx.objectStore('brews').clear();
  await tx.objectStore('fieldOptions').clear();
  for (const item of data.beans) {
    const { photoDataUrl, ...rest } = item;
    const legacyRemaining = (item as Bean).remainingG;
    const bean: Bean = { ...rest, photoBlob: dataUrlToBlob(photoDataUrl) };
    delete bean.remainingG;
    if (bean.adjustmentG === undefined && legacyRemaining !== undefined) {
      const purchased = bean.purchaseWeightG ?? 0;
      const consumed = consumedG(data.brews, bean.id);
      bean.adjustmentG = legacyRemaining - (purchased - consumed);
    }
    await tx.objectStore('beans').put(bean);
  }
  for (const brew of data.brews) {
    await tx.objectStore('brews').put(brew);
  }
  for (const [key, values] of Object.entries(data.fieldOptions ?? {})) {
    await tx.objectStore('fieldOptions').put({ key, values });
  }
  await tx.done;
  const restoredBeans = await db.getAll('beans');
  const restoredBrews = await db.getAll('brews');
  const photos = restoredBeans.filter((bean) => bean.photoBlob instanceof Blob && bean.photoBlob.size > 0).length;
  const expectedPhotos = data.beans.filter((bean) => bean.photoDataUrl).length;
  if (restoredBeans.length !== data.beans.length || restoredBrews.length !== data.brews.length || photos !== expectedPhotos) {
    throw new Error('导入后校验未通过：豆子、记录或照片数量不一致');
  }
  return { beans: restoredBeans.length, brews: restoredBrews.length, photos };
}

/** 一次性迁移：把旧版存储的 remainingG 换算成 adjustmentG（派生剩余模型）。 */
export async function migrateStockModel(): Promise<void> {
  const FLAG = 'coffee-log.stockModelV2';
  try {
    if (localStorage.getItem(FLAG)) return;
  } catch {
    return;
  }
  const db = await getDB();
  const [beans, brews] = await Promise.all([db.getAll('beans'), db.getAll('brews')]);
  for (const bean of beans) {
    if (bean.adjustmentG !== undefined || bean.remainingG === undefined) continue;
    const purchased = bean.purchaseWeightG ?? 0;
    const consumed = consumedG(brews, bean.id);
    bean.adjustmentG = bean.remainingG - (purchased - consumed);
    delete bean.remainingG;
    await db.put('beans', bean);
  }
  try {
    localStorage.setItem(FLAG, '1');
  } catch {
    // 忽略存储失败
  }
}
