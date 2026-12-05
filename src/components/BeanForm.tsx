import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, LoaderCircle, RefreshCw, Trash2, X } from 'lucide-react';
import { saveBean } from '../lib/db';
import { recognizeWithLLM } from '../lib/llm';
import { recognizeBeanPhoto } from '../lib/ocr';
import { compressImage, formatBytes } from '../lib/image';
import { createId } from '../lib/id';
import ComboSelect from './ComboSelect';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
import type { Bean } from '../types';

interface Props {
  onSaved?: () => void;
  onCancel?: () => void;
}

const ROAST_OPTIONS = ['', '极浅烘', '浅烘', '中浅烘', '中烘', '中深烘', '深烘'];

function guessDate(text: string): string {
  const match = text.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  if (!match) return '';
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

export default function BeanForm({ onSaved, onCancel }: Props) {
  const [photoName, setPhotoName] = useState('');
  const [photoBlob, setPhotoBlob] = useState<Blob | undefined>(undefined);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [process, setProcess] = useState('');
  const [region, setRegion] = useState('');
  const [estate, setEstate] = useState('');
  const [variety, setVariety] = useState('');
  const [altitude, setAltitude] = useState('');
  const [roaster, setRoaster] = useState('');
  const [roastLevel, setRoastLevel] = useState('');
  const [roastDate, setRoastDate] = useState('');
  const [flavorNotes, setFlavorNotes] = useState('');
  const [price, setPrice] = useState('');
  const [weight, setWeight] = useState('');
  const [remaining, setRemaining] = useState('');
  const [restDays, setRestDays] = useState('14');
  const [customRestDays, setCustomRestDays] = useState(false);
  const [hint, setHint] = useState('');
  const [hintError, setHintError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const albumRef = useRef<HTMLInputElement | null>(null);
  const recognitionId = useRef(0);
  const recognitionController = useRef<AbortController | null>(null);
  const saveLock = useRef(false);
  const photoUrl = useMemo(() => photoBlob ? URL.createObjectURL(photoBlob) : undefined, [photoBlob]);

  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  useEffect(() => () => {
    recognitionId.current += 1;
    recognitionController.current?.abort();
  }, []);

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setHintError(true);
      setHint('请选择图片文件。');
      return;
    }
    recognitionController.current?.abort();
    const controller = new AbortController();
    recognitionController.current = controller;
    const requestId = ++recognitionId.current;
    setPhotoName(file.name);
    setBusy(true);
    setHintError(false);
    setHint('正在压缩照片并准备识别…');
    let compressed: Blob = file;
    try {
      compressed = await compressImage(file);
      if (requestId !== recognitionId.current) return;
      setPhotoBlob(compressed);
      setHint(`照片已压缩至 ${formatBytes(compressed.size)}，正在识别；结果不会自动入库。`);
      const { fields } = await recognizeWithLLM(compressed, controller.signal);
      if (requestId !== recognitionId.current) return;
      if (fields.name) setName(fields.name.slice(0, 60));
      if (fields.country) setCountry(fields.country);
      if (fields.process) setProcess(fields.process);
      if (fields.region) setRegion(fields.region);
      if (fields.estate) setEstate(fields.estate);
      if (fields.roaster) setRoaster(fields.roaster);
      if (fields.roastDate) setRoastDate(fields.roastDate);
      if (fields.roastLevel) setRoastLevel(fields.roastLevel);
      if (fields.variety) setVariety(fields.variety);
      if (fields.altitude) setAltitude(fields.altitude);
      if (fields.flavor) setFlavorNotes(fields.flavor);
      setHint('识别完成。请核对基础信息，展开下方分区可检查更多字段。');
    } catch (aiError) {
      if (requestId !== recognitionId.current) return;
      const aiMessage = aiError instanceof Error ? aiError.message : String(aiError);
      setHint(`大模型识别失败，正在尝试本地 OCR：${aiMessage}`);
      try {
        const result = await recognizeBeanPhoto(compressed, undefined, controller.signal);
        if (requestId !== recognitionId.current) return;
        const firstLine = result.text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
        if (firstLine) setName(firstLine.slice(0, 60));
        const date = guessDate(result.text);
        if (date) setRoastDate(date);
        setHint('本地 OCR 完成，请核对字段；也可以直接手动修改。');
      } catch (ocrError) {
        if (requestId !== recognitionId.current) return;
        const ocrMessage = ocrError instanceof Error ? ocrError.message : String(ocrError);
        setHintError(true);
        setHint(`两种识别都不可用，请直接手填。大模型：${aiMessage}；OCR：${ocrMessage}`);
      }
    } finally {
      if (requestId === recognitionId.current) setBusy(false);
    }
  }

  function cancelRecognition() {
    recognitionId.current += 1;
    recognitionController.current?.abort();
    setBusy(false);
    setHint('已取消识别。照片和手填内容仍保留，可以继续编辑或重新选择照片。');
  }

  function removePhoto() {
    recognitionId.current += 1;
    recognitionController.current?.abort();
    setBusy(false);
    setPhotoBlob(undefined);
    setPhotoName('');
    if (fileRef.current) fileRef.current.value = '';
    if (albumRef.current) albumRef.current.value = '';
    setHint('已移除照片，已填写的豆子信息仍保留。');
  }

  async function handleSave() {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setHintError(false);
    try {
      await saveBeanForm();
    } catch (error) {
      setHintError(true);
      setHint(`保存失败：${error instanceof Error ? error.message : String(error)}。已填内容仍保留，请重试。`);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function saveBeanForm() {
    if (!name.trim()) {
      setHintError(true);
      setHint('至少给这包豆子起个名字。');
      return;
    }
    const purchased = weight ? Number(weight) : undefined;
    const initial = remaining ? Number(remaining) : purchased;
    if (purchased !== undefined && (!Number.isFinite(purchased) || purchased <= 0)) {
      setHintError(true);
      setHint('购入重量必须是大于 0 的数字。');
      return;
    }
    if (initial !== undefined && (!Number.isFinite(initial) || initial < 0)) {
      setHintError(true);
      setHint('当前剩余必须是大于或等于 0 的数字。');
      return;
    }
    if (purchased !== undefined && initial !== undefined && initial > purchased) {
      setHintError(true);
      setHint('当前剩余不能大于购入重量；如果刚补过货，请新增一包豆子。');
      return;
    }
    if ([price, restDays].some((value) => value && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      setHintError(true);
      setHint('价格和养豆天数不能是负数。');
      return;
    }
    const bean: Bean = {
      id: createId(),
      name: name.trim(),
      country: country.trim() || '未填写',
      process: process || undefined,
      region: region.trim() || undefined,
      estate: estate.trim() || undefined,
      variety: variety.trim() || undefined,
      altitude: altitude.trim() || undefined,
      roaster: roaster.trim() || undefined,
      roastLevel: roastLevel || undefined,
      roastDate: roastDate || undefined,
      flavorNotes: flavorNotes.split(/[,，、]/).map((item) => item.trim()).filter(Boolean),
      purchaseDate: new Date().toISOString().slice(0, 10),
      price: price ? Number(price) : undefined,
      purchaseWeightG: purchased,
      adjustmentG: purchased !== undefined && initial !== undefined ? initial - purchased : undefined,
      restDays: restDays ? Number(restDays) : undefined,
      customRestDays,
      photoBlob,
      createdAt: new Date().toISOString(),
    };
    await saveBean(bean);
    onSaved?.();
  }

  return (
    <form className="space-y-4" noValidate onSubmit={(event) => {
      event.preventDefault();
      void handleSave();
    }}>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">新增豆子</h2>
        <p className="mt-1 text-sm text-muted-foreground">先填常用信息，其他档案可以以后慢慢补。</p>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
              {photoUrl ? <img src={photoUrl} alt="豆袋预览" className="size-full object-cover" /> : <Camera className="size-7" />}
            </div>
            <div className="min-w-0 flex-1">
              <span className="form-label">拍豆袋或选择照片</span>
              <input ref={fileRef} aria-label="拍摄豆袋照片" className="hidden" type="file" accept="image/*" capture="environment" onClick={(event) => { event.currentTarget.value = ''; }} onChange={(event) => void handlePhoto(event.target.files?.[0])} />
              <input ref={albumRef} aria-label="从相册选择豆袋照片" className="hidden" type="file" accept="image/*" onClick={(event) => { event.currentTarget.value = ''; }} onChange={(event) => void handlePhoto(event.target.files?.[0])} />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Camera /> {photoUrl ? '重新拍照' : '拍照'}</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => albumRef.current?.click()}><RefreshCw /> {photoUrl ? '相册重选' : '相册选择'}</Button>
                {photoUrl && <Button type="button" variant="ghost" size="sm" onClick={removePhoto}><Trash2 /> 移除照片</Button>}
                {busy && <Button type="button" variant="ghost" size="sm" onClick={cancelRecognition}><X /> 取消识别</Button>}
              </div>
              {photoName && <p className="mt-2 truncate text-xs text-muted-foreground">{photoName}</p>}
            </div>
          </div>
          {busy && <p role="status" className="flex items-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground"><LoaderCircle className="size-4 animate-spin" /> 识别中，请稍候…</p>}
          {hint && <p role={hintError ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm leading-6 ${hintError ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground'}`}>{hint}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <h3 className="font-medium">基础信息</h3>
          <label className="form-field"><span className="form-label">豆名 <span className="text-destructive">*</span></span><Input className="h-10" value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：耶加雪菲 科契尔" required /></label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="form-field"><span className="form-label">烘焙日期</span><Input className="h-10" type="date" value={roastDate} onChange={(event) => setRoastDate(event.target.value)} /></label>
            <label className="form-field"><span className="form-label">购入重量（g）</span><Input className="h-10" type="number" min="0" value={weight} onChange={(event) => setWeight(event.target.value)} placeholder="例如：100" /></label>
          </div>
          <label className="form-field"><span className="form-label">当前剩余（g，可选）</span><Input className="h-10" type="number" min="0" value={remaining} onChange={(event) => setRemaining(event.target.value)} placeholder="新豆留空，默认等于购入重量" /></label>
        </CardContent>
      </Card>

      <details className="panel-details">
        <summary>产地与品种 <span className="ml-1 text-xs font-normal text-muted-foreground">国家、处理法、庄园等</span></summary>
        <div className="panel-content grid grid-cols-2 gap-3 py-4">
          <ComboSelect field="country" label="国家" value={country} onChange={setCountry} placeholder="选择或输入" />
          <ComboSelect field="process" label="处理法" value={process} onChange={setProcess} placeholder="选择或输入" />
          <label className="form-field"><span className="form-label">区域</span><Input className="h-10" value={region} onChange={(event) => setRegion(event.target.value)} placeholder="例如：西达摩" /></label>
          <label className="form-field"><span className="form-label">庄园 / 处理站</span><Input className="h-10" value={estate} onChange={(event) => setEstate(event.target.value)} /></label>
          <ComboSelect field="variety" label="豆种" value={variety} onChange={setVariety} placeholder="选择或输入" />
          <label className="form-field"><span className="form-label">海拔</span><Input className="h-10" value={altitude} onChange={(event) => setAltitude(event.target.value)} placeholder="1900-2200m" /></label>
        </div>
      </details>

      <details className="panel-details">
        <summary>烘焙、库存与风味 <span className="ml-1 text-xs font-normal text-muted-foreground">选填</span></summary>
        <div className="panel-content space-y-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <ComboSelect field="roaster" label="烘焙商" value={roaster} onChange={setRoaster} placeholder="选择或输入" />
            <label className="form-field"><span className="form-label">烘焙度</span><select className="form-control" value={roastLevel} onChange={(event) => setRoastLevel(event.target.value)}>{ROAST_OPTIONS.map((option) => <option key={option} value={option}>{option || '未选择'}</option>)}</select></label>
            <label className="form-field"><span className="form-label">价格（元）</span><Input className="h-10" type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
            <label className="form-field"><span className="form-label">建议养豆天数</span><Input className="h-10" type="number" min="0" value={restDays} onChange={(event) => setRestDays(event.target.value)} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input className="size-4 accent-primary" type="checkbox" checked={customRestDays} onChange={(event) => setCustomRestDays(event.target.checked)} /> 使用自订养豆期</label>
          <p className="text-xs leading-5 text-muted-foreground">14 天是应用预设，不是针对当前豆子的烘焙商建议；勾选“自订”后以你填写的养豆期为准。</p>
          <label className="form-field"><span className="form-label">标注风味（逗号分隔）</span><Input className="h-10" value={flavorNotes} onChange={(event) => setFlavorNotes(event.target.value)} placeholder="花香, 柑橘, 红茶" /></label>
        </div>
      </details>

      <div className={`grid gap-3 ${onCancel ? 'grid-cols-[1fr_2fr]' : ''}`}>
        {onCancel && <Button type="button" variant="outline" className="h-11" onClick={onCancel}><X /> 取消新增</Button>}
        <Button type="submit" className="h-11" disabled={busy || saving}>{busy || saving ? <LoaderCircle className="animate-spin" /> : <Check />} {busy ? '识别中…' : saving ? '正在入库…' : '确认入库'}</Button>
      </div>
    </form>
  );
}
