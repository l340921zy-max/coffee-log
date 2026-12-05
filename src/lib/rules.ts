import type { BrewRecord, SourcedField } from '../types';
import { createId } from './id';

function stated<T>(value: T): SourcedField<T> {
  return { value, source: 'stated' };
}

function inferred<T>(value: T): SourcedField<T> {
  return { value, source: 'inferred' };
}

const METHOD_WORDS = ['V60', 'v60', '爱乐压', 'AeroPress', '法压', 'French Press', '意式', 'Espresso', '摩卡', '冷萃'];
const FLAVOR_WORDS = ['花香', '果酸', '柑橘', '莓果', '巧克力', '坚果', '焦糖', '茶感', '醇厚', '涩'];

/** 从口语转写文本中抽取高置信字段；没抽到的留给 withDefaults 填默认值。 */
export function parseBrewText(text: string, beanNames: string[] = []): Partial<BrewRecord> {
  const result: Partial<BrewRecord> = {
    rawText: text,
    createdAt: new Date().toISOString(),
  };

  const dose = text.match(/(\d+(?:\.\d+)?)\s*(?:g|克)/i);
  if (dose) result.doseG = stated(Number(dose[1]));

  const water = text.match(/(\d+(?:\.\d+)?)\s*(?:ml|毫升)/i);
  if (water) result.waterG = stated(Number(water[1]));

  const ratio = text.match(/1\s*[:比]\s*(\d+(?:\.\d+)?)/);
  if (ratio) result.ratio = stated(`1:${ratio[1]}`);

  const temp = text.match(/(\d{2,3})\s*(?:℃|°C|度)/i);
  if (temp) result.tempC = stated(Number(temp[1]));

  const method = METHOD_WORDS.find((word) => text.toLowerCase().includes(word.toLowerCase()));
  if (method) result.method = stated(method);

  const flavor = FLAVOR_WORDS.find((word) => text.includes(word));
  if (flavor) result.flavor = stated(flavor);

  const bean = beanNames.find((name) => name && text.includes(name));
  if (bean) result.beanName = stated(bean);

  return result;
}

/** 默认值全部标记为 inferred，保证用户一眼能看出哪些是系统猜的。 */
export function withDefaults(parsed: Partial<BrewRecord>): BrewRecord {
  return {
    id: parsed.id ?? createId(),
    beanId: parsed.beanId,
    beanName: parsed.beanName ?? inferred('未指定豆子'),
    mode: parsed.mode ?? 'lazy',
    rawText: parsed.rawText ?? '',
    doseG: parsed.doseG ?? inferred(15),
    waterG: parsed.waterG ?? inferred(225),
    ratio: parsed.ratio ?? inferred('1:15'),
    tempC: parsed.tempC ?? inferred(92),
    method: parsed.method ?? inferred('V60'),
    flavor: parsed.flavor ?? inferred('未记录风味'),
    grindSize: parsed.grindSize,
    brewTime: parsed.brewTime,
    pourStages: parsed.pourStages,
    createdAt: parsed.createdAt ?? new Date().toISOString(),
  };
}
