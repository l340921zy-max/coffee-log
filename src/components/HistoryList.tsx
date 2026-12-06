import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, List, Pencil, Trash2 } from 'lucide-react';
import { deleteBrew, listBeans, listBrews } from '../lib/db';
import { restDayAt } from '../lib/beanStatus';
import BrewRecorder from './BrewRecorder';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import type { Bean, BrewRecord } from '../types';

interface Props {
  refreshKey?: number;
  onChanged?: () => void;
}

type View = 'timeline' | 'calendar';

function beanNameOf(brew: BrewRecord, beans: Bean[]): string {
  return beans.find((bean) => bean.id === brew.beanId)?.name ?? brew.beanName?.value ?? '未指定豆子';
}

function sourcedText(field: { value: string | number; source: string } | undefined, suffix = ''): string {
  if (!field) return '';
  const source = field.source === 'inferred' ? '（应用默认）' : field.source === 'ai' ? '（AI）' : '';
  return `${field.value}${suffix}${source}`;
}

function BrewCard({ brew, beans, onEdit, onDelete }: {
  brew: BrewRecord;
  beans: Bean[];
  onEdit: (brew: BrewRecord) => void;
  onDelete: (brew: BrewRecord) => void;
}) {
  const bean = beans.find((item) => item.id === brew.beanId);
  const day = bean ? restDayAt(brew.createdAt, bean.roastDate) : null;
  const meta = [
    sourcedText(brew.doseG, 'g 粉'),
    sourcedText(brew.waterG, 'ml 水'),
    sourcedText(brew.tempC, '℃'),
    sourcedText(brew.ratio),
    sourcedText(brew.method),
    brew.grindSize ? `研磨 ${brew.grindSize.value}` : '',
    brew.brewTime ? `时长 ${brew.brewTime.value}` : '',
  ].filter(Boolean);

  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-medium">{beanNameOf(brew, beans)}</h3>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
                {brew.mode === 'pro' ? '专业' : '快速'}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {brew.createdAt.slice(0, 10)}{day !== null ? ` · 养豆第 ${day} 天` : ''}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(brew)} aria-label="编辑记录">
              <Pencil /> 编辑
            </Button>
            <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => onDelete(brew)} aria-label="删除记录">
              <Trash2 />
            </Button>
          </div>
        </div>
        {brew.rawText && <p className="text-sm leading-6">{brew.rawText}</p>}
        <p className="text-xs leading-5 text-muted-foreground">{meta.join(' · ') || '未填写冲煮参数'}</p>
        {brew.flavor?.value && brew.flavor.value !== '未记录风味' && (
          <p className="text-sm text-primary">风味：{brew.flavor.value}</p>
        )}
        {brew.pourStages && brew.pourStages.length > 0 && (
          <details className="rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-medium">分段注水 · {brew.pourStages.length} 段</summary>
            <div className="mt-2 space-y-1 text-muted-foreground">
              {brew.pourStages.map((stage, index) => (
                <div key={index}>第 {index + 1} 段：注水至 {stage.waterG}g · {stage.timeSec}s</div>
              ))}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function CalendarGrid({ year, month, brews, beans, onEdit, onDelete }: {
  year: number;
  month: number;
  brews: BrewRecord[];
  beans: Bean[];
  onEdit: (brew: BrewRecord) => void;
  onDelete: (brew: BrewRecord) => void;
}) {
  const [selectedDay, setSelectedDay] = useState('');
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = first.getDay();
  const byDay = useMemo(() => {
    const map = new Map<string, BrewRecord[]>();
    for (const brew of brews) {
      const key = brew.createdAt.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(brew);
      map.set(key, list);
    }
    return map;
  }, [brews]);

  useEffect(() => setSelectedDay(''), [year, month]);

  const cells: Array<number | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const dayBrews = selectedDay ? byDay.get(selectedDay) ?? [] : [];

  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardContent>
          <div className="grid grid-cols-7 gap-1">
            {['日', '一', '二', '三', '四', '五', '六'].map((label) => (
              <div key={label} className="py-2 text-center text-xs text-muted-foreground">{label}</div>
            ))}
            {cells.map((day, index) => {
              if (day === null) return <div key={`blank-${index}`} className="aspect-square" />;
              const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const count = byDay.get(key)?.length ?? 0;
              return (
                <button
                  type="button"
                  key={key}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-colors hover:bg-muted ${selectedDay === key ? 'bg-primary text-primary-foreground hover:bg-primary' : ''}`}
                  onClick={() => setSelectedDay(selectedDay === key ? '' : key)}
                  aria-label={`${key}，${count} 条记录`}
                >
                  <span>{day}</span>
                  {count > 0 && <span className={`mt-0.5 size-1.5 rounded-full ${selectedDay === key ? 'bg-primary-foreground' : 'bg-primary'}`} />}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
      {selectedDay && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium">{selectedDay} · {dayBrews.length} 杯</h3>
          {dayBrews.length === 0 ? (
            <p className="text-sm text-muted-foreground">这天没有记录。</p>
          ) : dayBrews.map((brew) => (
            <BrewCard key={brew.id} brew={brew} beans={beans} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function HistoryList({ refreshKey = 0, onChanged }: Props) {
  const [beans, setBeans] = useState<Bean[]>([]);
  const [brews, setBrews] = useState<BrewRecord[]>([]);
  const [selectedBean, setSelectedBean] = useState('');
  const [view, setView] = useState<View>('timeline');
  const [editingBrew, setEditingBrew] = useState<BrewRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([listBeans(), listBrews()]).then(([beanItems, brewItems]) => {
      if (cancelled) return;
      setBeans(beanItems);
      setBrews([...brewItems].reverse());
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filtered = selectedBean ? brews.filter((brew) => brew.beanId === selectedBean) : brews;

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  }

  async function handleDelete(brew: BrewRecord) {
    if (!window.confirm(`确定删除 ${brew.createdAt.slice(0, 10)} 的这条冲煮记录吗？关联豆子的库存会自动重算。`)) return;
    await deleteBrew(brew.id);
    if (editingBrew?.id === brew.id) setEditingBrew(null);
    onChanged?.();
  }

  if (editingBrew) {
    return (
      <BrewRecorder
        editBrew={editingBrew}
        onCancel={() => setEditingBrew(null)}
        onSaved={() => {
          setEditingBrew(null);
          onChanged?.();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">冲煮历史</h2>
        <p className="mt-1 text-sm text-muted-foreground">共 {brews.length} 杯，每一杯都可以修改或删除。</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 rounded-xl bg-muted p-1 sm:w-56">
          <Button type="button" variant="ghost" className={`h-9 ${view === 'timeline' ? 'bg-background shadow-sm ring-1 ring-foreground/10' : 'text-muted-foreground'}`} onClick={() => setView('timeline')}><List /> 时间轴</Button>
          <Button type="button" variant="ghost" className={`h-9 ${view === 'calendar' ? 'bg-background shadow-sm ring-1 ring-foreground/10' : 'text-muted-foreground'}`} onClick={() => setView('calendar')}><CalendarDays /> 日历</Button>
        </div>
        <select className="form-control sm:max-w-64" value={selectedBean} onChange={(event) => setSelectedBean(event.target.value)} aria-label="按豆子筛选">
          <option value="">全部豆子</option>
          {beans.map((bean) => <option key={bean.id} value={bean.id}>{bean.name} · {bean.roastDate ?? bean.purchaseDate ?? '未填日期'}</option>)}
        </select>
      </div>

      {view === 'calendar' && (
        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" onClick={() => shiftMonth(-1)}>上月</Button>
          <strong className="text-sm">{year} 年 {month + 1} 月</strong>
          <Button type="button" variant="outline" onClick={() => shiftMonth(1)}>下月</Button>
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">正在读取记录…</p>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{brews.length === 0 ? '还没有记录，先去饮一杯。' : '没有符合筛选条件的记录。'}</CardContent></Card>
      ) : view === 'timeline' ? (
        <div className="space-y-3">
          {filtered.map((brew) => <BrewCard key={brew.id} brew={brew} beans={beans} onEdit={setEditingBrew} onDelete={(item) => void handleDelete(item)} />)}
        </div>
      ) : (
        <CalendarGrid year={year} month={month} brews={filtered} beans={beans} onEdit={setEditingBrew} onDelete={(item) => void handleDelete(item)} />
      )}
    </div>
  );
}
