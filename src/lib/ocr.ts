import { createWorker } from 'tesseract.js';

type OcrWorker = Awaited<ReturnType<typeof createWorker>>;

export interface OcrResult {
  text: string;
  confidence: number;
}

let workerPromise: Promise<OcrWorker> | null = null;
let progressSink: ((progress: number) => void) | null = null;

const OCR_ROOT = new URL(`${import.meta.env.BASE_URL}ocr`, window.location.href).href.replace(/\/$/, '');

function getWorker(): Promise<OcrWorker> {
  if (!workerPromise) {
    workerPromise = createWorker('chi_sim', 1, {
      workerPath: `${OCR_ROOT}/worker.min.js`,
      corePath: `${OCR_ROOT}/core`,
      langPath: `${OCR_ROOT}/lang`,
      logger: (message: { status?: string; progress?: number }) => {
        if (message.status === 'recognizing text' && progressSink) {
          progressSink(Math.max(0, Math.min(1, message.progress ?? 0)));
        }
      },
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/** 页面加载时预热引擎，worker、WASM 与中文语言包均从本站按需加载。 */
export function preloadOcr(): Promise<void> {
  return getWorker().then(() => undefined).catch(() => undefined);
}

/** 手机原图太大，先压到 1600px 再识别，速度提升明显。 */
async function shrinkImage(file: Blob, maxSide = 1600): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= maxSide) {
      bitmap.close();
      return file;
    }
    const scale = maxSide / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.88);
    });
  } catch {
    return file;
  }
}

/**
 * 本地 OCR：复用同一个 worker，只抽豆名、烘焙日期、国家三个字段。
 * 首次从本站加载中文语言包，之后复用缓存。
 */
export async function recognizeBeanPhoto(
  file: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<OcrResult> {
  progressSink = onProgress ?? null;
  let timedOut = false;
  let stopped = false;
  let rejectAbort: (error: Error) => void = () => undefined;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    const pending = workerPromise;
    workerPromise = null;
    void pending?.then((worker) => worker.terminate()).catch(() => undefined);
    rejectAbort(new Error(timedOut ? '本地 OCR 超时（60 秒），请直接手填' : '已取消识别'));
  };
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const timer = window.setTimeout(() => {
    timedOut = true;
    stop();
  }, 60000);
  if (signal?.aborted) stop();
  else signal?.addEventListener('abort', stop, { once: true });
  try {
    const worker = await Promise.race([getWorker(), aborted]);
    const image = await shrinkImage(file);
    const result = await Promise.race([worker.recognize(image), aborted]);
    return {
      text: result.data.text,
      confidence: Math.max(0, Math.min(1, result.data.confidence / 100)),
    };
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    progressSink = null;
  }
}
