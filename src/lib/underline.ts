import type { LongText } from '../types';
import { annotateWithKuromoji } from './kuromoji';

export type UnderlineSource = 'auto' | 'llm' | 'manual' | 'none';

export interface Candidate {
  id: string;
  textId: string;
  title: string;
  sentence: string;
  annotated: string;
  source: UnderlineSource;
}

const CLOSERS = ['」', '』', '）', '】', '〉', '》', '”', '"', "'"];

/** 古文長文を一文ずつに分割する（句点・感嘆符・疑問符、改行を区切りとする）。 */
export function splitSentences(body: string): string[] {
  const text = body.replace(/\r/g, '');
  const sentences: string[] = [];
  let buffer = '';

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\n') {
      if (buffer.trim()) sentences.push(buffer.trim());
      buffer = '';
      continue;
    }
    buffer += char;
    if ('。！？!?'.includes(char)) {
      let j = i + 1;
      while (j < text.length && CLOSERS.includes(text[j])) {
        buffer += text[j];
        j += 1;
      }
      i = j - 1;
      if (buffer.trim()) sentences.push(buffer.trim());
      buffer = '';
    }
  }
  if (buffer.trim()) sentences.push(buffer.trim());
  return sentences.filter((sentence) => sentence.length > 0);
}

export function stripTags(value: string): string {
  return value
    .replace(/<u data-target="true">/g, '')
    .replace(/<\/u>/g, '')
    .replace(/<u>/g, '');
}

export function hasTargetTag(value: string): boolean {
  return /<u data-target="true">[\s\S]*?<\/u>/.test(value);
}

export function getTargetText(value: string): string {
  const match = value.match(/<u data-target="true">([\s\S]*?)<\/u>/);
  return match ? match[1] : '';
}

/** 傍線タグをすべて外す。 */
export function clearUnderline(value: string): string {
  return stripTags(value);
}

/** 手動選択した範囲に傍線タグを付与する（既存タグは除去してから適用）。 */
export function setUnderline(
  annotated: string,
  start: number,
  end: number
): string {
  const plain = stripTags(annotated);
  const safeStart = Math.max(0, Math.min(start, plain.length));
  const safeEnd = Math.max(safeStart, Math.min(end, plain.length));
  if (safeEnd <= safeStart) {
    throw new Error('傍線を引く文字列を選択してください。');
  }
  return (
    plain.slice(0, safeStart) +
    '<u data-target="true">' +
    plain.slice(safeStart, safeEnd) +
    '</u>' +
    plain.slice(safeEnd)
  );
}

/** 蓄積された長文DBから、指定語句を含む一文を抽出する。 */
export function findCandidates(longTexts: LongText[], word: string): Candidate[] {
  const target = word.trim();
  if (!target) return [];
  const candidates: Candidate[] = [];
  for (const text of longTexts) {
    const sentences = splitSentences(text.body);
    sentences.forEach((sentence, index) => {
      if (!sentence.includes(target)) return;
      candidates.push({
        id: `${text.id}:${index}`,
        textId: text.id,
        title: text.title || '無題',
        sentence,
        annotated: sentence,
        source: 'none'
      });
    });
  }
  return candidates;
}

/** 第1段階の自動傍線を候補へ適用する。 */
export async function autoAnnotateCandidates(
  candidates: Candidate[],
  word: string
): Promise<Candidate[]> {
  const results: Candidate[] = [];
  for (const candidate of candidates) {
    const result = await annotateWithKuromoji(candidate.sentence, word);
    results.push({
      ...candidate,
      annotated: result.annotated,
      source: result.matched ? 'auto' : 'none'
    });
  }
  return results;
}
