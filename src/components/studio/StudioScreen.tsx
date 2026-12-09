import { useEffect, useRef, useState, type ComponentType } from 'react';
import type {
  CustomWord,
  Format,
  GeneratedQuestion,
  LlmSettings,
  LongText,
  MasterDict,
  Mode
} from '../../types';
import {
  loadCustomWords,
  loadGenerated,
  loadHistory,
  loadLlmSettings,
  loadLongTexts,
  loadQueue,
  saveCustomWords,
  saveGenerated,
  saveLlmSettings,
  saveLongTexts,
  saveQueue
} from '../../lib/storage';
import { OcrPanel } from './OcrPanel';
import { CorpusPanel } from './CorpusPanel';
import { GeneratePanel } from './GeneratePanel';
import { TransferPanel } from './TransferPanel';
import type { PendingSentence, StudioTab } from './types';
import {
  ArrowLeftIcon,
  DatabaseIcon,
  LinkIcon,
  SearchIcon,
  UploadIcon,
  UserIcon,
  WandIcon
} from '../icons';

type Props = {
  dict: MasterDict | null;
  userId: string;
  userName: string;
  onClose: () => void;
  onStartGenerated: (
    mode: Mode,
    format: Format,
    questions: GeneratedQuestion[]
  ) => void;
  onDataChanged: () => void;
};

type TabMeta = {
  id: StudioTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const TABS: TabMeta[] = [
  { id: 'import', label: '取り込み', icon: UploadIcon },
  { id: 'corpus', label: '長文・例文', icon: SearchIcon },
  { id: 'generate', label: '問題生成', icon: WandIcon },
  { id: 'transfer', label: '移行・バックアップ', icon: LinkIcon }
];

export function StudioScreen({
  dict,
  userId,
  userName,
  onClose,
  onStartGenerated,
  onDataChanged
}: Props) {
  const [tab, setTab] = useState<StudioTab>('import');
  const [customWords, setCustomWords] = useState<CustomWord[]>(() =>
    loadCustomWords(userId)
  );
  const [longTexts, setLongTexts] = useState<LongText[]>(() => loadLongTexts(userId));
  const [generated, setGenerated] = useState<GeneratedQuestion[]>(() =>
    loadGenerated(userId)
  );
  const [queue, setQueue] = useState<GeneratedQuestion[]>(() => loadQueue(userId));
  const [settings, setSettings] = useState<LlmSettings>(() => loadLlmSettings());
  const [historyCount, setHistoryCount] = useState(() => loadHistory(userId).length);
  const [pending, setPending] = useState<PendingSentence | null>(null);
  const [notice, setNotice] = useState<{
    message: string;
    tone: 'info' | 'error';
  } | null>(null);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  function notify(message: string, tone: 'info' | 'error' = 'info') {
    setNotice({ message, tone });
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4200);
  }

  function persistWords(next: CustomWord[]) {
    setCustomWords(next);
    saveCustomWords(userId, next);
  }

  function addWords(words: CustomWord[]): number {
    const seen = new Set(customWords.map((word) => `${word.mode}:${word.word}`));
    const additions: CustomWord[] = [];
    for (const word of words) {
      const key = `${word.mode}:${word.word}`;
      if (seen.has(key)) continue;
      seen.add(key);
      additions.push(word);
    }
    if (additions.length > 0) persistWords([...additions, ...customWords]);
    return additions.length;
  }

  function deleteCustomWord(id: string) {
    const next = customWords.filter((word) => word.id !== id);
    persistWords(next);
  }

  function addLongText(text: LongText) {
    const next = [text, ...longTexts];
    setLongTexts(next);
    saveLongTexts(userId, next);
  }

  function deleteLongText(id: string) {
    const next = longTexts.filter((text) => text.id !== id);
    setLongTexts(next);
    saveLongTexts(userId, next);
  }

  function addGenerated(questions: GeneratedQuestion[]) {
    const map = new Map<string, GeneratedQuestion>();
    for (const question of [...questions, ...generated]) {
      if (!map.has(question.id)) map.set(question.id, question);
    }
    const next = [...map.values()].slice(0, 500);
    setGenerated(next);
    saveGenerated(userId, next);
  }

  function removeGenerated(id: string) {
    const next = generated.filter((question) => question.id !== id);
    setGenerated(next);
    saveGenerated(userId, next);
  }

  function updateQueue(next: GeneratedQuestion[]) {
    setQueue(next);
    saveQueue(userId, next);
  }

  function clearQueue() {
    if (queue.length === 0) return;
    if (!window.confirm('先読みキューを空にしますか？')) return;
    updateQueue([]);
    notify('先読みキューを空にしました。');
  }

  function changeSettings(next: LlmSettings) {
    setSettings(next);
    saveLlmSettings(next);
  }

  function sendToGenerate(payload: PendingSentence) {
    setPending(payload);
    setTab('generate');
    notify('生成タブへ送りました。');
  }

  function reloadAll() {
    setCustomWords(loadCustomWords(userId));
    setLongTexts(loadLongTexts(userId));
    setGenerated(loadGenerated(userId));
    setQueue(loadQueue(userId));
    setSettings(loadLlmSettings());
    setHistoryCount(loadHistory(userId).length);
    onDataChanged();
  }

  const counts = {
    customWords: customWords.length,
    longTexts: longTexts.length,
    generated: generated.length,
    queue: queue.length,
    history: historyCount
  };

  return (
    <div className="min-h-screen bg-washi">
      <div className="mx-auto w-full max-w-5xl px-3 pb-28 pt-3 sm:px-6 sm:pt-5">
        <header className="rounded-2xl paper px-3 py-3 shadow-card sm:px-5 sm:py-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                aria-label="ホームへ戻る"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/[0.12] bg-white text-inkSoft transition hover:text-ink active:scale-95"
              >
                <ArrowLeftIcon className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <DatabaseIcon className="h-4 w-4 text-ai" />
                  <h1 className="truncate font-mincho text-lg leading-tight text-ink sm:text-xl">
                    データ管理スタジオ
                  </h1>
                </div>
                <p className="mt-0.5 hidden text-[11px] text-inkSoft sm:block">
                  OCR取り込み・長文DB・傍線検品・問題生成（PC推奨）
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-ink/[0.1] bg-white px-2.5 py-1.5 text-[11px] text-ink transition active:scale-95"
            >
              <span className="grid h-5 w-5 place-items-center rounded-full bg-ai/10 text-ai">
                <UserIcon className="h-3 w-3" />
              </span>
              <span className="max-w-[92px] truncate font-medium">{userName}</span>
            </button>
          </div>

          <nav className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-ai text-washi shadow-card'
                      : 'border border-ink/[0.08] bg-white/70 text-inkSoft hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        <div className="mt-4">
          {tab === 'import' ? (
            <OcrPanel
              customWords={customWords}
              longTextCount={longTexts.length}
              onAddWords={addWords}
              onAddLongText={addLongText}
              onDeleteCustomWord={deleteCustomWord}
              notify={notify}
            />
          ) : null}

          {tab === 'corpus' ? (
            <CorpusPanel
              dict={dict}
              customWords={customWords}
              longTexts={longTexts}
              settings={settings}
              onDeleteLongText={deleteLongText}
              onDeleteCustomWord={deleteCustomWord}
              onSendToGenerate={sendToGenerate}
              notify={notify}
            />
          ) : null}

          {tab === 'generate' ? (
            <GeneratePanel
              dict={dict}
              customWords={customWords}
              longTexts={longTexts}
              generated={generated}
              queue={queue}
              settings={settings}
              pending={pending}
              onSettingsChange={changeSettings}
              onAddGenerated={addGenerated}
              onRemoveGenerated={removeGenerated}
              onSetQueue={updateQueue}
              onClearQueue={clearQueue}
              onClearPending={() => setPending(null)}
              onStartGenerated={onStartGenerated}
              notify={notify}
            />
          ) : null}

          {tab === 'transfer' ? (
            <TransferPanel
              userId={userId}
              userName={userName}
              counts={counts}
              onImported={reloadAll}
              notify={notify}
            />
          ) : null}
        </div>
      </div>

      {notice ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div
            className={`pointer-events-auto max-w-md rounded-xl px-4 py-2.5 text-xs shadow-lift ${
              notice.tone === 'error'
                ? 'bg-shu text-washi'
                : 'bg-ink text-washi'
            }`}
          >
            {notice.message}
          </div>
        </div>
      ) : null}
    </div>
  );
}
