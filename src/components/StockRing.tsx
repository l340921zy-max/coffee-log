import { consumedG, remainingOf, restInfo, type RestPhase } from '../lib/beanStatus';
import { Card, CardContent } from './ui/card';
import type { Bean, BrewRecord } from '../types';

export const PHASE_LABEL: Record<RestPhase, string> = {
  resting: '养豆中',
  peak: '达养豆期',
  day30: '30天+',
  day60: '60天+',
  unknown: '未设日期',
};

function formatGrams(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function StockSummary({ beans, brews }: { beans: Bean[]; brews: BrewRecord[] }) {
  const total = beans.reduce((sum, bean) => sum + remainingOf(bean, brews), 0);
  const purchased = beans.reduce((sum, bean) => sum + (bean.purchaseWeightG ?? 0), 0);
  const consumed = beans.reduce((sum, bean) => sum + consumedG(brews, bean.id), 0);
  const ready = beans.filter((bean) => restInfo(bean).phase === 'peak').length;
  const untracked = beans.filter((bean) => bean.purchaseWeightG === undefined).length;
  const remainingPercent = purchased > 0 ? Math.max(0, Math.min(100, Math.round(total / purchased * 100))) : 0;
  const definitions = [
    { label: '养豆中', phases: ['resting'], color: '#e7b75f' },
    { label: '养豆期–30天', phases: ['peak'], color: '#8fbf55' },
    { label: '30天以上', phases: ['day30', 'day60'], color: '#e7844f' },
  ];
  const stages = definitions.map((definition) => ({
    ...definition,
    weight: beans.filter((bean) => definition.phases.includes(restInfo(bean).phase)).reduce((sum, bean) => sum + remainingOf(bean, brews), 0),
  }));
  const stagedTotal = stages.reduce((sum, stage) => sum + stage.weight, 0);
  const unknownWeight = Math.max(0, total - stagedTotal);

  return (
    <Card className="bg-primary text-primary-foreground ring-0">
      <CardContent className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs opacity-75">在库余量</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight">{formatGrams(total)}<span className="ml-1.5 text-sm font-normal">g</span></p>
          </div>
          <div className="text-right text-xs leading-5 opacity-80">
            <p>{beans.length} 包在库</p>
            <p>{ready} 包已达养豆期</p>
          </div>
        </div>
        {purchased > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs opacity-85">
              <span>总购入 {formatGrams(purchased)}g · 已记录消耗 {formatGrams(consumed)}g</span>
              <span>剩余 {remainingPercent}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-primary-foreground/20" role="progressbar" aria-label="全仓剩余比例" aria-valuenow={remainingPercent} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-primary-foreground/85" style={{ width: `${remainingPercent}%` }} />
            </div>
          </div>
        ) : (
          <p className="text-xs opacity-75">填写购入重量后，这里会显示全仓剩余比例。</p>
        )}
        {stagedTotal > 0 && (
          <div className="space-y-2 border-t border-primary-foreground/15 pt-3">
            <p className="text-xs opacity-75">养豆阶段 · 按剩余克数</p>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-primary-foreground/15" role="img" aria-label={stages.map((stage) => `${stage.label} ${formatGrams(stage.weight)}g`).join('，')}>
              {stages.map((stage) => <div key={stage.label} style={{ width: `${stage.weight / stagedTotal * 100}%`, backgroundColor: stage.color }} />)}
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px] leading-5">
              {stages.map((stage) => (
                <div key={stage.label}>
                  <span className="flex items-center gap-1 opacity-75"><span className="size-1.5 rounded-full" style={{ backgroundColor: stage.color }} />{stage.label}</span>
                  <strong className="font-medium">{formatGrams(stage.weight)}g</strong>
                </div>
              ))}
            </div>
          </div>
        )}
        {unknownWeight > 0 && <p className="text-[11px] opacity-70">未设有效烘焙日期 {formatGrams(unknownWeight)}g，未计入养豆分布。</p>}
        {untracked > 0 && <p className="text-[11px] opacity-70">{untracked} 包未填购入重量，未计入上方余量。</p>}
      </CardContent>
    </Card>
  );
}
