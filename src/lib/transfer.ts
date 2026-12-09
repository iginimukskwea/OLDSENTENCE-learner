import type { DataBundle } from '../types';
import { exportBundle } from './storage';

export function downloadBundle(userId: string, userName?: string): DataBundle {
  const bundle = exportBundle(userId, userName);
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const safeName = (userName || 'user').replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]/g, '');
  anchor.href = url;
  anchor.download = `kobun-data-${safeName || 'user'}-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return bundle;
}

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

export function parseBundle(text: string): DataBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('JSONの読み込みに失敗しました。');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('データ形式が正しくありません。');
  }
  const raw = parsed as Record<string, unknown>;
  if (raw.app !== 'kobun') {
    throw new Error('このアプリのエクスポートファイルではありません。');
  }
  const arrayOrEmpty = <T>(value: unknown): T[] =>
    isArray(value) ? (value as T[]) : [];

  return {
    app: 'kobun',
    version: typeof raw.version === 'number' ? raw.version : 1,
    exportedAt:
      typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    userName: typeof raw.userName === 'string' ? raw.userName : undefined,
    customWords: arrayOrEmpty(raw.customWords),
    longTexts: arrayOrEmpty(raw.longTexts),
    generated: arrayOrEmpty(raw.generated),
    queue: arrayOrEmpty(raw.queue),
    history: arrayOrEmpty(raw.history),
    settings:
      raw.settings && typeof raw.settings === 'object'
        ? {
            endpoint: String(
              (raw.settings as Record<string, unknown>).endpoint ?? ''
            ),
            model: String((raw.settings as Record<string, unknown>).model ?? '')
          }
        : { endpoint: '', model: '' }
  };
}
