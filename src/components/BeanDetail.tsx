import { useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, Pencil, Scale, Trash2 } from 'lucide-react';
import { deleteBean, deleteBrew, listBeans, listBrews, saveBean } from '../lib/db';
import { beanCostPerGram, consumedG, remainingOf, restDayAt, restInfo } from '../lib/beanStatus';
import { compressImage, formatBytes } from '../lib/image';
import ComboSelect from './ComboSelect';
import BrewRecorder from './BrewRecorder';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
import type { Bean, BrewRecord } from '../types';

interface Props {
  beanId: string;
  onRecord: (beanId: string) => void;
  onDelete?: () => void;
  refreshKey?: number;
  onSaved?: () => void;
  onChanged?: () => void;
}

const ROAST_OPTIONS = ['', '极浅烘', '浅烘', '中浅烘', '中烘', '中深烘', '深烘'];

function usePhotoUrl(blob?: Blob): string | undefined {
  const url = useMemo(() => blob ? URL.createObjectURL(blob) : undefined, [blob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

export default function BeanDetail({ beanId, onRecord, onDelete, refreshKey = 0, onSaved, onChanged }: Props) {
  const [bean, setBean] = useState<Bean | undefined>(undefined);
  const [brews, setBrews] = useState<BrewRecord[]>([]);
  const [draft, setDraft] = useState<Bean | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [editingBrew, setEditingBrew] = useState<BrewRecord | null>(null);
  const [hint, setHint] = useState('');
  const [hintError, setHintError] = useState(false);
  const [calibrateG, setCalibrateG] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const photoUrl = usePhotoUrl(bean?.photoBlob);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([listBeans(), listBrews()]).then(([beanItems, brewItems]) => {
      if (cancelled) return;
      const found = beanItems.find((item) => item.id === beanId);
      setBean(found);
      setDraft(found ? { ...found } : undefined);
      setBrews(brewItems.filter((item) => item.beanId === beanId));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [beanId, refreshKey]);

  function update<K extends keyof Bean>(key: K, value: Bean[K]) {
    setDraft((previous) => previous ? { ...previous, [key]: value } : previous);
  }

  async function handleSave() {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setHintError(false);
    try {
      await saveDetails();
    } catch (error) {
      setHintError(true);
      setHint(`保存失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function saveDetails() {
    if (!draft) return;
    if (!draft.name.trim()) {
      setHintError(true);
      setHint('豆名不能为空。');
      return;
    }
    if ([draft.purchaseWeightG, draft.price, draft.restDays].some((value) => value !== undefined && (!Number.isFinite(value) || value < 0))) {
      setHintError(true);
      setHint('重量、价格和养豆天数不能是负数。');
      return;
    }
    if (calibrateG.trim() && (!Number.isFinite(Number(calibrateG)) || Number(calibrateG) < 0)) {
      setHintError(true);
      setHint('实际剩余必须是大于或等于 0 的数字。');
      return;
    }
    const next: Bean = { ...draft, name: draft.name.trim() };
    const parsedCalibration = calibrateG.trim() === '' ? undefined : Number(calibrateG);
    if (parsedCalibration !== undefined && !Number.isNaN(parsedCalibration)) {
      const purchased = next.purchaseWeightG ?? 0;
      next.adjustmentG = parsedCalibration - (purchased - consumedG(brews, next.id));
    }
    delete next.remainingG;
    await saveBean(next);
    setBean({ ...next });
    setEditing(false);
    setCalibrateG('');
    setHint('豆子信息已保存。');
    onSaved?.();
    onChanged?.();
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      update('photoBlob', compressed);
      setHintError(false);
      setHint(`新照片已压缩至 ${formatBytes(compressed.size)}，点击“保存豆子信息”后入库。`);
    } catch (error) {
      setHintError(true);
      setHint(`照片处理失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleDelete() {
    if (!bean) return;
    const message = brews.length > 0
      ? `确定删除「${bean.name}」吗？它名下的 ${brews.length} 条冲煮记录会保留，但不再关联豆子。`
      : `确定删除「${bean.name}」吗？`;
    if (!window.confirm(message)) return;
    await deleteBean(bean.id);
    onDelete?.();
  }

  async function handleDeleteBrew(brew: BrewRecord) {
    if (!window.confirm(`确定删除 ${brew.createdAt.slice(0, 10)} 的这条记录吗？库存会自动重算。`)) return;
    await deleteBrew(brew.id);
    onChanged?.();
  }

  if (loading) return <p className="py-10 text-center text-sm text-muted-foreground">正在读取豆子档案…</p>;
  if (!bean || !draft) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">找不到这包豆子，它可能已被删除。</CardContent></Card>;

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

  const status = restInfo(bean);
  const cost = beanCostPerGram(bean);
  const consumed = consumedG(brews, bean.id);
  const remaining = remainingOf(bean, brews);
  const finished = bean.purchaseWeightG !== undefined && remaining <= 0;
  const sortedBrews = [...brews].reverse();

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-5">
          <div className="flex gap-4">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground sm:size-24">
              {photoUrl ? <img src={photoUrl} alt={bean.name} className="size-full object-cover" /> : <Coffee className="size-8" />}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-semibold tracking-tight">{bean.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{[bean.country, bean.process].filter(Boolean).join(' · ') || '未填写产地信息'}</p>
              <span className="mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-medium text-white" style={{ backgroundColor: status.color }}>{status.label}</span>
            </div>
          </div>
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${status.percent}%`, backgroundColor: status.color }} /></div>
            <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground"><span>烘焙日</span><span>30 天</span><span>60 天</span><span>90 天</span></div>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => {
              if (editing) setDraft({ ...bean });
              setEditing(!editing);
              setHint('');
              setCalibrateG('');
            }}><Pencil /> {editing ? '取消编辑' : '编辑信息'}</Button>
            <Button type="button" variant="destructive" className="h-10" onClick={() => void handleDelete()}><Trash2 /> 删除豆子</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-primary text-primary-foreground ring-0">
        <CardContent>
          <div className="grid grid-cols-3 divide-x divide-primary-foreground/20 text-center">
            <div><p className="text-xs opacity-75">剩余</p><p className="mt-1 text-2xl font-semibold">{bean.purchaseWeightG !== undefined ? remaining : '—'}<span className="ml-1 text-xs font-normal">g</span></p></div>
            <div><p className="text-xs opacity-75">已记录消耗</p><p className="mt-1 text-2xl font-semibold">{consumed}<span className="ml-1 text-xs font-normal">g</span></p></div>
            <div><p className="text-xs opacity-75">每克成本</p><p className="mt-1 text-2xl font-semibold">{cost ?? '—'}<span className="ml-1 text-xs font-normal">{cost ? '元' : ''}</span></p></div>
          </div>
        </CardContent>
      </Card>

      {!editing && (
        <Button type="button" className="h-11 w-full" disabled={finished} onClick={() => onRecord(bean.id)}>
          <Coffee /> {finished ? '这包豆已喝完' : '给这包豆饮一杯'}
        </Button>
      )}

      {editing ? (
        <div className="space-y-4">
          <Card><CardContent className="space-y-4">
            <h3 className="font-medium">基础信息</h3>
            <label className="form-field"><span className="form-label">豆名</span><Input className="h-10" value={draft.name} onChange={(event) => update('name', event.target.value)} /></label>
            <label className="form-field"><span className="form-label">替换封面图</span><Input className="h-10 py-2" type="file" accept="image/*" capture="environment" onChange={(event) => void handlePhoto(event.target.files?.[0])} /></label>
            <div className="grid grid-cols-2 gap-3">
              <ComboSelect field="country" label="国家" value={draft.country} onChange={(value) => update('country', value)} />
              <ComboSelect field="process" label="处理法" value={draft.process ?? ''} onChange={(value) => update('process', value)} />
              <label className="form-field"><span className="form-label">区域</span><Input className="h-10" value={draft.region ?? ''} onChange={(event) => update('region', event.target.value)} /></label>
              <label className="form-field"><span className="form-label">庄园 / 处理站</span><Input className="h-10" value={draft.estate ?? ''} onChange={(event) => update('estate', event.target.value)} /></label>
              <ComboSelect field="variety" label="豆种" value={draft.variety ?? ''} onChange={(value) => update('variety', value)} />
              <label className="form-field"><span className="form-label">海拔</span><Input className="h-10" value={draft.altitude ?? ''} onChange={(event) => update('altitude', event.target.value)} /></label>
            </div>
          </CardContent></Card>

          <Card><CardContent className="space-y-4">
            <h3 className="font-medium">烘焙与库存</h3>
            <div className="grid grid-cols-2 gap-3">
              <ComboSelect field="roaster" label="烘焙商" value={draft.roaster ?? ''} onChange={(value) => update('roaster', value)} />
              <label className="form-field"><span className="form-label">烘焙度</span><select className="form-control" value={draft.roastLevel ?? ''} onChange={(event) => update('roastLevel', event.target.value)}>{ROAST_OPTIONS.map((option) => <option key={option} value={option}>{option || '未选择'}</option>)}</select></label>
              <label className="form-field"><span className="form-label">烘焙日期</span><Input className="h-10" type="date" value={draft.roastDate ?? ''} onChange={(event) => update('roastDate', event.target.value)} /></label>
              <label className="form-field"><span className="form-label">购买时间</span><Input className="h-10" type="date" value={draft.purchaseDate ?? bean.createdAt.slice(0, 10)} onChange={(event) => update('purchaseDate', event.target.value)} /></label>
              <label className="form-field"><span className="form-label">建议养豆天数</span><Input className="h-10" type="number" min="0" value={draft.restDays ?? ''} onChange={(event) => update('restDays', event.target.value ? Number(event.target.value) : undefined)} /></label>
              <label className="form-field"><span className="form-label">购入重量（g）</span><Input className="h-10" type="number" min="0" value={draft.purchaseWeightG ?? ''} onChange={(event) => update('purchaseWeightG', event.target.value ? Number(event.target.value) : undefined)} /></label>
              <label className="form-field"><span className="form-label">价格（元）</span><Input className="h-10" type="number" min="0" value={draft.price ?? ''} onChange={(event) => update('price', event.target.value ? Number(event.target.value) : undefined)} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input className="size-4 accent-primary" type="checkbox" checked={Boolean(draft.customRestDays)} onChange={(event) => update('customRestDays', event.target.checked)} /> 使用自订养豆期</label>
            <label className="form-field"><span className="form-label">称重校准（实际剩余 g）</span><Input className="h-10" type="number" min="0" value={calibrateG} onChange={(event) => setCalibrateG(event.target.value)} placeholder={`当前按记录约 ${bean.purchaseWeightG !== undefined ? remaining : '—'}g`} /></label>
            <p className="text-xs leading-5 text-muted-foreground">只有实际称重与计算结果不一致时才需要校准。日常记录会自动扣减，无需在这里修改。</p>
            <label className="form-field"><span className="form-label">标注风味（逗号分隔）</span><Input className="h-10" value={(draft.flavorNotes ?? []).join(', ')} onChange={(event) => update('flavorNotes', event.target.value.split(/[,，、]/).map((item) => item.trim()).filter(Boolean))} /></label>
            <Button type="button" className="h-11 w-full" disabled={saving} onClick={() => void handleSave()}><Scale /> {saving ? '正在保存…' : '保存豆子信息'}</Button>
          </CardContent></Card>
        </div>
      ) : (
        <div className="space-y-3">
          <details className="panel-details" open>
            <summary>豆子档案</summary>
            <div className="panel-content">
              <InfoRow label="国家" value={bean.country} />
              <InfoRow label="处理法" value={bean.process} />
              <InfoRow label="区域" value={bean.region} />
              <InfoRow label="庄园 / 处理站" value={bean.estate} />
              <InfoRow label="豆种" value={bean.variety} />
              <InfoRow label="海拔" value={bean.altitude} />
              <InfoRow label="烘焙商" value={bean.roaster} />
              <InfoRow label="烘焙度" value={bean.roastLevel} />
              <InfoRow label="烘焙日期" value={bean.roastDate} />
              <InfoRow label="购入日期" value={bean.purchaseDate} />
              <InfoRow label="建议养豆" value={bean.restDays !== undefined ? `${bean.restDays} 天${bean.customRestDays ? '（自订）' : ''}` : undefined} />
            </div>
          </details>
          <details className="panel-details">
            <summary>库存与风味</summary>
            <div className="panel-content">
              <InfoRow label="购入重量" value={bean.purchaseWeightG !== undefined ? `${bean.purchaseWeightG}g` : undefined} />
              <InfoRow label="价格" value={bean.price !== undefined ? `¥${bean.price}` : undefined} />
              <InfoRow label="称重校准" value={bean.adjustmentG !== undefined && bean.adjustmentG !== 0 ? `${bean.adjustmentG > 0 ? '+' : ''}${bean.adjustmentG}g` : undefined} />
              {bean.flavorNotes && bean.flavorNotes.length > 0 && <div className="flex flex-wrap gap-2 pt-2">{bean.flavorNotes.map((note) => <span key={note} className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">{note}</span>)}</div>}
            </div>
          </details>
        </div>
      )}
      {hint && <p role={hintError ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm leading-6 ${hintError ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground'}`}>{hint}</p>}

      <div className="pt-3">
        <h3 className="text-lg font-semibold">冲煮时间轴 <span className="ml-1 text-sm font-normal text-muted-foreground">{brews.length} 次</span></h3>
      </div>
      {sortedBrews.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">还没有记录。第一杯只需选粉量并保存。</CardContent></Card>
      ) : (
        <div className="ml-2 space-y-3 border-l pl-4">
          {sortedBrews.map((brew) => {
            const day = restDayAt(brew.createdAt, bean.roastDate);
            return (
              <Card size="sm" key={brew.id} className="relative">
                <span className="absolute -left-[23px] top-6 size-2.5 rounded-full bg-primary ring-4 ring-background" />
                <CardContent className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs text-muted-foreground">{brew.createdAt.slice(0, 10)} · {brew.method?.value ?? '冲煮'}</p><p className="mt-1 text-sm">{brew.doseG?.value ?? '—'}g 粉 · {brew.waterG?.value ?? '—'}ml 水 · {brew.ratio?.value ?? '—'}</p></div>
                    <div className="shrink-0 text-right text-primary"><span className="text-2xl font-semibold">{day ?? '—'}</span>{day !== null && <span className="ml-1 text-xs">天</span>}</div>
                  </div>
                  {brew.rawText && <p className="text-sm leading-6">{brew.rawText}</p>}
                  {(brew.grindSize || brew.brewTime || brew.flavor) && <p className="text-xs text-muted-foreground">{[brew.grindSize ? `研磨 ${brew.grindSize.value}` : '', brew.brewTime ? `时长 ${brew.brewTime.value}` : '', brew.flavor?.value].filter(Boolean).join(' · ')}</p>}
                  {brew.pourStages && brew.pourStages.length > 0 && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">分段注水 · {brew.pourStages.length} 段</summary><div className="mt-2 space-y-1">{brew.pourStages.map((stage, index) => <div key={index}>第 {index + 1} 段：注水至 {stage.waterG}g · {stage.timeSec}s</div>)}</div></details>}
                  <div className="flex justify-end gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditingBrew(brew)}><Pencil /> 编辑</Button>
                    <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => void handleDeleteBrew(brew)} aria-label="删除记录"><Trash2 /></Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined || value === '') return null;
  return <div className="flex justify-between gap-4 border-b py-2.5 text-sm last:border-0"><span className="shrink-0 text-muted-foreground">{label}</span><span className="text-right">{value}</span></div>;
}
