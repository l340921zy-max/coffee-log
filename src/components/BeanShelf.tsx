import { useEffect, useMemo, useState } from 'react';
import { Coffee, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { listBeans, listBrews } from '../lib/db';
import { remainingOf, restInfo } from '../lib/beanStatus';
import { PHASE_LABEL, StockSummary } from './StockRing';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription } from './ui/card';
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import type { Bean, BrewRecord } from '../types';

interface Props {
  refreshKey?: number;
  onAdd: () => void;
  onOpen: (id: string) => void;
  onRecord: (id: string) => void;
}

type SortKey = 'remaining' | 'freshness' | 'name';
type FilterKey = 'none' | 'process' | 'country' | 'estate' | 'roaster';

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'freshness', label: '按烘焙日期' },
  { value: 'remaining', label: '按剩余量' },
  { value: 'name', label: '按豆名' },
];

const FILTER_OPTIONS: Array<{ value: FilterKey; label: string }> = [
  { value: 'none', label: '全部豆子' },
  { value: 'process', label: '按处理法' },
  { value: 'country', label: '按国家' },
  { value: 'estate', label: '按庄园' },
  { value: 'roaster', label: '按烘焙商' },
];

const ALL_VALUES = '__all__';

function BeanPhoto({ bean }: { bean: Bean }) {
  const url = useMemo(() => bean.photoBlob ? URL.createObjectURL(bean.photoBlob) : undefined, [bean.photoBlob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted text-muted-foreground/50">
      {url ? <img alt={bean.name} src={url} className="size-full object-cover" /> : <div className="flex size-full items-center justify-center"><Coffee className="size-6" /></div>}
    </div>
  );
}

export default function BeanShelf({ refreshKey = 0, onAdd, onOpen, onRecord }: Props) {
  const [beans, setBeans] = useState<Bean[]>([]);
  const [brews, setBrews] = useState<BrewRecord[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('freshness');
  const [filterKey, setFilterKey] = useState<FilterKey>('none');
  const [filterValue, setFilterValue] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([listBeans(), listBrews()]).then(([beanItems, brewItems]) => {
      if (cancelled) return;
      setBeans(beanItems);
      setBrews(brewItems);
      setError('');
      setLoading(false);
    }).catch((cause) => {
      if (cancelled) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filterOptions = useMemo(() => {
    const field = filterKey === 'none' ? undefined : filterKey;
    if (!field) return [];
    return [...new Set(beans.map((bean) => bean[field]).filter((value): value is string => Boolean(value)))].sort();
  }, [beans, filterKey]);

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const result = beans.filter((bean) => {
      if (normalizedQuery) {
        const haystack = [bean.name, bean.country, bean.region, bean.estate, bean.roaster, bean.process]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      if (filterKey !== 'none' && filterValue && bean[filterKey] !== filterValue) return false;
      return true;
    });
    return [...result].sort((a, b) => {
      if (sort === 'remaining') return remainingOf(b, brews) - remainingOf(a, brews);
      if (sort === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      return (b.roastDate ?? '').localeCompare(a.roastDate ?? '');
    });
  }, [beans, brews, query, sort, filterKey, filterValue]);

  const active = beans.filter((bean) => bean.purchaseWeightG === undefined || remainingOf(bean, brews) > 0);
  const recommended = active
    .filter((bean) => ['peak', 'day30', 'day60'].includes(restInfo(bean).phase))
    .sort((a, b) => restInfo(b).days - restInfo(a).days);
  const visibleActive = visible.filter((bean) => bean.purchaseWeightG === undefined || remainingOf(bean, brews) > 0);
  const finished = visible.filter((bean) => bean.purchaseWeightG !== undefined && remainingOf(bean, brews) <= 0);

  function renderCard(bean: Bean) {
    const status = restInfo(bean);
    const remaining = bean.purchaseWeightG !== undefined ? remainingOf(bean, brews) : null;
    return (
      <button
        type="button"
        key={bean.id}
        onClick={() => onOpen(bean.id)}
        className="group flex w-full items-center gap-3 rounded-xl bg-card p-3 text-left text-card-foreground ring-1 ring-foreground/10 transition-colors hover:bg-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BeanPhoto bean={bean} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium">{bean.name}</h3>
          <p className="mt-1 truncate text-xs text-muted-foreground">{[bean.country, bean.process].filter(Boolean).join(' · ') || '未填产地'}</p>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]" style={{ color: status.color }}>
            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
            <span className="truncate">{PHASE_LABEL[status.phase]}</span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold">{remaining ?? '—'}<span className="ml-0.5 text-[11px] font-normal text-muted-foreground">g</span></p>
          <p className="mt-1 text-[11px] text-muted-foreground">{bean.roastDate ?? '未填烘焙日'}</p>
        </div>
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">我的豆仓</h2>
          <p className="mt-1 text-sm text-muted-foreground">{beans.length} 包豆子，{active.length} 包仍在库</p>
        </div>
        <Button type="button" className="h-10" onClick={onAdd}><Plus /> 新增豆子</Button>
      </div>

      {loading ? (
        <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">正在打开豆仓…</CardContent></Card>
      ) : error ? (
        <Card><CardContent className="py-8 text-center text-sm text-destructive">读取失败：{error}</CardContent></Card>
      ) : beans.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Coffee className="size-7" /></div>
            <div><h3 className="font-medium">豆仓还是空的</h3><CardDescription className="mt-1">拍一张豆袋，或者手动添加第一包豆子。</CardDescription></div>
            <Button type="button" className="h-10" onClick={onAdd}><Plus /> 添加第一包豆子</Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <StockSummary beans={active} brews={brews} />

          {recommended.length > 0 && (
            <section className="space-y-3" aria-labelledby="today-recommendation">
              <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</p>
              <h3 id="today-recommendation" className="text-lg font-semibold">今日可喝</h3>
              <Card className="bg-accent ring-0">
                <CardContent className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button type="button" onClick={() => onOpen(recommended[0].id)} className="max-w-full truncate text-left font-medium hover:underline">{recommended[0].name}</button>
                    <p className="mt-1 text-xs text-muted-foreground">{[recommended[0].country, recommended[0].process].filter(Boolean).join(' · ') || PHASE_LABEL[restInfo(recommended[0]).phase]}</p>
                  </div>
                  <Button type="button" className="shrink-0" onClick={() => onRecord(recommended[0].id)}><Coffee /> 饮一杯</Button>
                </CardContent>
              </Card>
              {recommended.length > 1 && (
                <label className="flex items-center gap-2 text-sm">
                  <span className="shrink-0 text-muted-foreground">换一包</span>
                  <select className="form-control" aria-label="选择今日可喝的豆子" defaultValue="" onChange={(event) => { if (event.target.value) onRecord(event.target.value); }}>
                    <option value="" disabled>选择其他可喝豆子</option>
                    {recommended.slice(1).map((bean) => <option key={bean.id} value={bean.id}>{bean.name}</option>)}
                  </select>
                </label>
              )}
            </section>
          )}

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索豆名、产区或烘焙商" className="h-10 pl-9" />
            </div>
            <Button type="button" variant={showFilters || filterKey !== 'none' ? 'secondary' : 'outline'} className="h-10" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal /> 筛选</Button>
          </div>

          {showFilters && (
            <Card size="sm"><CardContent className="grid gap-3 sm:grid-cols-2">
              <label className="form-field"><span className="form-label">排序</span>
                <Select value={sort} onValueChange={(value) => setSort(value as SortKey)}>
                  <SelectTrigger className="h-10 w-full"><SelectValue>{(value) => SORT_OPTIONS.find((option) => option.value === value)?.label ?? '排序'}</SelectValue></SelectTrigger>
                  <SelectContent>{SORT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </label>
              <label className="form-field"><span className="form-label">筛选方式</span>
                <Select value={filterKey} onValueChange={(value) => {
                  setFilterKey(value as FilterKey);
                  setFilterValue('');
                }}>
                  <SelectTrigger className="h-10 w-full"><SelectValue>{(value) => FILTER_OPTIONS.find((option) => option.value === value)?.label ?? '筛选'}</SelectValue></SelectTrigger>
                  <SelectContent>{FILTER_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </label>
              {filterKey !== 'none' && (
                <label className="form-field sm:col-span-2"><span className="form-label">筛选值</span>
                  <Select value={filterValue || ALL_VALUES} onValueChange={(value) => setFilterValue(value === ALL_VALUES ? '' : String(value))}>
                    <SelectTrigger className="h-10 w-full"><SelectValue>{(value) => value === ALL_VALUES || !value ? '不限' : String(value)}</SelectValue></SelectTrigger>
                    <SelectContent><SelectItem value={ALL_VALUES}>不限</SelectItem>{filterOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
              )}
            </CardContent></Card>
          )}

          {visibleActive.length === 0 && finished.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">没有符合条件的豆子。</CardContent></Card>
          ) : (
            <>
              {visibleActive.length > 0 && <div className="space-y-2">{visibleActive.map(renderCard)}</div>}
              {finished.length > 0 && (
                <details className="panel-details">
                  <summary className="text-muted-foreground">已喝完 · {finished.length} 包</summary>
                  <div className="space-y-2 p-3">{finished.map(renderCard)}</div>
                </details>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
