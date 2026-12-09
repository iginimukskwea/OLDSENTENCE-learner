import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CustomWord,
  DictEntry,
  Format,
  GeneratedBy,
  GeneratedQuestion,
  LlmSettings,
  LongText,
  MasterDict,
  Mode
} from '../../types';
import { customWordToEntry, generatedToEntry } from '../../lib/dict';
import { annotateWithKuromoji } from '../../lib/kuromoji';
import { splitSentences, stripTags } from '../../lib/underline';
import {
  annotateWithLlm,
  askMeaningAndTranslation,
  clampText,
  testLlm
} from '../../lib/llm';
import { makeId } from '../../lib/storage';
import { ExampleText } from '../ExampleText';
import {
  Badge,
  Empty,
  Field,
  MiniButton,
  PrimaryButton,
  Section,
  Select,
  SoftButton,
  TextInput
} from './ui';
import { TrashIcon, WandIcon } from '../icons';
import type { PendingSentence } from './types';

type Props = {
  dict: MasterDict | null;
  customWords: CustomWord[];
  longTexts: LongText[];
  generated: GeneratedQuestion[];
  queue: GeneratedQuestion[];
  settings: LlmSettings;
  pending: PendingSentence | null;
  onSettingsChange: (settings: LlmSettings) => void;
  onAddGenerated: (questions: GeneratedQuestion[]) => void;
  onRemoveGenerated: (id: string) => void;
  onSetQueue: (questions: GeneratedQuestion[]) => void;
  onClearQueue: () => void;
  onClearPending: () => void;
  onStartGenerated: (mode: Mode, format: Format, questions: GeneratedQuestion[]) => void;
  notify: (message: string, tone?: 'info' | 'error') => void;
};

function chooseMeaning(meanings: string[]): string {
  const short = meanings
    .map((meaning) => meaning.trim())
    .find((meaning) => meaning && [...meaning].length <= 10);
  return clampText(short || meanings[0] || '', 10);
}

/** 先読み重複判定のキー。由来した長文IDには依存せず、対象語句＋例文の組み合わせで判定する。 */
function signatureOf(question: GeneratedQuestion): string {
  return `${question.word}:${stripTags(question.example)}`;
}

function signatureOfTask(word: string, sentence: string): string {
  return `${word}:${stripTags(sentence)}`;
}

export function GeneratePanel({
  dict,
  customWords,
  longTexts,
  generated,
  queue,
  settings,
  pending,
  onSettingsChange,
  onAddGenerated,
  onRemoveGenerated,
  onSetQueue,
  onClearQueue,
  onClearPending,
  onStartGenerated,
  notify
}: Props) {
  const [endpoint, setEndpoint] = useState(settings.endpoint);
  const [model, setModel] = useState(settings.model);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [viewMode, setViewMode] = useState<Mode>('vocab');
  const [startFormat, setStartFormat] = useState<Format>('choice');
  const [prefetchBusy, setPrefetchBusy] = useState(false);
  const [prefetchMessage, setPrefetchMessage] = useState('');
  const [genBusy, setGenBusy] = useState(false);

  const queueRef = useRef(queue);
  queueRef.current = queue;

  useEffect(() => {
    setEndpoint(settings.endpoint);
    setModel(settings.model);
  }, [settings.endpoint, settings.model]);

  const entries = useMemo(() => {
    const map = new Map<string, DictEntry>();
    if (dict) {
      for (const entry of [...dict.vocabulary, ...dict.grammar]) map.set(entry.id, entry);
    }
    for (const word of customWords) {
      const entry = customWordToEntry(word);
      if (!map.has(entry.id)) map.set(entry.id, entry);
    }
    return [...map.values()];
  }, [dict, customWords]);

  const filteredGenerated = useMemo(
    () => generated.filter((question) => question.mode === viewMode),
    [generated, viewMode]
  );

  const pool = useMemo(
    () =>
      entries.filter(
        (entry) =>
          entry.category === viewMode && entry.meanings.length > 0 && entry.word.trim()
      ),
    [entries, viewMode]
  );

  function saveSettings() {
    const next: LlmSettings = {
      endpoint: endpoint.trim(),
      model: model.trim() || 'local-model'
    };
    setModel(next.model);
    onSettingsChange(next);
    notify('LLM設定を保存しました。');
  }

  async function handleTest() {
    setTesting(true);
    setTestMessage('');
    try {
      const reply = await testLlm({
        endpoint: endpoint.trim(),
        model: model.trim() || 'local-model'
      });
      setTestMessage(`接続OK: ${reply.slice(0, 60)}`);
    } catch (error) {
      setTestMessage(error instanceof Error ? error.message : '接続テストに失敗しました。');
    } finally {
      setTesting(false);
    }
  }

  function lookupEntry(word: string): DictEntry | null {
    const all = [
      ...customWords.map(customWordToEntry),
      ...(dict ? [...dict.vocabulary, ...dict.grammar] : []),
      ...generated.map(generatedToEntry)
    ];
    return (
      all.find((entry) => entry.word === word) ||
      all.find((entry) => entry.word && (word.includes(entry.word) || entry.word.includes(word))) ||
      null
    );
  }

  async function buildQuestion(
    entry: DictEntry,
    text: LongText | null,
    sentence: string,
    preAnnotated?: string
  ): Promise<GeneratedQuestion | null> {
    let annotated = preAnnotated ?? '';
    if (!annotated) {
      try {
        const result = await annotateWithKuromoji(sentence, entry.word);
        if (result.matched) annotated = result.annotated;
      } catch {
        /* fall through */
      }
    }
    if (!annotated && settings.endpoint.trim()) {
      try {
        const viaLlm = await annotateWithLlm(settings, sentence, entry.word);
        if (viaLlm) annotated = viaLlm;
      } catch {
        /* fall through */
      }
    }
    if (!annotated) return null;

    let meaning = '';
    let translation = '';
    let note = entry.note;
    let generatedBy: GeneratedBy = 'fallback';

    if (settings.endpoint.trim()) {
      try {
        const result = await askMeaningAndTranslation(settings, {
          word: entry.word,
          sentence: annotated,
          meanings: entry.meanings,
          partOfSpeech: entry.partOfSpeech,
          connection: entry.connection,
          conjugationType: entry.conjugationType
        });
        if (result.meaning) {
          meaning = result.meaning;
          generatedBy = 'llm';
        }
        if (result.translation) translation = result.translation;
        if (result.note) note = [entry.note, result.note].filter(Boolean).join(' / ');
      } catch {
        /* fallback below */
      }
    }

    if (!meaning) meaning = chooseMeaning(entry.meanings);
    if (!translation) translation = clampText(entry.translation || meaning, 10);

    return {
      id: makeId(),
      mode: entry.category,
      word: entry.word,
      reading: entry.reading,
      partOfSpeech: entry.partOfSpeech,
      meanings: entry.meanings,
      connection: entry.connection,
      conjugationType: entry.conjugationType,
      note,
      example: annotated,
      translation,
      correctMeaning: clampText(meaning, 10) || chooseMeaning(entry.meanings),
      acceptKeywords: entry.meanings,
      sourceTextId: text?.id,
      generatedBy,
      createdAt: Date.now()
    };
  }

  async function findCandidateSentence(
    entry: DictEntry,
    used: Set<string>
  ): Promise<{ text: LongText; sentence: string; annotated?: string } | null> {
    for (const text of longTexts) {
      for (const sentence of splitSentences(text.body)) {
        if (!sentence.includes(entry.word)) continue;
        const signature = signatureOfTask(entry.word, sentence);
        if (used.has(signature)) continue;
        return { text, sentence };
      }
    }

    let scanned = 0;
    for (const text of longTexts) {
      for (const sentence of splitSentences(text.body)) {
        if (scanned >= 220) return null;
        scanned += 1;
        if (used.has(signatureOfTask(entry.word, sentence))) continue;
        try {
          const result = await annotateWithKuromoji(sentence, entry.word);
          if (result.matched) {
            return { text, sentence, annotated: result.annotated };
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  function shuffleCopy<T>(input: readonly T[]): T[] {
    const arr = [...input];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  async function prefetch(count: number) {
    if (prefetchBusy) return;
    if (pool.length === 0) {
      notify('対象モードの語句がありません。先に語句を登録してください。', 'error');
      return;
    }
    if (longTexts.length === 0) {
      notify('先に「取り込み」タブで古文長文を登録してください。', 'error');
      return;
    }

    const used = new Set<string>([
      ...generated.map(signatureOf),
      ...queueRef.current.map(signatureOf)
    ]);

    setPrefetchBusy(true);
    setPrefetchMessage('例文を探索中…');
    try {
      const tasks: {
        entry: DictEntry;
        text: LongText;
        sentence: string;
        annotated?: string;
      }[] = [];

      for (const entry of shuffleCopy(pool)) {
        if (tasks.length >= count) break;
        const found = await findCandidateSentence(entry, used);
        if (!found) continue;
        used.add(signatureOfTask(entry.word, found.sentence));
        tasks.push({ entry, ...found });
      }

      if (tasks.length === 0) {
        notify(
          '傍線を引ける例文が見つかりませんでした。長文を追加するか「この例文で生成へ」を使ってください。',
          'error'
        );
        return;
      }

      setPrefetchMessage(`${tasks.length}問を生成中…`);
      const built = await Promise.all(
        tasks.map((task) =>
          buildQuestion(task.entry, task.text, task.sentence, task.annotated)
        )
      );
      const ok = built.filter((question): question is GeneratedQuestion => question !== null);
      if (ok.length === 0) {
        notify('生成に失敗しました。例文と対象語を確認してください。', 'error');
        return;
      }
      onSetQueue([...queueRef.current, ...ok]);
      const viaLlm = ok.filter((question) => question.generatedBy === 'llm').length;
      notify(
        `${ok.length}問を先読みキューに追加しました（LLM ${viaLlm}問 / 辞書フォールバック ${
          ok.length - viaLlm
        }問）。`
      );
    } finally {
      setPrefetchMessage('');
      setPrefetchBusy(false);
    }
  }

  async function generatePending() {
    if (!pending) return;
    const entry = lookupEntry(pending.word);
    if (!entry) {
      notify(
        `「${pending.word}」が辞書・登録リストに見つかりません。先に語句を登録してください。`,
        'error'
      );
      return;
    }
    setGenBusy(true);
    try {
      const question = await buildQuestion(
        entry,
        { id: 'manual', title: '手動指定の例文', body: pending.sentence, createdAt: Date.now() },
        pending.sentence,
        pending.annotated
      );
      if (!question) {
        notify('問題化できませんでした。傍線部を確認してください。', 'error');
        return;
      }
      onAddGenerated([question]);
      onClearPending();
      setViewMode(entry.category);
      notify(
        `「${entry.word}」の問題を作成しました（${
          question.generatedBy === 'llm' ? 'LLM' : '辞書フォールバック'
        }）。`
      );
    } finally {
      setGenBusy(false);
    }
  }

  function moveQueueItem(id: string) {
    const item = queue.find((question) => question.id === id);
    if (!item) return;
    onAddGenerated([item]);
    onSetQueue(queue.filter((question) => question.id !== id));
    notify('作成済み問題へ移動しました。');
  }

  function moveAllQueue() {
    if (queue.length === 0) return;
    onAddGenerated(queue);
    onSetQueue([]);
    notify(`${queue.length}問を作成済み問題へ移動しました。`);
  }

  return (
    <div className="space-y-4">
      <Section
        title="ローカルLLM設定（Unsloth / OpenAI互換）"
        desc="PC上のUnslothサーバーなど、/v1/chat/completions を提供するエンドポイントを指定します。未接続でも辞書データだけで問題を生成します。"
        action={<Badge tone={settings.endpoint.trim() ? 'matcha' : 'ink'}>
          {settings.endpoint.trim() ? '接続先設定済み' : '未設定'}
        </Badge>}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="エンドポイント">
            <TextInput
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
              placeholder="http://localhost:8000/v1/chat/completions"
            />
          </Field>
          <Field label="モデル名">
            <TextInput
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="local-model"
            />
          </Field>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PrimaryButton onClick={saveSettings}>設定を保存</PrimaryButton>
          <SoftButton onClick={() => void handleTest()} disabled={testing || !endpoint.trim()}>
            <WandIcon className="h-4 w-4" />
            {testing ? 'テスト中…' : '接続テスト'}
          </SoftButton>
          {testMessage ? (
            <span className="text-[11px] leading-relaxed text-inkSoft">{testMessage}</span>
          ) : null}
        </div>
      </Section>

      <div className="grid grid-cols-2 gap-2">
        {(['vocab', 'grammar'] as Mode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setViewMode(mode)}
            className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
              viewMode === mode
                ? 'border-ai bg-ai text-washi'
                : 'border-ink/[0.12] bg-white/70 text-inkSoft'
            }`}
          >
            {mode === 'vocab' ? '古文単語' : '古文文法'}
          </button>
        ))}
      </div>

      {pending ? (
        <Section
          title="手動指定の例文を問題化"
          desc="「長文・例文」タブで選んだ例文です。"
          action={
            <MiniButton onClick={onClearPending}>クリア</MiniButton>
          }
        >
          <div className="rounded-xl border border-ai/20 bg-ai/[0.03] p-3">
            <div className="mb-1 flex items-center gap-2">
              <Badge tone="gold">対象語</Badge>
              <span className="font-mincho text-lg font-semibold text-ink">{pending.word}</span>
            </div>
            <ExampleText html={pending.annotated} size="sm" />
          </div>
          <div className="mt-2">
            <PrimaryButton onClick={() => void generatePending()} disabled={genBusy}>
              <WandIcon className="h-4 w-4" />
              {genBusy ? '生成中…' : 'この例文から問題を生成'}
            </PrimaryButton>
          </div>
        </Section>
      ) : null}

      <Section
        title="先読み生成キュー"
        desc="長文DBから対象語を含む例文を選び、バックグラウンドで2〜3問を生成してlocalStorageに貯めます。"
        action={<Badge tone="ai">queue {queue.length}件</Badge>}
      >
        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton
            onClick={() => void prefetch(3)}
            disabled={prefetchBusy}
          >
            <WandIcon className="h-4 w-4" />
            {prefetchBusy ? '先読み生成中…' : '先読み生成（3問）'}
          </PrimaryButton>
          <SoftButton onClick={() => void prefetch(2)} disabled={prefetchBusy}>
            2問だけ補充
          </SoftButton>
          <SoftButton onClick={moveAllQueue} disabled={queue.length === 0}>
            全てい作成済みへ
          </SoftButton>
          <SoftButton onClick={onClearQueue} disabled={queue.length === 0}>
            キューを空にする
          </SoftButton>
          {prefetchMessage ? (
            <span className="text-[11px] text-inkSoft">{prefetchMessage}</span>
          ) : null}
        </div>

        {queue.length === 0 ? (
          <div className="mt-3">
            <Empty>キューは空です。「先読み生成」で問題を準備できます。</Empty>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {queue.map((question) => (
              <li
                key={question.id}
                className="rounded-xl border border-ink/[0.08] bg-white p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={question.mode === 'grammar' ? 'ai' : 'gold'}>
                        {question.mode === 'grammar' ? '文法' : '単語'}
                      </Badge>
                      <span className="font-mincho text-base font-semibold text-ink">
                        {question.word}
                      </span>
                      <Badge tone={question.generatedBy === 'llm' ? 'matcha' : 'ink'}>
                        {question.generatedBy === 'llm' ? 'LLM' : 'fallback'}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-inkSoft">
                      {stripTags(question.example)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-inkSoft">
                      正解: {question.correctMeaning} / 訳: {question.translation}
                    </p>
                  </div>
                  <MiniButton onClick={() => moveQueueItem(question.id)}>作成済みへ</MiniButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="作成済み問題"
        desc={`${viewMode === 'vocab' ? '古文単語' : '古文文法'} ${filteredGenerated.length}問`}
        action={
          <div className="flex items-center gap-1.5">
            <Select
              value={startFormat}
              onChange={(event) => setStartFormat(event.target.value as Format)}
              className="w-auto py-1.5 text-xs"
            >
              <option value="choice">四択</option>
              <option value="writing">記述</option>
              <option value="card">暗記カード</option>
            </Select>
            <PrimaryButton
              className="px-3 py-1.5 text-xs"
              disabled={filteredGenerated.length === 0}
              onClick={() =>
                onStartGenerated(viewMode, startFormat, filteredGenerated)
              }
            >
              この{filteredGenerated.length}問で出題
            </PrimaryButton>
          </div>
        }
      >
        {filteredGenerated.length === 0 ? (
          <Empty>
            まだ問題がありません。先読み生成するか、「長文・例文」タブから例文を選んで生成してください。
          </Empty>
        ) : (
          <ul className="space-y-2">
            {filteredGenerated.map((question) => (
              <li
                key={question.id}
                className="rounded-xl border border-ink/[0.08] bg-white p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mincho text-base font-semibold text-ink">
                        {question.word}
                      </span>
                      <Badge tone={question.generatedBy === 'llm' ? 'matcha' : 'ink'}>
                        {question.generatedBy === 'llm' ? 'LLM' : 'fallback'}
                      </Badge>
                      <span className="text-[10px] text-inkSoft">
                        {new Date(question.createdAt).toLocaleString('ja-JP', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ExampleText html={question.example} size="sm" />
                    </div>
                    <p className="mt-1 text-[11px] text-inkSoft">
                      正解: {question.correctMeaning} / 訳: {question.translation}
                      {question.note ? ` / ${question.note.slice(0, 50)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveGenerated(question.id)}
                    aria-label={`${question.word}の問題を削除`}
                    className="shrink-0 rounded p-1 text-inkSoft transition hover:bg-shu/[0.08] hover:text-shu"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
