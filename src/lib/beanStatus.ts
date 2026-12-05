import type { Bean, BrewRecord } from '../types';

export type RestPhase = 'unknown' | 'resting' | 'peak' | 'day30' | 'day60';

export interface RestInfo {
  days: number;
  total: number;
  phase: RestPhase;
  label: string;
  percent: number;
  color: string;
}

/** 四阶段配色：养豆中 / 达养豆期 / 30天+ / 60天+。天数从烘焙日算起。 */
export function restInfo(bean: Bean): RestInfo {
  const total = bean.customRestDays ? bean.restDays ?? 14 : 14;
  if (!bean.roastDate || !total) {
    return { days: 0, total, phase: 'unknown', label: '未设烘焙日期', percent: 0, color: '#b4b2a9' };
  }
  const days = Math.floor((Date.now() - new Date(bean.roastDate).getTime()) / 86400000);
  if (Number.isNaN(days) || days < 0) {
    return { days: 0, total, phase: 'unknown', label: '烘焙日期待确认', percent: 0, color: '#b4b2a9' };
  }

  let phase: RestPhase;
  let label: string;
  let color: string;
  if (days < total) {
    phase = 'resting';
    label = `养豆中 ${days}/${total} 天`;
    color = '#BA7517';
  } else if (days < 30) {
    phase = 'peak';
    label = `达养豆期 · 已养 ${days} 天`;
    color = '#639922';
  } else if (days < 60) {
    phase = 'day30';
    label = `养豆 30 天以上 · ${days} 天`;
    color = '#EF9F27';
  } else {
    phase = 'day60';
    label = `养豆 60 天以上 · ${days} 天`;
    color = '#E24B4A';
  }
  const percent = Math.max(0, Math.min(100, Math.round((days / 90) * 100)));
  return { days, total, phase, label, percent, color };
}

/** 某条冲煮记录发生时，这包豆已养了多少天。 */
export function restDayAt(brewCreatedAt: string, roastDate?: string): number | null {
  if (!roastDate) return null;
  const days = Math.floor(
    (new Date(brewCreatedAt).getTime() - new Date(roastDate).getTime()) / 86400000,
  );
  return Number.isNaN(days) || days < 0 ? null : days;
}

export function beanCostPerGram(bean: Bean): string | undefined {
  if (!bean.price || !bean.purchaseWeightG) return undefined;
  return (bean.price / bean.purchaseWeightG).toFixed(3);
}

/** 某包豆所有冲煮记录的粉量之和（g）。 */
export function consumedG(brews: BrewRecord[], beanId: string): number {
  return brews
    .filter((brew) => brew.beanId === beanId)
    .reduce((sum, brew) => sum + (brew.doseG?.value ?? 0), 0);
}

/** 派生剩余量：购入量 − 记录粉量之和 + 校准偏移，夹在 [0, 购入量] 之间。 */
export function remainingOf(bean: Bean, brews: BrewRecord[]): number {
  const purchased = bean.purchaseWeightG ?? 0;
  const consumed = consumedG(brews, bean.id);
  if (!purchased) return Math.max(0, bean.adjustmentG ?? 0);
  const raw = purchased - consumed + (bean.adjustmentG ?? 0);
  return Math.max(0, Math.min(purchased, raw));
}
