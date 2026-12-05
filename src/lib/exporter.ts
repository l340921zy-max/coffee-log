import { exportAll, importAll, type ExportPayload } from './db';

export async function downloadJson(): Promise<void> {
  const data = await exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `coffee-log-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function uploadJson(file: File): Promise<void> {
  const parsed = JSON.parse(await file.text()) as ExportPayload;
  await importAll(parsed);
}
