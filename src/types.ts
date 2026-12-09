export type Mode = 'vocab' | 'grammar';
export type Format = 'choice' | 'writing' | 'card';

export interface DictEntry {
  id: string;
  category: Mode;
  word: string;
  reading?: string;
  partOfSpeech: string;
  meanings: string[];
  connection?: string;
  conjugationType?: string;
  example: string;
  translation: string;
  note: string;
}

export interface MasterDict {
  meta: {
    version: number;
    description: string;
    counts: { vocabulary: number; grammar: number };
  };
  vocabulary: DictEntry[];
  grammar: DictEntry[];
}

export interface SampleQuestion {
  id: string;
  mode: Mode;
  dictId: string;
  correctMeaning: string;
  acceptKeywords: string[];
}

export interface PreparedQuestion {
  sample: SampleQuestion;
  entry: DictEntry;
  choices: string[];
}

export interface AnswerResult {
  questionId: string;
  correct: boolean;
  userAnswer: string;
}

export interface Session {
  mode: Mode;
  format: Format;
  questions: PreparedQuestion[];
  answers: AnswerResult[];
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface HistoryItem {
  id: string;
  ts: number;
  mode: Mode;
  format: Format;
  dictId: string;
  word: string;
  correct: boolean;
  userAnswer: string;
}

export interface CustomWord {
  id: string;
  mode: Mode;
  word: string;
  reading?: string;
  partOfSpeech: string;
  meanings: string[];
  connection?: string;
  conjugationType?: string;
  note: string;
  createdAt: number;
}

export interface LongText {
  id: string;
  title: string;
  body: string;
  source?: string;
  createdAt: number;
}

export type GeneratedBy = 'llm' | 'fallback';

export interface GeneratedQuestion {
  id: string;
  mode: Mode;
  word: string;
  reading?: string;
  partOfSpeech: string;
  meanings: string[];
  connection?: string;
  conjugationType?: string;
  note: string;
  example: string;
  translation: string;
  correctMeaning: string;
  acceptKeywords: string[];
  sourceTextId?: string;
  generatedBy: GeneratedBy;
  createdAt: number;
}

export interface LlmSettings {
  endpoint: string;
  model: string;
}

export interface DataBundle {
  app: 'kobun';
  version: number;
  exportedAt: string;
  userName?: string;
  customWords: CustomWord[];
  longTexts: LongText[];
  generated: GeneratedQuestion[];
  queue: GeneratedQuestion[];
  history: HistoryItem[];
  settings: LlmSettings;
}
