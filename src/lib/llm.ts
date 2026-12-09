import type { LlmSettings } from '../types';
import { stripTags } from './underline';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

interface ChatResponse {
  choices?: Array<{
    message?: { content?: unknown };
    text?: unknown;
  }>;
  content?: unknown;
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          const value = (part as Record<string, unknown>).text;
          if (typeof value === 'string') return value;
        }
        return '';
      })
      .join('');
  }
  return '';
}

/** OpenAI互換の /v1/chat/completions を呼び出す。 */
export async function chatCompletion(
  settings: LlmSettings,
  messages: ChatMessage[],
  options: ChatOptions = {}
): Promise<string> {
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 60000
  );

  try {
    const response = await fetch(settings.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        messages,
        temperature: options.temperature ?? 0.15,
        max_tokens: options.maxTokens ?? 350
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `LLMエラー (${response.status}) ${detail.slice(0, 180).replace(/\s+/g, ' ')}`
      );
    }

    const data = (await response.json()) as ChatResponse;
    const choice = data.choices?.[0];
    const text =
      contentToText(choice?.message?.content) ||
      contentToText(choice?.text) ||
      contentToText(data.content);
    if (!text.trim()) {
      throw new Error('LLMの応答が空でした。');
    }
    return text.trim();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('LLMの応答がタイムアウトしました。');
    }
    if (error instanceof TypeError) {
      throw new Error(
        'LLMサーバーに接続できません。URLとサーバー起動、CORS設定を確認してください。'
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

function extractJson(text: string): Record<string, unknown> | null {
  const cleaned = text
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  const attempts = [cleaned];
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) attempts.push(cleaned.slice(start, end + 1));

  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt) as unknown;
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

export function clampText(value: string, max: number): string {
  return [...value.trim()].slice(0, max).join('');
}

export interface MeaningTranslation {
  meaning: string;
  translation: string;
  note: string;
}

interface MeaningParams {
  word: string;
  sentence: string;
  meanings: string[];
  partOfSpeech: string;
  connection?: string;
  conjugationType?: string;
}

/**
 * 辞書の意味リストだけを候補として、文脈に合う意味1つと
 * 10字以内の現代語訳をLLMに作らせる（文法情報の捏造を防ぐプロンプト）。
 */
export async function askMeaningAndTranslation(
  settings: LlmSettings,
  params: MeaningParams
): Promise<MeaningTranslation> {
  const meaningList = JSON.stringify(params.meanings);
  const rules = [
    `【対象語句】${params.word}`,
    `【品詞】${params.partOfSpeech}`,
    params.connection ? `【接続】${params.connection}` : '',
    params.conjugationType ? `【活用型】${params.conjugationType}` : '',
    `【意味リスト】${meaningList}`,
    `【例文】${stripTags(params.sentence)}`,
    '',
    '【指示】',
    `1. 例文中の「${params.word}」の文脈に最も当てはまる意味を、上の意味リストから1つだけ選んでください。リストにない表現を創作してはいけません。`,
    '2. 例文全体の現代語訳を、10文字以内の簡潔な日本語で作成してください。',
    '3. 接続・活用などの文法情報は与えられた情報だけを使い、推測で補わないでください。',
    '4. 出力は {"meaning":"...","translation":"...","note":"..."} のJSONだけにしてください。noteは40文字以内の補足です。'
  ]
    .filter(Boolean)
    .join('\n');

  const text = await chatCompletion(
    settings,
    [
      {
        role: 'system',
        content:
          'あなたは高校古文の専門家です。与えられた意味リストの範囲だけで判断し、文法規則を捏造しないでください。必ずJSONのみを出力します。'
      },
      { role: 'user', content: rules }
    ],
    { temperature: 0.1, maxTokens: 300 }
  );

  const json = extractJson(text);
  const rawMeaning =
    typeof json?.meaning === 'string' ? json.meaning.trim() : '';
  let meaning = params.meanings.find((item) => item.trim() === rawMeaning) ?? '';
  if (!meaning && rawMeaning) {
    meaning =
      params.meanings.find(
        (item) =>
          rawMeaning.includes(item.trim()) || item.trim().includes(rawMeaning)
      ) ?? '';
  }

  const rawTranslation =
    typeof json?.translation === 'string' ? json.translation.replace(/\s+/g, '') : '';
  const note = typeof json?.note === 'string' ? clampText(json.note, 80) : '';

  return {
    meaning,
    translation: clampText(rawTranslation, 10),
    note
  };
}

/** 第2段階: 形態素解析で特定できない場合に、LLMへ傍線タグ付けを依頼する。 */
export async function annotateWithLlm(
  settings: LlmSettings,
  sentence: string,
  word: string
): Promise<string> {
  const plain = stripTags(sentence);
  const text = await chatCompletion(
    settings,
    [
      {
        role: 'system',
        content:
          'あなたは古文の校閲者です。指定された箇所だけをタグで囲み、他の文字は一字も変更しないでください。JSONのみを出力します。'
      },
      {
        role: 'user',
        content: [
          `次の古文の一文で、対象語「${word}」に当たる箇所だけを <u data-target="true"> と </u> で囲んでください。`,
          '・文を書き換えたり、語を補ったりしないでください。',
          '・タグは1組だけにしてください。',
          `【文】${plain}`,
          '出力は {"annotated":"..."} のJSONだけにしてください。'
        ].join('\n')
      }
    ],
    { temperature: 0, maxTokens: 250 }
  );

  const json = extractJson(text);
  const annotated = typeof json?.annotated === 'string' ? json.annotated.trim() : '';
  if (!annotated) return '';
  if (!/<u data-target="true">[\s\S]*?<\/u>/.test(annotated)) return '';
  if (stripTags(annotated) !== plain) return '';
  return annotated;
}

/** 設定画面の接続テスト。 */
export async function testLlm(settings: LlmSettings): Promise<string> {
  const reply = await chatCompletion(
    settings,
    [
      {
        role: 'user',
        content: '接続テストです。「OK」とだけ返してください。'
      }
    ],
    { temperature: 0, maxTokens: 16, timeoutMs: 15000 }
  );
  return reply;
}
