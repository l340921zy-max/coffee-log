import { remainingOf, restInfo, type RestPhase } from '../lib/beanStatus';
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
  const weightOf = (items: Bean[]) => items.reduce((sum, bean) => sum + remainingOf(bean, brews), 0);
  const total = weightOf(beans);
  const ready = weightOf(beans.filter((bean) => ['peak', 'day30', 'day60'].includes(restInfo(bean).phase)));
  const resting = weightOf(beans.filter((bean) => restInfo(bean).phase === 'resting'));
  const untracked = beans.filter((bean) => bean.purchaseWeightG === undefined).length;

  return (
    <Card className="bg-primary text-primary-foreground ring-0">
      <CardContent>
        <div className="grid grid-cols-3 divide-x divide-primary-foreground/20 text-center">
          {[
            { label: '在库余量', value: total },
            { label: '可喝', value: ready },
            { label: '养豆', value: resting },
          ].map((item) => (
            <div key={item.label} className="px-2">
              <p className="text-2xl font-semibold tracking-tight">{formatGrams(item.value)}<span className="ml-1 text-xs font-normal">g</span></p>
              <p className="mt-1 text-xs opacity-75">{item.label}</p>
            </div>
          ))}
        </div>
        {untracked > 0 && <p className="mt-3 text-[11px] opacity-70">{untracked} 包未填购入重量，未计入上方余量。</p>}
      </CardContent>
    </Card>
  );
}
