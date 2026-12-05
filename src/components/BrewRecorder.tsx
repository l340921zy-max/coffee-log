import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Mic, Save, Square, X } from 'lucide-react';
import { listBeans, listBrews, saveBrew } from '../lib/db';
import { parseBrewText, withDefaults } from '../lib/rules';
import { remainingOf } from '../lib/beanStatus';
import { isSpeechSupported, startChineseDictation } from '../lib/speech';
import ComboSelect from './ComboSelect';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';
import type { Bean, BrewMode, BrewRecord, FieldSource } from '../types';

const LAST_BEAN_KEY = 'coffee-log.lastBeanId';

function toDateInput(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function beanOptionLabel(bean: Bean, brews: BrewRecord[]): string {
  const batch = bean.roastDate ?? bean.purchaseDate ?? '未填日期';
  const done = bean.purchaseWeightG !== undefined && remainingOf(bean, brews) <= 0;
  return `${bean.name} · ${batch}${done ? ' · 已喝完' : ''}`;
}

interface Props {
  onSaved?: () => void;
  presetBeanId?: string;
  editBrew?: BrewRecord | null;
  onCancel?: () => void;
}

export default function BrewRecorder({ onSaved, presetBeanId, editBrew, onCancel }: Props) {
  const [beans, setBeans] = useState<Bean[]>([]);
  const [beansLoaded, setBeansLoaded] = useState(false);
  const [brews, setBrews] = useState<BrewRecord[]>([]);
  const [mode, setMode] = useState<BrewMode>('lazy');
  const [text, setText] = useState('');
  const [createdAt, setCreatedAt] = useState(() => toDateInput(new Date()));
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState('');
  const [hintError, setHintError] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const stopRef = useRef<(() => void) | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectedBeanId, setSelectedBeanId] = useState('');
  const [doseG, setDoseG] = useState('');
  const [waterG, setWaterG] = useState('');
  const [ratio, setRatio] = useState('');
  const [tempC, setTempC] = useState('');
  const [method, setMethod] = useState('');
  const [grindSize, setGrindSize] = useState('');
  const [brewTime, setBrewTime] = useState('');
  const [flavor, setFlavor] = useState('');
  const [lazyDose, setLazyDose] = useState('15');
  const [lazyDoseSource, setLazyDoseSource] = useState<FieldSource>('inferred');
  const [stageCount, setStageCount] = useState('');
  const [stages, setStages] = useState<Array<{ water: string; time: string }>>([]);

  useEffect(() => {
    let cancelled = false;
    setBeansLoaded(false);
    setMode(editBrew?.mode ?? 'lazy');
    setText(editBrew?.rawText ?? '');
    setCreatedAt(editBrew ? toDateInput(new Date(editBrew.createdAt)) : toDateInput(new Date()));
    setDoseG(editBrew?.doseG?.value != null ? String(editBrew.doseG.value) : '');
    setWaterG(editBrew?.waterG?.value != null ? String(editBrew.waterG.value) : '');
    setRatio(editBrew?.ratio?.value ?? '');
    setTempC(editBrew?.tempC?.value != null ? String(editBrew.tempC.value) : '');
    setMethod(editBrew?.method?.value ?? '');
    setGrindSize(editBrew?.grindSize?.value ?? '');
    setBrewTime(editBrew?.brewTime?.value ?? '');
    setFlavor(editBrew?.flavor?.value ?? '');
    setLazyDose(editBrew?.doseG?.value != null ? String(editBrew.doseG.value) : '15');
    setLazyDoseSource(editBrew?.doseG?.source ?? 'inferred');
    setStageCount(editBrew?.pourStages?.length ? String(editBrew.pourStages.length) : '');
    setStages(editBrew?.pourStages?.map((stage) => ({
      water: String(stage.waterG),
      time: String(stage.timeSec),
    })) ?? []);
    setHint('');

    void Promise.all([listBeans(), listBrews()]).then(([beanItems, brewItems]) => {
      if (cancelled) return;
      setBeans(beanItems);
      setBrews(brewItems);
      setBeansLoaded(true);
      if (editBrew) {
        const legacyMatch = beanItems.find((bean) => bean.name === editBrew.beanName?.value);
        setSelectedBeanId(editBrew.beanId ?? legacyMatch?.id ?? '');
        return;
      }
      let initialId = presetBeanId;
      if (!initialId) {
        try {
          initialId = localStorage.getItem(LAST_BEAN_KEY) ?? undefined;
        } catch {
          initialId = undefined;
        }
      }
      const validInitialId = beanItems.some((bean) => bean.id === initialId) ? initialId ?? '' : '';
      setSelectedBeanId(validInitialId || (beanItems.length === 1 ? beanItems[0].id : ''));
    });
    return () => {
      cancelled = true;
    };
  }, [editBrew, presetBeanId]);

  useEffect(() => () => {
    stopRef.current?.();
  }, []);

  function handleRecord() {
    if (recording) {
      stopRef.current?.();
      stopRef.current = null;
      setRecording(false);
      return;
    }
    if (!isSpeechSupported()) {
      setHint('当前 Safari 没有网页语音识别接口。已定位到输入框，请点 iPhone 键盘上的麦克风进行中文听写；识别后的文字仍可正常解析和保存。');
      textRef.current?.focus();
      return;
    }
    stopRef.current = startChineseDictation((chunk) => {
      setText((previous) => (previous ? `${previous}${chunk}` : chunk));
    });
    setRecording(true);
    setHint('正在听，说完后再点一次结束。');
  }

  function handleStageCountChange(value: string) {
    setStageCount(value);
    const count = Number(value);
    if (!value || Number.isNaN(count)) {
      setStages([]);
      return;
    }
    setStages((previous) => Array.from(
      { length: count },
      (_, index) => previous[index] ?? { water: '', time: '' },
    ));
  }

  async function handleSave() {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setHintError(false);
    try {
      await saveRecord();
    } catch (error) {
      setHintError(true);
      setHint(`保存失败：${error instanceof Error ? error.message : String(error)}。内容仍保留，请重试。`);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function saveRecord() {
    if (!beansLoaded) {
      setHint('豆子列表还在读取，请稍后再保存。');
      return;
    }
    const numericInputs = [lazyDose, doseG, waterG, tempC, ...stages.flatMap((stage) => [stage.water, stage.time])];
    if (numericInputs.some((value) => value.trim() && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      setHintError(true);
      setHint('粉量、水量、水温和注水时间必须是大于或等于 0 的数字。');
      return;
    }
    if (!createdAt || Number.isNaN(new Date(createdAt).getTime())) {
      setHintError(true);
      setHint('请选择有效的记录日期。');
      return;
    }
    const parsed = text.trim() ? parseBrewText(text, beans.map((bean) => bean.name)) : {};
    const selected = beans.find((bean) => bean.id === selectedBeanId);
    const mentionedMatches = parsed.beanName
      ? beans.filter((bean) => bean.name === parsed.beanName?.value)
      : [];
    if (!selected && mentionedMatches.length > 1) {
      setHintError(true);
      setHint('原文提到了一款有多包批次的豆子，请在下拉框中明确选择这一包。');
      return;
    }
    const mentioned = mentionedMatches[0];
    const preset = beans.find((bean) => bean.id === presetBeanId);
    const matched = selected ?? mentioned ?? preset;
    const resolvedBeanName = matched
      ? { value: matched.name, source: 'stated' as const }
      : parsed.beanName;

    const latestBrews = await listBrews();
    const editingSameBean = Boolean(editBrew && matched && (
      editBrew.beanId === matched.id
      || (!editBrew.beanId && editBrew.beanName?.value === matched.name)
    ));
    if (
      matched
      && matched.purchaseWeightG !== undefined
      && remainingOf(matched, latestBrews) <= 0
      && !editingSameBean
    ) {
      setHintError(true);
      setHint('这包豆子已经喝完了，不能新增记录。你仍可以编辑或删除它的历史记录。');
      return;
    }

    const proFields: Partial<BrewRecord> = {};
    if (mode === 'pro') {
      if (doseG.trim()) proFields.doseG = { value: Number(doseG), source: 'stated' };
      if (waterG.trim()) proFields.waterG = { value: Number(waterG), source: 'stated' };
      if (ratio.trim()) proFields.ratio = { value: ratio.trim(), source: 'stated' };
      if (tempC.trim()) proFields.tempC = { value: Number(tempC), source: 'stated' };
      if (method.trim()) proFields.method = { value: method.trim(), source: 'stated' };
      if (grindSize.trim()) proFields.grindSize = { value: grindSize.trim(), source: 'stated' };
      if (brewTime.trim()) proFields.brewTime = { value: brewTime.trim(), source: 'stated' };
      if (flavor.trim()) proFields.flavor = { value: flavor.trim(), source: 'stated' };
      const filledStages = stages
        .map((stage) => ({ waterG: Number(stage.water) || 0, timeSec: Number(stage.time) || 0 }))
        .filter((stage) => stage.waterG > 0 || stage.timeSec > 0);
      if (filledStages.length > 0) {
        const lastWater = filledStages[filledStages.length - 1].waterG;
        const totalWater = waterG.trim() ? Number(waterG) : parsed.waterG?.value ?? 225;
        if (lastWater > 0 && totalWater > 0 && lastWater !== totalWater) {
          const ok = window.confirm(
            `分段注水最后一段「注水至 ${lastWater}g」与水量 ${totalWater}g 不一致，是否把水量改为 ${lastWater}g？`,
          );
          if (ok) {
            proFields.waterG = { value: lastWater, source: 'stated' };
            setWaterG(String(lastWater));
          }
        }
        proFields.pourStages = filledStages;
      }
    } else {
      const dose = Number(lazyDose);
      proFields.doseG = { value: !Number.isNaN(dose) && dose >= 0 ? dose : 15, source: lazyDoseSource };
    }

    const nextDose = proFields.doseG?.value ?? parsed.doseG?.value ?? 15;
    if (matched?.purchaseWeightG !== undefined) {
      const previousDose = editingSameBean ? editBrew?.doseG?.value ?? 0 : 0;
      const available = remainingOf(matched, latestBrews) + previousDose;
      if (nextDose > available) {
        setHintError(true);
        setHint(`库存不足：这包豆当前可用 ${available}g，本次填写 ${nextDose}g。请减少粉量，或先在豆子详情中称重校准。`);
        return;
      }
    }

    const base = withDefaults({
      ...parsed,
      ...proFields,
      beanName: resolvedBeanName,
      beanId: matched?.id,
      mode,
      rawText: text,
      createdAt: createdAt ? new Date(createdAt).toISOString() : new Date().toISOString(),
    });
    const saved = editBrew ? { ...base, id: editBrew.id } : base;
    await saveBrew(saved);

    if (matched) {
      try {
        localStorage.setItem(LAST_BEAN_KEY, matched.id);
      } catch {
        // Storage is optional; saving the record does not depend on it.
      }
    }
    if (editBrew) {
      onSaved?.();
      onCancel?.();
      return;
    }

    setText('');
    setCreatedAt(toDateInput(new Date()));
    setDoseG('');
    setWaterG('');
    setRatio('');
    setTempC('');
    setMethod('');
    setGrindSize('');
    setBrewTime('');
    setFlavor('');
    setLazyDose('15');
    setLazyDoseSource('inferred');
    setStageCount('');
    setStages([]);
    const updatedBrews = [...latestBrews.filter((brew) => brew.id !== saved.id), saved];
    const after = matched?.purchaseWeightG !== undefined ? remainingOf(matched, updatedBrews) : undefined;
    setHint(matched
      ? `已记下，${matched.name} 的剩余量已更新。${after !== undefined ? `剩余约 ${after}g。` : ''}${after !== undefined && after <= 15 ? '库存已很少，下次记录前请先称重。' : ''}`
      : '已记下这杯咖啡。');
    onSaved?.();
  }

  const dictationButton = (
    <Button type="button" variant="outline" className="h-10" onClick={handleRecord}>
      {recording ? <Square /> : <Mic />}
      {recording ? '结束录音' : '语音输入'}
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{editBrew ? '编辑冲煮记录' : '饮一杯'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {editBrew ? '修改后，关联豆子的库存会自动重算。' : '默认只需要选豆子、确认粉量，然后保存。'}
          </p>
        </div>
        {editBrew && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            <X /> 取消
          </Button>
        )}
      </div>

      {!editBrew && (
        <div className="grid grid-cols-2 rounded-xl bg-muted p-1" aria-label="记录模式">
          {(['lazy', 'pro'] as BrewMode[]).map((item) => (
            <Button
              key={item}
              type="button"
              variant="ghost"
              className={`h-9 ${mode === item ? 'bg-background shadow-sm ring-1 ring-foreground/10' : 'text-muted-foreground'}`}
              onClick={() => setMode(item)}
              aria-pressed={mode === item}
            >
              {item === 'lazy' ? '快速记录' : '专业记录'}
            </Button>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-field">
              <span className="form-label">日期</span>
              <Input className="h-10" type="date" value={createdAt} onChange={(event) => setCreatedAt(event.target.value)} />
            </label>
            <label className="form-field">
              <span className="form-label">关联豆子</span>
              <select className="form-control" value={selectedBeanId} onChange={(event) => setSelectedBeanId(event.target.value)}>
                <option value="">未指定豆子</option>
                {beans.map((bean) => (
                  <option key={bean.id} value={bean.id}>{beanOptionLabel(bean, brews)}</option>
                ))}
              </select>
            </label>
          </div>

          {mode === 'lazy' ? (
            <div className="space-y-4">
              <div>{dictationButton}</div>
              <label className="form-field">
                <span className="form-label">原文 <span className="font-normal">（可选）</span></span>
                <textarea
                  ref={textRef}
                  className="form-textarea"
                  rows={3}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="例如：今天 V60，92 度，1 比 15，喝到花香"
                />
              </label>
              <div className="form-field">
                <label className="form-label" htmlFor="lazy-dose">粉量</label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="lazy-dose"
                      className="h-11 pr-10 text-base font-semibold"
                      type="number"
                      min="0"
                      value={lazyDose}
                      onChange={(event) => {
                        setLazyDose(event.target.value);
                        setLazyDoseSource('stated');
                      }}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">g</span>
                  </div>
                  {[12, 15, 18].map((dose) => (
                    <Button
                      key={dose}
                      type="button"
                      variant={lazyDose === String(dose) ? 'secondary' : 'outline'}
                      className="h-11"
                      onClick={() => {
                        setLazyDose(String(dose));
                        setLazyDoseSource('stated');
                      }}
                    >
                      {dose}g
                    </Button>
                  ))}
                </div>
                <p className="text-xs leading-5 text-muted-foreground">默认 15g 来自应用预设；未修改时标为“应用默认”，修改后按你填写的值保存。</p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                <label className="form-field"><span className="form-label">粉量（g）</span><Input className="h-10" type="number" min="0" value={doseG} onChange={(event) => setDoseG(event.target.value)} placeholder="15" /></label>
                <label className="form-field"><span className="form-label">水量（ml）</span><Input className="h-10" type="number" min="0" value={waterG} onChange={(event) => setWaterG(event.target.value)} placeholder="225" /></label>
                <label className="form-field"><span className="form-label">粉水比</span><Input className="h-10" value={ratio} onChange={(event) => setRatio(event.target.value)} placeholder="1:15" /></label>
                <label className="form-field"><span className="form-label">水温（℃）</span><Input className="h-10" type="number" min="0" value={tempC} onChange={(event) => setTempC(event.target.value)} placeholder="92" /></label>
                <ComboSelect field="method" label="滤杯" value={method} onChange={setMethod} placeholder="V60" />
                <label className="form-field"><span className="form-label">研磨度</span><Input className="h-10" value={grindSize} onChange={(event) => setGrindSize(event.target.value)} placeholder="中细" /></label>
                <label className="form-field"><span className="form-label">总时长</span><Input className="h-10" value={brewTime} onChange={(event) => setBrewTime(event.target.value)} placeholder="2:30" /></label>
                <label className="form-field"><span className="form-label">风味</span><Input className="h-10" value={flavor} onChange={(event) => setFlavor(event.target.value)} placeholder="花香、柑橘" /></label>
              </div>

              <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs leading-5 text-muted-foreground">留空参数由应用预设补齐：15g 粉、225ml 水、1:15、92℃、V60；历史记录会标注“应用默认”。</p>

              <div className="rounded-xl border bg-muted/30 p-3">
                <label className="form-field">
                  <span className="form-label">分段注水（可选）</span>
                  <select className="form-control bg-background" value={stageCount} onChange={(event) => handleStageCountChange(event.target.value)}>
                    <option value="">不设分段</option>
                    {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count} 段</option>)}
                  </select>
                </label>
                {stages.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {stages.map((stage, index) => (
                      <div className="grid grid-cols-2 gap-3" key={index}>
                        <label className="form-field"><span className="form-label">第 {index + 1} 段 · 注水至（g）</span><Input className="h-10 bg-background" type="number" min="0" value={stage.water} onChange={(event) => setStages((previous) => previous.map((item, itemIndex) => itemIndex === index ? { ...item, water: event.target.value } : item))} placeholder="30" /></label>
                        <label className="form-field"><span className="form-label">时间（秒）</span><Input className="h-10 bg-background" type="number" min="0" value={stage.time} onChange={(event) => setStages((previous) => previous.map((item, itemIndex) => itemIndex === index ? { ...item, time: event.target.value } : item))} placeholder="30" /></label>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {dictationButton}
                <label className="form-field">
                  <span className="form-label">备注</span>
                  <textarea ref={textRef} className="form-textarea" rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="补充说明，例如：今天喝到花香、回甘明显" />
                </label>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Button type="button" className="h-11 w-full" disabled={!beansLoaded || saving} onClick={() => void handleSave()}>
        {saving ? <LoaderCircle className="animate-spin" /> : <Save />} {saving ? '正在保存…' : beansLoaded ? (editBrew ? '保存修改' : '保存这杯') : '正在读取豆子…'}
      </Button>
      {hint && <p role={hintError ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm leading-6 ${hintError ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground'}`}>{hint}</p>}
    </div>
  );
}
