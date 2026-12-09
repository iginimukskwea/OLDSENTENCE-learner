import { gunzipSync } from 'fflate';

export interface KuromojiToken {
  surface_form: string;
  base_form: string;
  pos: string;
  pos_detail_1: string;
}

interface KuromojiTokenizer {
  tokenize(text: string): KuromojiToken[];
}

interface KuromojiBuilder {
  builder(options: { dicPath: string }): {
    build(
      callback: (error: unknown, tokenizer: KuromojiTokenizer) => void
    ): void;
  };
}

declare global {
  interface Window {
    kuromoji?: KuromojiBuilder;
    __kobunGunzip?: (bytes: Uint8Array) => Uint8Array;
  }
}

const TARGET_OPEN = '<u data-target="true">';
const TARGET_CLOSE = '</u>';

let scriptPromise: Promise<void> | null = null;
let tokenizerPromise: Promise<KuromojiTokenizer> | null = null;

function baseUrl(): string {
  return import.meta.env.BASE_URL || '/';
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function loadScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('kuromojiはブラウザでのみ利用できます。'));
  }
  window.__kobunGunzip = (bytes) => {
    try {
      return gunzipSync(bytes);
    } catch {
      // 開発サーバーが .gz を Content-Encoding で自動展開する場合は生バイトを返す
      return bytes;
    }
  };
  if (window.kuromoji) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${baseUrl()}vendor/kuromoji.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('kuromoji.jsの読み込みに失敗しました。'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function getTokenizer(): Promise<KuromojiTokenizer> {
  if (!tokenizerPromise) {
    tokenizerPromise = (async () => {
      await loadScript();
      const kuromoji = window.kuromoji;
      if (!kuromoji) throw new Error('kuromojiが利用できません。');
      const build = new Promise<KuromojiTokenizer>((resolve, reject) => {
        kuromoji
          .builder({ dicPath: `${baseUrl()}vendor/kuromoji-dict/` })
          .build((error, tokenizer) => {
            if (error || !tokenizer) {
              reject(new Error('kuromoji辞書の読み込みに失敗しました。'));
              return;
            }
            resolve(tokenizer);
          });
      });
      return await withTimeout(
        build,
        30000,
        'kuromoji辞書の読み込みがタイムアウトしました。'
      );
    })().catch((error) => {
      tokenizerPromise = null;
      throw error;
    });
  }
  return tokenizerPromise;
}

function wrapAt(sentence: string, start: number, end: number): string {
  return (
    sentence.slice(0, start) +
    TARGET_OPEN +
    sentence.slice(start, end) +
    TARGET_CLOSE +
    sentence.slice(end)
  );
}

export interface KuromojiAnnotation {
  annotated: string;
  matched: boolean;
}

/**
 * 第1段階: 形態素解析で基本形（原形）一致する箇所に傍線タグを付与する。
 * 単独トークンで一致しない場合は連続トークンの表層形でも照合する。
 */
export async function annotateWithKuromoji(
  sentence: string,
  word: string
): Promise<KuromojiAnnotation> {
  const target = word.trim();
  if (!sentence || !target) return { annotated: sentence, matched: false };

  let tokenizer: KuromojiTokenizer;
  try {
    tokenizer = await getTokenizer();
  } catch {
    return { annotated: sentence, matched: false };
  }

  const tokens = tokenizer.tokenize(sentence);
  // トークン表層形を文頭から順に位置合わせする（空白の取りこぼしに強い）
  const offsets: number[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const found = sentence.indexOf(token.surface_form, cursor);
    const start = found >= 0 ? found : cursor;
    offsets.push(start);
    cursor = start + token.surface_form.length;
  }

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.surface_form === target || token.base_form === target) {
      return {
        annotated: wrapAt(sentence, offsets[i], offsets[i] + token.surface_form.length),
        matched: true
      };
    }
  }

  for (let i = 0; i < tokens.length; i += 1) {
    let surface = '';
    for (let j = i; j < tokens.length && surface.length < target.length; j += 1) {
      surface += tokens[j].surface_form;
      if (surface === target) {
        return {
          annotated: wrapAt(sentence, offsets[i], offsets[i] + surface.length),
          matched: true
        };
      }
    }
  }

  return { annotated: sentence, matched: false };
}
