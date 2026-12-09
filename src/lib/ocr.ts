import { createWorker } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface OcrProgress {
  status: string;
  progress: number;
}

export interface PdfProgress extends OcrProgress {
  page: number;
  pages: number;
  phase: 'render' | 'ocr';
}

type OcrWorker = Awaited<ReturnType<typeof createWorker>>;

let workerPromise: Promise<OcrWorker> | null = null;
let activeProgress: ((progress: OcrProgress) => void) | null = null;

function getWorker(onProgress?: (progress: OcrProgress) => void): Promise<OcrWorker> {
  activeProgress = onProgress ?? null;
  if (!workerPromise) {
    workerPromise = createWorker('jpn', 1, {
      logger: (message) => {
        if (!activeProgress) return;
        const progress =
          typeof message.progress === 'number' ? message.progress : 0;
        activeProgress({ status: message.status || '処理中', progress });
      }
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

export async function terminateOcrWorker(): Promise<void> {
  if (!workerPromise) return;
  try {
    const worker = await workerPromise;
    await worker.terminate();
  } catch {
    /* ignore */
  } finally {
    workerPromise = null;
    activeProgress = null;
  }
}

async function recognize(
  image: Blob | HTMLCanvasElement,
  onProgress?: (progress: OcrProgress) => void
): Promise<string> {
  const worker = await getWorker(onProgress);
  activeProgress = onProgress ?? null;
  const { data } = await worker.recognize(image);
  return (data.text ?? '').replace(/\r/g, '').trim();
}

export interface CompressedImage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

async function loadBitmap(
  file: File
): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through to Image element */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 長辺1600px・JPEG品質80%に自動リサイズ・圧縮する。 */
export async function compressImage(
  file: File,
  maxEdge = 1600,
  quality = 0.8
): Promise<CompressedImage> {
  const bitmap = await loadBitmap(file);
  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;
  const scale = Math.min(1, maxEdge / Math.max(originalWidth, originalHeight));
  const width = Math.max(1, Math.round(originalWidth * scale));
  const height = Math.max(1, Math.round(originalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvasを初期化できませんでした。');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) =>
        result ? resolve(result) : reject(new Error('画像の圧縮に失敗しました。')),
      'image/jpeg',
      quality
    );
  });

  return {
    blob,
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width,
    height,
    originalWidth,
    originalHeight
  };
}

export async function ocrImageFile(
  file: File,
  onProgress?: (progress: OcrProgress) => void
): Promise<{ text: string; compressed: CompressedImage }> {
  const compressed = await compressImage(file);
  const text = await recognize(compressed.blob, onProgress);
  return { text, compressed };
}

export async function ocrPdfFile(
  file: File,
  onProgress?: (progress: PdfProgress) => void
): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages = pdf.numPages;
  const output: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
      onProgress?.({
        page: pageNumber,
        pages,
        phase: 'render',
        status: `${pageNumber}/${pages}ページを描画中`,
        progress: (pageNumber - 1) / pages
      });

      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(
        3,
        Math.max(1.5, 1600 / Math.max(baseViewport.width, baseViewport.height))
      );
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvasを初期化できませんでした。');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport }).promise;

      const text = await recognize(canvas, (progress) => {
        onProgress?.({
          page: pageNumber,
          pages,
          phase: 'ocr',
          status: `${pageNumber}/${pages}ページをOCR中`,
          progress: ((pageNumber - 1) + progress.progress) / pages
        });
      });
      output.push(text);
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  return output.join('\n\n').trim();
}
