import { useMemo, useRef, useState } from 'react';
import type { CustomWord, LlmSettings, LongText, MasterDict } from '../../types';
import {
  autoAnnotateCandidates,
  type Candidate,
  findCandidates,
  hasTargetTag,
  setUnderline,
  splitSentences,
  stripTags
} from '../../lib/underline';
import { annotateWithLlm } from '../../lib/llm';
import { ExampleText } from '../ExampleText';
import {
  Badge,
  Empty,
  MiniButton,
  PrimaryButton,
  Section,
  SoftButton,
  TextInput
} from './ui';
import { SearchIcon, TrashIcon, WandIcon } from '../icons';
import type { PendingSentence } from './types';

type Props = {
  dict: MasterDict | null;
  customWords: CustomWord[];
  longTexts: LongText[];
  settings: LlmSettings;
  onDeleteLongText: (id: string) => void;
  onDeleteCustomWord: (id: string) => void;
  onSendToGenerate: (payload: PendingSentence) => void;
  notify: (message: string, tone?: 'info' | 'error') => void;
};

const SOURCE_LABEL: Record<Candidate['source'], { label: string; tone: 'matcha' | 'ai' | 'gold' | 'ink' }> = {
  auto: { label: '自動傍線', tone: 'matcha' },
  llm: { label: 'LLM傍線', tone: 'ai' },
  manual: { label: '手動傍線', tone: 'gold' },
  none: { label: '未特定', tone: 'ink' }
};

export function CorpusPanel({
  dict,
  customWords,
  longTexts,
  settings,
  onDeleteLongText,
  onDeleteCustomWord,
  onSendToGenerate,
  notify
}: Props) {
  const [targetWord, setTargetWord] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [manualError, setManualError] = useState('');
  const [llmBusyId, setLlmBusyId] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const push = (word: string) => {
      const value = word.trim();
      if (!value || seen.has(value)) return;
      seen.add(value);
      list.push(value);
    };
    for (const word of customWords) push(word.word);
    if (dict) {
      for (const entry of dict.vocabulary) push(entry.word);
      for (const entry of dict.grammar) push(entry.word);
    }
    return list;
  }, [dict, customWords]);

  const wordById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of customWords) map.set(item.id, item.word);
    if (dict) {
      for (const entry of [...dict.vocabulary, ...dict.grammar]) map.set(entry.id, entry.word);
    }
    return map;
  }, [customWords, dict]);

  const autoCount = candidates.filter((c) => c.source === 'auto').length;
  const unresolvedCount = candidates.filter((c) => c.source === 'none').length;

  async function search() {
    const word = targetWord.trim();
    if (!word) {
      notify('検索する語句を入力してください。', 'error');
      return;
    }
    const raw = findCandidates(longTexts, word);
    setSearched(true);
    setEditingId(null);
    setManualError('');
    if (raw.length === 0) {
      setCandidates([]);
      notify(`「${word}」を含む一文は見つかりませんでした。`, 'error');
      return;
    }
    setSearching(true);
    try {
      const annotated = await autoAnnotateCandidates(raw, word);
      setCandidates(annotated);
      const matched = annotated.filter((c) => c.source === 'auto').length;
      notify(
        `${annotated.length}件の候補を検出（自動傍線 ${matched}件）。未特定の文は手動で設定できます。`
      );
    } catch (error) {
      setCandidates(raw);
      notify(
        error instanceof Error
          ? error.message
          : '形態素解析に失敗しました。手動で傍線を設定してください。',
        'error'
      );
    } finally {
      setSearching(false);
    }
  }

  function updateCandidate(id: string, patch: Partial<Candidate>) {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function runLlm(candidate: Candidate) {
    setLlmBusyId(candidate.id);
    try {
      const annotated = await annotateWithLlm(
        settings,
        candidate.sentence,
        targetWord.trim()
      );
      if (!annotated) {
        notify(
          'LLMでは傍線位置を特定できませんでした。対象語を確認するか手動で選択してください。',
          'error'
        );
        return;
      }
      updateCandidate(candidate.id, { annotated, source: 'llm' });
      notify('LLMで傍線を設定しました。');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'LLM傍線に失敗しました。', 'error');
    } finally {
      setLlmBusyId(null);
    }
  }

  function applyManual(candidate: Candidate) {
    const el = editorRef.current;
    const selection = window.getSelection();
    setManualError('');
    if (!el || !selection || selection.rangeCount === 0) {
      setManualError('例文の中の文字列をドラッグで選択してください。');
      return;
    }
    const range = selection.getRangeAt(0);
    if (
      !el.contains(range.startContainer) ||
      !el.contains(range.endContainer)
    ) {
      setManualError('例文の中の文字列を選択してください。');
      return;
    }
    if (range.collapsed) {
      setManualError('傍線を引きたい文字列をドラッグで選択してください。');
      return;
    }
    const prefix = document.createRange();
    prefix.selectNodeContents(el);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    const end = start + range.toString().length;
    try {
      const annotated = setUnderline(candidate.sentence, start, end);
      updateCandidate(candidate.id, { annotated, source: 'manual' });
      selection.removeAllRanges();
      setEditingId(null);
      notify('傍線を設定しました。');
    } catch (error) {
      setManualError(
        error instanceof Error ? error.message : '傍線の設定に失敗しました。'
      );
    }
  }

  return (
    <div className="space-y-4">
      <Section
        title="長文DBから例文を検索"
        desc="登録した語句を含む一文を抽出し、形態素解析（kuromoji）→ LLM → 手動の順で傍線を確定します。"
        action={<Badge tone="matcha">3段階ハイブリッド</Badge>}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <TextInput
            list="studio-word-suggestions"
            value={targetWord}
            onChange={(event) => setTargetWord(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void search();
            }}
            placeholder="対象の単語・文法を入力または選択"
          />
          <datalist id="studio-word-suggestions">
            {suggestions.map((word) => (
              <option key={word} value={word} />
            ))}
          </datalist>
          <PrimaryButton onClick={() => void search()} disabled={searching} className="sm:w-32">
            <SearchIcon className="h-4 w-4" />
            {searching ? '解析中…' : '検索'}
          </PrimaryButton>
        </div>

        {searched && candidates.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="ink">候補 {candidates.length}件</Badge>
            <Badge tone="matcha">自動 {autoCount}件</Badge>
            <Badge tone={unresolvedCount > 0 ? 'shu' : 'ink'}>
              未特定 {unresolvedCount}件
            </Badge>
          </div>
        ) : null}
      </Section>

      {searched && candidates.length === 0 && !searching ? (
        <Empty>
          該当する一文がありません。長文DBに本文を追加するか、別の語句で検索してください。
        </Empty>
      ) : null}

      {candidates.map((candidate) => (
        <div
          key={candidate.id}
          className="rounded-2xl border border-ink/[0.09] bg-white/80 p-4 shadow-card"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Badge tone={SOURCE_LABEL[candidate.source].tone}>
                {SOURCE_LABEL[candidate.source].label}
              </Badge>
              <span className="truncate text-[11px] text-inkSoft">{candidate.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <MiniButton
                onClick={() => void runLlm(candidate)}
                disabled={llmBusyId === candidate.id}
              >
                <WandIcon className="h-3.5 w-3.5" />
                {llmBusyId === candidate.id ? '解析中…' : 'LLM傍線'}
              </MiniButton>
              <MiniButton
                onClick={() => {
                  setEditingId(editingId === candidate.id ? null : candidate.id);
                  setManualError('');
                }}
              >
                手動修正
              </MiniButton>
              <PrimaryButton
                className="px-3 py-1.5 text-xs"
                disabled={!hasTargetTag(candidate.annotated) || !targetWord.trim()}
                onClick={() =>
                  onSendToGenerate({
                    word: targetWord.trim(),
                    sentence: stripTags(candidate.sentence),
                    annotated: candidate.annotated
                  })
                }
              >
                この例文で生成へ
              </PrimaryButton>
            </div>
          </div>

          <ExampleText html={candidate.annotated} size="sm" />

          {editingId === candidate.id ? (
            <div className="mt-3 rounded-xl border border-ai/25 bg-ai/[0.03] p-3">
              <p className="mb-2 text-[11px] leading-relaxed text-inkSoft">
                下の例文で傍線を引きたい文字列をドラッグで選択し、「ここを傍線部に設定」を押してください。
              </p>
              <div
                ref={editorRef}
                className="cursor-text select-text rounded-lg border border-ink/[0.1] bg-white px-3 py-2 font-mincho text-base leading-[2.1] text-ink"
                style={{ writingMode: 'horizontal-tb', whiteSpace: 'pre-wrap' }}
              >
                {candidate.sentence}
              </div>
              {manualError ? (
                <p className="mt-2 text-[11px] text-shu">{manualError}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PrimaryButton className="px-3 py-1.5 text-xs" onClick={() => applyManual(candidate)}>
                  ここを傍線部に設定
                </PrimaryButton>
                <SoftButton
                  className="px-3 py-1.5 text-xs"
                  onClick={() => updateCandidate(candidate.id, { annotated: candidate.sentence, source: 'none' })}
                >
                  傍線を解除
                </SoftButton>
              </div>
            </div>
          ) : null}
        </div>
      ))}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="古文長文DB" desc={`${longTexts.length}件`}>
          {longTexts.length === 0 ? (
            <Empty>まだ長文がありません。「取り込み」タブから登録できます。</Empty>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-auto pr-1">
              {longTexts.map((text) => (
                <li
                  key={text.id}
                  className="rounded-xl border border-ink/[0.08] bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{text.title}</p>
                      <p className="mt-0.5 text-[10px] text-inkSoft">
                        {splitSentences(text.body).length}文 / {text.body.length}文字
                        {text.source ? ` / ${text.source}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLongText(text.id)}
                      aria-label={`${text.title}を削除`}
                      className="shrink-0 rounded p-1 text-inkSoft transition hover:bg-shu/[0.08] hover:text-shu"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] text-ai">本文を表示</summary>
                    <p className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap font-mincho text-sm leading-relaxed text-inkSoft">
                      {text.body}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="登録済みの語句" desc={`${customWords.length}件`}>
          {customWords.length === 0 ? (
            <Empty>まだ語句が登録されていません。</Empty>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-auto pr-1">
              {customWords.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg border border-ink/[0.08] bg-white px-2.5 py-1.5"
                >
                  <Badge tone={item.mode === 'grammar' ? 'ai' : 'gold'}>
                    {item.mode === 'grammar' ? '文法' : '単語'}
                  </Badge>
                  <span className="shrink-0 text-sm font-semibold text-ink">
                    {wordById.get(item.id)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-inkSoft">
                    {item.meanings.join(' / ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomWord(item.id)}
                    aria-label={`${item.word}を削除`}
                    className="shrink-0 rounded p-1 text-inkSoft transition hover:bg-shu/[0.08] hover:text-shu"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <p className="px-1 text-[10px] leading-relaxed text-inkSoft/80">
        ※ 自動傍線はkuromojiの形態素解析（表層・基本形の一致）で判定します。活用や表記ゆれで
        未特定の場合はLLM傍線、それでも合わない場合は手動で範囲を選択してください。
      </p>
    </div>
  );
}
