export interface BeanFields {
  name?: string;
  country?: string;
  process?: string;
  region?: string;
  estate?: string;
  roaster?: string;
  roastDate?: string;
  roastLevel?: string;
  variety?: string;
  altitude?: string;
  flavor?: string;
}

export interface RecognizeResult {
  fields: BeanFields;
  source: 'ai';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

function recognizeEndpoint(): string {
  const configured = (import.meta.env.VITE_RECOGNIZE_URL as string | undefined)?.trim();
  if (configured) return configured;
  if (window.location.protocol === 'https:') {
    throw new Error('线上版尚未配置 VITE_RECOGNIZE_URL，将继续尝试本地 OCR');
  }
  return `${window.location.protocol}//${window.location.hostname}:8787/recognize`;
}

export async function recognizeWithLLM(photo: Blob, signal?: AbortSignal): Promise<RecognizeResult> {
  const image = await blobToDataUrl(photo);
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(() => controller.abort(new Error('识别超时（35 秒），请重试或使用本地 OCR')), 35000);
  if (signal?.aborted) abort();
  try {
    const accessToken = (import.meta.env.VITE_PROXY_ACCESS_TOKEN as string | undefined)?.trim();
    const response = await fetch(recognizeEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { 'X-Coffee-Log-Key': accessToken } : {}),
      },
      body: JSON.stringify({ image }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error ?? `识别服务返回 ${response.status}`);
    }
    const payload = (await response.json()) as { fields?: BeanFields };
    if (!payload.fields || typeof payload.fields !== 'object') throw new Error('识别服务返回格式不正确');
    return { fields: payload.fields, source: 'ai' };
  } catch (error) {
    if (controller.signal.aborted) {
      if (signal?.aborted) throw new Error('已取消识别');
      throw new Error('识别超时（35 秒），将继续尝试本地 OCR');
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
