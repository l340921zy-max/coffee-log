import { useEffect, useRef, useState } from 'react';
import { Database, Download, HardDrive, Map, Upload } from 'lucide-react';
import { downloadJson } from '../lib/exporter';
import { importAll, listBeans, listBrews, validateExportPayload } from '../lib/db';
import OriginMap from './OriginMap';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';

const LAST_BACKUP_KEY = 'coffee-log.lastBackupAt';

interface Props {
  onChanged?: () => void;
  refreshKey?: number;
}

export default function DataControls({ onChanged, refreshKey = 0 }: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [hint, setHint] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [counts, setCounts] = useState({ beans: 0, brews: 0 });
  const [lastBackup, setLastBackup] = useState(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY) ?? '';
    } catch {
      return '';
    }
  });

  async function refreshSummary() {
    const [beans, brews] = await Promise.all([listBeans(), listBrews()]);
    setCounts({ beans: beans.length, brews: brews.length });
  }

  useEffect(() => {
    void refreshSummary();
  }, [refreshKey]);

  async function handleExport() {
    try {
      await downloadJson();
      const now = new Date().toISOString();
      setLastBackup(now);
      try {
        localStorage.setItem(LAST_BACKUP_KEY, now);
      } catch {
        // The downloaded backup is still valid if this preference cannot be saved.
      }
      setHint('备份文件已导出，请把它保存到可靠的位置。');
    } catch (error) {
      setHint(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 80 * 1024 * 1024) throw new Error('备份文件超过 80MB，请确认它是否为本应用导出的 JSON');
      const parsed: unknown = JSON.parse(await file.text());
      validateExportPayload(parsed);
      const expectedPhotos = parsed.beans.filter((bean) => bean.photoDataUrl).length;
      const confirmed = window.confirm(
        `备份中有 ${parsed.beans.length} 包豆子、${parsed.brews.length} 条记录、${expectedPhotos} 张照片。导入会清空当前 ${counts.beans} 包豆子和 ${counts.brews} 条记录，建议先导出当前备份。确定继续吗？`,
      );
      if (!confirmed) return;
      const restored = await importAll(parsed);
      await refreshSummary();
      setHint(`导入完成：${restored.beans} 包豆子、${restored.brews} 条记录、${restored.photos} 张照片均已恢复并通过数量校验。`);
      onChanged?.();
    } catch (error) {
      setHint(`导入失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">数据与备份</h2>
        <p className="mt-1 text-sm text-muted-foreground">不注册账号，数据只保存在当前浏览器里。</p>
      </div>

      <Card className="bg-primary text-primary-foreground ring-0">
        <CardContent className="flex items-center gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/10"><HardDrive className="size-5" /></div>
          <div><p className="text-sm opacity-75">本机豆仓</p><p className="mt-1 text-lg font-semibold">{counts.beans} 包豆子 · {counts.brews} 条记录</p></div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 size-5 shrink-0 text-primary" />
            <div><h3 className="font-medium">JSON 完整备份</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">包含豆子、冲煮记录、自定义选项和豆袋照片。清理浏览器数据或换设备前，请先导出。</p></div>
          </div>
          <p className="text-xs text-muted-foreground">最近导出：{lastBackup ? new Date(lastBackup).toLocaleString('zh-CN') : '尚未记录'}</p>
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" className="h-10" onClick={() => void handleExport()}><Download /> 导出备份</Button>
            <Button type="button" variant="outline" className="h-10" onClick={() => fileRef.current?.click()}><Upload /> 导入备份</Button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => void handleFile(event.target.files?.[0])} />
          {hint && <p role="status" className="rounded-xl bg-accent px-4 py-3 text-sm leading-6 text-accent-foreground">{hint}</p>}
        </CardContent>
      </Card>

      <details className="panel-details" onToggle={(event) => setMapOpen(event.currentTarget.open)}>
        <summary><span className="inline-flex items-center gap-2"><Map className="size-4" /> 产区点亮地图</span></summary>
        <div className="panel-content py-4">
          <p className="mb-3 text-xs leading-5 text-muted-foreground">深色世界地图按国家点亮；有豆子档案即点亮，点击可查看豆子与冲煮记录。</p>
          {mapOpen && <OriginMap refreshKey={refreshKey} />}
        </div>
      </details>
    </div>
  );
}
