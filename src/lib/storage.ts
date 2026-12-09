import type {
  CustomWord,
  DataBundle,
  GeneratedQuestion,
  HistoryItem,
  LlmSettings,
  LongText,
  UserProfile
} from '../types';

const USERS_KEY = 'kobun:users';
const ACTIVE_KEY = 'kobun:activeUser';
const LLM_KEY = 'kobun:llm';
const historyKey = (userId: string) => `kobun:history:${userId}`;
const customWordsKey = (userId: string) => `kobun:customWords:${userId}`;
const longTextsKey = (userId: string) => `kobun:longTexts:${userId}`;
const generatedKey = (userId: string) => `kobun:generated:${userId}`;
const queueKey = (userId: string) => `kobun:queue:${userId}`;

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  endpoint: 'http://localhost:8000/v1/chat/completions',
  model: 'local-model'
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function persistUsers(users: UserProfile[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    /* storage may be unavailable */
  }
}

export function loadUsers(): UserProfile[] {
  const stored = safeParse<UserProfile[]>(localStorage.getItem(USERS_KEY), []);
  const cleaned = Array.isArray(stored)
    ? stored.filter((u) => u && typeof u.id === 'string' && typeof u.name === 'string')
    : [];
  if (cleaned.length > 0) return cleaned;

  const fallback: UserProfile = { id: makeId(), name: 'ゲスト', createdAt: Date.now() };
  persistUsers([fallback]);
  return [fallback];
}

export function saveUsers(users: UserProfile[]): void {
  persistUsers(users);
}

export function createUser(name: string, existing: UserProfile[]): UserProfile {
  const trimmed = name.trim() || '名前なし';
  const user: UserProfile = { id: makeId(), name: trimmed.slice(0, 16), createdAt: Date.now() };
  const next = [...existing, user];
  persistUsers(next);
  return user;
}

export function loadActiveUserId(): string {
  const stored = localStorage.getItem(ACTIVE_KEY);
  if (stored) return stored;
  const users = loadUsers();
  const id = users[0]?.id ?? '';
  if (id) saveActiveUserId(id);
  return id;
}

export function saveActiveUserId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* ignore */
  }
}

export function loadHistory(userId: string): HistoryItem[] {
  const stored = safeParse<HistoryItem[]>(localStorage.getItem(historyKey(userId)), []);
  return Array.isArray(stored) ? stored : [];
}

export function appendHistory(userId: string, items: HistoryItem[]): HistoryItem[] {
  const existing = loadHistory(userId);
  const next = [...items, ...existing].slice(0, 500);
  try {
    localStorage.setItem(historyKey(userId), JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function clearHistory(userId: string): void {
  try {
    localStorage.removeItem(historyKey(userId));
  } catch {
    /* ignore */
  }
}

export function saveHistory(userId: string, items: HistoryItem[]): void {
  try {
    localStorage.setItem(historyKey(userId), JSON.stringify(items.slice(0, 500)));
  } catch {
    /* ignore */
  }
}

function loadArray<T>(key: string): T[] {
  const stored = safeParse<T[]>(localStorage.getItem(key), []);
  return Array.isArray(stored) ? stored : [];
}

function saveArray<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

export function loadCustomWords(userId: string): CustomWord[] {
  return loadArray<CustomWord>(customWordsKey(userId));
}

export function saveCustomWords(userId: string, items: CustomWord[]): void {
  saveArray(customWordsKey(userId), items);
}

export function loadLongTexts(userId: string): LongText[] {
  return loadArray<LongText>(longTextsKey(userId));
}

export function saveLongTexts(userId: string, items: LongText[]): void {
  saveArray(longTextsKey(userId), items);
}

export function loadGenerated(userId: string): GeneratedQuestion[] {
  return loadArray<GeneratedQuestion>(generatedKey(userId));
}

export function saveGenerated(userId: string, items: GeneratedQuestion[]): void {
  saveArray(generatedKey(userId), items);
}

export function loadQueue(userId: string): GeneratedQuestion[] {
  return loadArray<GeneratedQuestion>(queueKey(userId));
}

export function saveQueue(userId: string, items: GeneratedQuestion[]): void {
  saveArray(queueKey(userId), items);
}

export function loadLlmSettings(): LlmSettings {
  const stored = safeParse<Partial<LlmSettings>>(localStorage.getItem(LLM_KEY), {});
  return {
    endpoint: stored.endpoint?.trim() || DEFAULT_LLM_SETTINGS.endpoint,
    model: stored.model?.trim() || DEFAULT_LLM_SETTINGS.model
  };
}

export function saveLlmSettings(settings: LlmSettings): void {
  try {
    localStorage.setItem(LLM_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

export function exportBundle(userId: string, userName?: string): DataBundle {
  return {
    app: 'kobun',
    version: 1,
    exportedAt: new Date().toISOString(),
    userName,
    customWords: loadCustomWords(userId),
    longTexts: loadLongTexts(userId),
    generated: loadGenerated(userId),
    queue: loadQueue(userId),
    history: loadHistory(userId),
    settings: loadLlmSettings()
  };
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const item of incoming) {
    if (item && typeof item.id === 'string' && !map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

export type ImportCounts = {
  customWords: number;
  longTexts: number;
  generated: number;
  queue: number;
  history: number;
};

export function importBundle(userId: string, bundle: DataBundle): ImportCounts {
  const customWords = mergeById(loadCustomWords(userId), bundle.customWords ?? []);
  const longTexts = mergeById(loadLongTexts(userId), bundle.longTexts ?? []);
  const generated = mergeById(loadGenerated(userId), bundle.generated ?? []);
  const queue = mergeById(loadQueue(userId), bundle.queue ?? []);
  const history = mergeById(loadHistory(userId), bundle.history ?? []).slice(0, 500);

  saveCustomWords(userId, customWords);
  saveLongTexts(userId, longTexts);
  saveGenerated(userId, generated);
  saveQueue(userId, queue);
  saveHistory(userId, history);
  if (bundle.settings && bundle.settings.endpoint && bundle.settings.model) {
    saveLlmSettings(bundle.settings);
  }

  return {
    customWords: customWords.length,
    longTexts: longTexts.length,
    generated: generated.length,
    queue: queue.length,
    history: history.length
  };
}
