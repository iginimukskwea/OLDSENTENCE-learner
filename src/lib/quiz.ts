import type {
  AnswerResult,
  DictEntry,
  Format,
  GeneratedQuestion,
  MasterDict,
  Mode,
  PreparedQuestion,
  SampleQuestion
} from '../types';
import { augmentDict, buildEntryMap } from './dict';

export function shuffle<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const MAX_OPTION_LENGTH = 10;

function isUsableOption(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_OPTION_LENGTH;
}

/**
 * 四択の選択肢を組み立てる。
 * - 文法: まず同じ語の meanings から正解以外をダミーに採用し、
 *   4つに満たない場合のみ他の語の meanings で補完する。
 * - 単語: 他の単語の代表的な意味からダミーを採用する。
 */
export function buildChoices(
  sample: SampleQuestion,
  entry: DictEntry,
  dict: MasterDict
): string[] {
  const correct = sample.correctMeaning.trim();
  const used = new Set<string>([correct]);
  const distractors: string[] = [];

  const addFrom = (pool: readonly string[]) => {
    for (const raw of shuffle(pool)) {
      if (distractors.length >= 3) return;
      const value = raw.trim();
      if (!isUsableOption(value) || used.has(value)) continue;
      used.add(value);
      distractors.push(value);
    }
  };

  if (sample.mode === 'grammar') {
    // 1) 同じ語の意味を優先
    addFrom(entry.meanings.filter((m) => m.trim() !== correct));
    // 2) 他の文法語の意味で補完
    if (distractors.length < 3) {
      addFrom(
        dict.grammar.filter((g) => g.id !== entry.id).flatMap((g) => g.meanings)
      );
    }
    // 3) それでも足りなければ単語の意味で補完
    if (distractors.length < 3) {
      addFrom(dict.vocabulary.flatMap((v) => v.meanings));
    }
  } else {
    // 単語: 他の単語の代表的な意味を使用
    addFrom(
      dict.vocabulary.filter((v) => v.id !== entry.id).map((v) => v.meanings[0])
    );
    if (distractors.length < 3) {
      addFrom(dict.vocabulary.flatMap((v) => v.meanings));
    }
    if (distractors.length < 3) {
      addFrom(dict.grammar.flatMap((g) => g.meanings));
    }
  }

  const fallback = ['その他', '別の意味', '不明'];
  for (const value of fallback) {
    if (distractors.length >= 3) break;
    if (used.has(value)) continue;
    used.add(value);
    distractors.push(value);
  }

  return shuffle([correct, ...distractors.slice(0, 3)]);
}

function clampOption(value: string): string {
  return value.trim().slice(0, MAX_OPTION_LENGTH);
}

function shortMeaning(meanings: readonly string[], fallback: string): string {
  const short = meanings.find((m) => m.trim() && m.trim().length <= MAX_OPTION_LENGTH);
  if (short) return short.trim();
  const first = meanings[0]?.trim() || fallback;
  return clampOption(first);
}

function sampleFromEntry(entry: DictEntry): SampleQuestion {
  return {
    id: `auto_${entry.id}`,
    mode: entry.category,
    dictId: entry.id,
    correctMeaning: shortMeaning(entry.meanings, entry.word),
    acceptKeywords: entry.meanings
  };
}

/**
 * サンプル問題を辞書項目と突き合わせてセッションを作る。
 * 完全版辞書に差し替えてサンプルIDが存在しない場合でも、
 * 辞書の項目から自動で5問を組み立てる。
 */
export function prepareSession(
  mode: Mode,
  format: Format,
  dict: MasterDict,
  samples: SampleQuestion[]
): PreparedQuestion[] {
  const entryMap = buildEntryMap(dict);
  const pool = samples.filter((s) => s.mode === mode);
  const chosen: { sample: SampleQuestion; entry: DictEntry }[] = [];
  const usedIds = new Set<string>();

  for (const sample of shuffle(pool)) {
    const entry = entryMap.get(sample.dictId);
    if (!entry || usedIds.has(entry.id)) continue;
    usedIds.add(entry.id);
    chosen.push({ sample, entry });
  }

  if (chosen.length < 5) {
    const candidates = (mode === 'grammar' ? dict.grammar : dict.vocabulary).filter(
      (entry) => !usedIds.has(entry.id)
    );
    for (const entry of shuffle(candidates)) {
      if (chosen.length >= 5) break;
      usedIds.add(entry.id);
      chosen.push({ sample: sampleFromEntry(entry), entry });
    }
  }

  return chosen.map(({ sample, entry }) => ({
    sample,
    entry,
    choices: format === 'choice' ? buildChoices(sample, entry, dict) : []
  }));
}

export function prepareGeneratedSession(
  mode: Mode,
  format: Format,
  questions: GeneratedQuestion[],
  dict: MasterDict
): PreparedQuestion[] {
  const filtered = questions.filter((question) => question.mode === mode);
  if (filtered.length === 0) return [];
  const augmented = augmentDict(dict, [], filtered);
  const entryMap = buildEntryMap(augmented);

  return shuffle(filtered).flatMap((question) => {
    const entry = entryMap.get(question.id);
    if (!entry) return [];
    const correctMeaning =
      clampOption(question.correctMeaning) ||
      shortMeaning(question.meanings, question.word);
    const sample: SampleQuestion = {
      id: question.id,
      mode: question.mode,
      dictId: question.id,
      correctMeaning,
      acceptKeywords:
        question.acceptKeywords.length > 0 ? question.acceptKeywords : question.meanings
    };
    return [
      {
        sample,
        entry,
        choices:
          format === 'choice' ? buildChoices(sample, entry, augmented) : []
      }
    ];
  });
}

export function prepareRetry(
  previous: PreparedQuestion[],
  wrongIds: Set<string>
): PreparedQuestion[] {
  return previous.filter((q) => wrongIds.has(q.sample.id));
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000]/g, '')
    .replace(/[。、,.!！?？「」『』（）()]/g, '');
}

/**
 * 記述式の判定。正解キーワード配列との部分一致で正誤を決める。
 * 入力がキーワードを含む場合、またはキーワードが入力で始まる場合に正解。
 */
export function judgeWriting(
  input: string,
  keywords: readonly string[],
  correctMeaning: string
): boolean {
  const answer = normalize(input);
  if (!answer) return false;
  const keys = new Set(
    [...keywords, correctMeaning].map((k) => normalize(k)).filter(Boolean)
  );
  for (const key of keys) {
    if (answer.includes(key)) return true;
    if (answer.length >= 2 && key.includes(answer)) return true;
  }
  return false;
}

export function tally(answers: readonly AnswerResult[]): { correct: number; total: number } {
  return {
    correct: answers.filter((a) => a.correct).length,
    total: answers.length
  };
}
