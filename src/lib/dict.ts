import type {
  CustomWord,
  DictEntry,
  GeneratedQuestion,
  MasterDict,
  Mode
} from '../types';

type Raw = Record<string, unknown>;

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return value.map((v) => toText(v)).filter(Boolean).join('・');
  }
  if (isObject(value)) {
    const nested = pick(value, ['text', 'value', 'label', 'meaning', 'name']);
    return toText(nested);
  }
  return '';
}

function pick(raw: Raw, keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

function splitString(value: string): string[] {
  if (!value) return [];
  return value
    .split(/[、,，／/;；|｜\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function toList(value: unknown): string[] {
  if (Array.isArray(value)) {
    const out: string[] = [];
    for (const item of value) {
      if (typeof item === 'string') out.push(...splitString(item));
      else if (isObject(item)) {
        const text = toText(
          pick(item, ['meaning', 'text', 'value', 'label', 'gloss', '意味'])
        );
        out.push(...splitString(text));
      } else {
        out.push(...splitString(toText(item)));
      }
    }
    return out;
  }
  return splitString(toText(value));
}

function ensureTarget(example: string, word: string): string {
  if (!example) return example;
  if (example.includes('data-target="true"')) return example;
  if (/<u>/.test(example)) return example.replace(/<u>/g, '<u data-target="true">');
  if (word) {
    const index = example.indexOf(word);
    if (index >= 0) {
      return (
        example.slice(0, index) +
        `<u data-target="true">${word}</u>` +
        example.slice(index + word.length)
      );
    }
  }
  return example;
}

function normalizeEntry(raw: unknown, category: Mode, index: number): DictEntry | null {
  if (!isObject(raw)) return null;
  const word = toText(pick(raw, ['word', 'term', 'headword', 'entry', 'target', '語', '単語']));
  if (!word) return null;

  const id =
    toText(pick(raw, ['id', 'key', 'slug'])) || `${category}_${String(index + 1).padStart(3, '0')}`;

  let meanings = toList(
    pick(raw, ['meanings', 'meaning', 'senses', 'definitions', 'gloss', '意味', '語義'])
  );
  meanings = [...new Set(meanings)];
  if (meanings.length === 0) meanings = ['意味未登録'];

  const partOfSpeech =
    toText(pick(raw, ['partOfSpeech', 'pos', 'type', '品詞'])) ||
    (category === 'grammar' ? '文法' : '単語');

  const translation = toText(
    pick(raw, ['translation', 'modernTranslation', 'modern', '現代語訳', '訳'])
  );
  const note = toText(
    pick(raw, ['note', 'explanation', 'description', 'comment', '解説', '備考'])
  );
  const connection = toText(pick(raw, ['connection', 'connect', 'setsuzoku', '接続']));
  const conjugationType = toText(
    pick(raw, ['conjugationType', 'conjugation', 'katuyou', '活用型', '活用'])
  );
  const reading = toText(pick(raw, ['reading', 'yomi', 'kana', '読み'])) || undefined;
  const example = ensureTarget(
    toText(pick(raw, ['example', 'exampleSentence', 'sentence', '例文'])),
    word
  );

  return {
    id,
    category,
    word,
    reading,
    partOfSpeech,
    meanings,
    connection: connection || undefined,
    conjugationType: conjugationType || undefined,
    example,
    translation,
    note
  };
}

function extractArray(raw: Raw, keys: string[]): unknown[] {
  for (const key of keys) {
    const value = raw[key];
    if (Array.isArray(value)) return value;
    if (isObject(value)) {
      return Object.entries(value).map(([name, item]) =>
        isObject(item) ? { word: name, ...item } : { word: name, meaning: item }
      );
    }
  }
  return [];
}

function dedupe(entries: DictEntry[]): DictEntry[] {
  const seen = new Set<string>();
  const out: DictEntry[] = [];
  for (const entry of entries) {
    let id = entry.id;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${entry.id}_${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    out.push(id === entry.id ? entry : { ...entry, id });
  }
  return out;
}

/**
 * 辞書JSONを内部形式へ正規化する。
 * `vocabulary` / `jodoshi` / `joshi` / `grammar` など複数のスキーマに対応する。
 */
export function normalizeMasterDict(input: unknown): MasterDict {
  if (!isObject(input)) {
    throw new Error('辞書データの形式が正しくありません。');
  }
  const raw = input;

  const vocabularyRaw = extractArray(raw, [
    'vocabulary',
    'vocab',
    'words',
    'tangocho',
    '単語',
    '単語帳'
  ]);
  const grammarRaw = [
    ...extractArray(raw, ['grammar', '文法']),
    ...extractArray(raw, ['jodoshi', '助動詞']),
    ...extractArray(raw, ['joshi', '助詞'])
  ];

  let vocabulary = dedupe(
    vocabularyRaw
      .map((item, index) => normalizeEntry(item, 'vocab', index))
      .filter((entry): entry is DictEntry => entry !== null)
  );
  let grammar = dedupe(
    grammarRaw
      .map((item, index) => normalizeEntry(item, 'grammar', index))
      .filter((entry): entry is DictEntry => entry !== null)
  );

  // 未知のトップレベル配列も走査して取りこぼしを防ぐ
  if (vocabulary.length === 0 && grammar.length === 0) {
    for (const [key, value] of Object.entries(raw)) {
      if (!Array.isArray(value)) continue;
      const looksLikeEntries = value.some(
        (item) => isObject(item) && (item.word || item.term || item.meaning || item.meanings)
      );
      if (!looksLikeEntries) continue;
      const category: Mode = /助動詞|助詞|文法|jodoshi|joshi|grammar/i.test(key)
        ? 'grammar'
        : 'vocab';
      const normalized = value
        .map((item, index) => normalizeEntry(item, category, index))
        .filter((entry): entry is DictEntry => entry !== null);
      if (category === 'grammar') grammar = dedupe([...grammar, ...normalized]);
      else vocabulary = dedupe([...vocabulary, ...normalized]);
    }
  }

  if (vocabulary.length === 0 && grammar.length === 0) {
    throw new Error('辞書データに有効な項目が見つかりませんでした。');
  }

  const meta = isObject(raw.meta) ? raw.meta : {};
  return {
    meta: {
      version: Number(meta.version) || 1,
      description:
        toText(meta.description) ||
        '例文中の <u data-target="true"> が傍線対象語句です。',
      counts: { vocabulary: vocabulary.length, grammar: grammar.length }
    },
    vocabulary,
    grammar
  };
}

export async function loadMasterDict(): Promise<MasterDict> {
  const base = import.meta.env.BASE_URL || '/';
  const res = await fetch(`${base}data/kobun_master_dict.json`, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error('辞書データの読み込みに失敗しました。');
  }
  const json: unknown = await res.json();
  return normalizeMasterDict(json);
}

export function buildEntryMap(dict: MasterDict): Map<string, DictEntry> {
  const map = new Map<string, DictEntry>();
  for (const entry of [...dict.vocabulary, ...dict.grammar]) {
    map.set(entry.id, entry);
  }
  return map;
}

export function customWordToEntry(word: CustomWord): DictEntry {
  return {
    id: word.id,
    category: word.mode,
    word: word.word,
    reading: word.reading,
    partOfSpeech: word.partOfSpeech,
    meanings: word.meanings,
    connection: word.connection,
    conjugationType: word.conjugationType,
    example: '',
    translation: '',
    note: word.note
  };
}

export function generatedToEntry(question: GeneratedQuestion): DictEntry {
  return {
    id: question.id,
    category: question.mode,
    word: question.word,
    reading: question.reading,
    partOfSpeech: question.partOfSpeech,
    meanings: question.meanings,
    connection: question.connection,
    conjugationType: question.conjugationType,
    example: question.example,
    translation: question.translation,
    note: question.note
  };
}

/** 辞書にユーザー登録語・生成語を足した拡張辞書を作る（選択肢生成用）。 */
export function augmentDict(
  dict: MasterDict,
  customWords: CustomWord[] = [],
  generated: GeneratedQuestion[] = []
): MasterDict {
  const vocabulary = [...dict.vocabulary];
  const grammar = [...dict.grammar];
  const seen = new Set([...vocabulary, ...grammar].map((entry) => entry.id));

  const push = (entry: DictEntry) => {
    if (seen.has(entry.id) || !entry.word) return;
    seen.add(entry.id);
    if (entry.category === 'grammar') grammar.push(entry);
    else vocabulary.push(entry);
  };

  for (const word of customWords) push(customWordToEntry(word));
  for (const question of generated) push(generatedToEntry(question));

  return {
    ...dict,
    meta: {
      ...dict.meta,
      counts: { vocabulary: vocabulary.length, grammar: grammar.length }
    },
    vocabulary,
    grammar
  };
}
