import { useState, type ComponentType } from 'react';
import type { Format, HistoryItem, MasterDict, Mode, UserProfile } from '../types';
import { SAMPLE_QUESTIONS } from '../data/sampleQuestions';
import {
  ArrowRightIcon,
  BookIcon,
  BrushIcon,
  CardsIcon,
  CheckIcon,
  ChevronDownIcon,
  ChoiceIcon,
  DatabaseIcon,
  PencilIcon,
  PlusIcon,
  UserIcon
} from './icons';

type ModeMeta = {
  mode: Mode;
  title: string;
  subtitle: string;
  icon: ComponentType<{ className?: string }>;
};

type FormatMeta = {
  format: Format;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
};

const MODES: ModeMeta[] = [
  {
    mode: 'vocab',
    title: '古文単語帳',
    subtitle: '頻出単語の意味を、例文ごと身につける',
    icon: BookIcon
  },
  {
    mode: 'grammar',
    title: '古文文法問題',
    subtitle: '助動詞の意味・接続・活用を固める',
    icon: BrushIcon
  }
];

const FORMATS: FormatMeta[] = [
  { format: 'choice', label: '四択', hint: '選んで確認', icon: ChoiceIcon },
  { format: 'writing', label: '記述', hint: '入力して判定', icon: PencilIcon },
  { format: 'card', label: '暗記カード', hint: 'めくって暗記', icon: CardsIcon }
];

type Props = {
  dict: MasterDict | null;
  dictLoading: boolean;
  dictError: string | null;
  users: UserProfile[];
  activeUserId: string;
  history: HistoryItem[];
  generatedCount: number;
  onSwitchUser: (id: string) => void;
  onAddUser: (name: string) => void;
  onClearHistory: () => void;
  onStart: (mode: Mode, format: Format) => void;
  onOpenStudio: () => void;
};

function SectionLabel({ index, title }: { index: string; title: string }) {
  return (
    <div className="mb-2.5 flex items-baseline gap-2">
      <span className="font-mincho text-sm text-shu">{index}</span>
      <h2 className="text-[15px] font-semibold tracking-wide text-ink">{title}</h2>
      <span className="h-px flex-1 bg-ink/10" />
    </div>
  );
}

export function HomeScreen({
  dict,
  dictLoading,
  dictError,
  users,
  activeUserId,
  history,
  generatedCount,
  onSwitchUser,
  onAddUser,
  onClearHistory,
  onStart,
  onOpenStudio
}: Props) {
  const [mode, setMode] = useState<Mode>('vocab');
  const [format, setFormat] = useState<Format>('choice');
  const [panelOpen, setPanelOpen] = useState(false);
  const [newName, setNewName] = useState('');

  const activeUser = users.find((u) => u.id === activeUserId) ?? users[0];
  const total = history.length;
  const correct = history.filter((h) => h.correct).length;
  const rate = total > 0 ? Math.round((correct / total) * 100) : null;
  const questionCount = SAMPLE_QUESTIONS.filter((q) => q.mode === mode).length;

  function handleAdd() {
    if (!newName.trim()) return;
    onAddUser(newName);
    setNewName('');
    setPanelOpen(false);
  }

  function handleClear() {
    if (window.confirm('このユーザーの学習履歴をすべて消去しますか？')) {
      onClearHistory();
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-4 safe-top safe-bottom">
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-shu/40 font-mincho text-xl text-shu">
            古
          </div>
          <div>
            <p className="text-[10px] tracking-[0.28em] text-inkSoft">大学受験・古文</p>
            <h1 className="font-mincho text-[22px] leading-tight text-ink">古語ノート</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPanelOpen((open) => !open)}
          className="flex items-center gap-1.5 rounded-full border border-ink/10 bg-white/70 py-1.5 pl-2 pr-2.5 text-xs text-ink transition active:scale-95"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-ai/10 text-ai">
            <UserIcon className="h-3.5 w-3.5" />
          </span>
          <span className="max-w-[84px] truncate font-medium">
            {activeUser?.name ?? 'ゲスト'}
          </span>
          <ChevronDownIcon
            className={`h-3.5 w-3.5 text-inkSoft transition ${panelOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </header>

      {panelOpen ? (
        <div className="animate-rise mt-3 rounded-2xl paper p-4 shadow-card">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-inkSoft">
            ユーザー（学習履歴を分けて保存）
          </p>
          <div className="mt-2 space-y-1.5">
            {users.map((user) => {
              const selected = user.id === activeUserId;
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    onSwitchUser(user.id);
                    setPanelOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition ${
                    selected
                      ? 'border-ai/40 bg-ai/[0.06] text-ink'
                      : 'border-transparent hover:bg-washiDeep/50 text-inkSoft'
                  }`}
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-washiDeep text-xs font-semibold text-ink">
                    {user.name.slice(0, 1)}
                  </span>
                  <span className="flex-1 truncate font-medium">{user.name}</span>
                  {selected ? <CheckIcon className="h-4 w-4 text-ai" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex gap-2">
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={16}
              placeholder="新しいユーザー名"
              className="min-w-0 flex-1 rounded-xl border border-ink/[0.12] bg-white px-3 py-2 text-sm outline-none placeholder:text-inkSoft/60 focus:border-ai/50 focus:ring-2 focus:ring-ai/[0.15]"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!newName.trim()}
              className="flex items-center gap-1 rounded-xl bg-ai px-3 py-2 text-sm font-semibold text-washi transition active:scale-95 disabled:opacity-40"
            >
              <PlusIcon className="h-4 w-4" />
              追加
            </button>
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="mt-3 text-[11px] text-inkSoft underline underline-offset-2"
          >
            このユーザーの学習履歴を消去
          </button>
        </div>
      ) : null}

      <section className="animate-rise mt-6">
        <p className="font-mincho text-[15px] leading-relaxed text-inkSoft">
          傍線の語を、<span className="text-ink">自分のことば</span>で。
        </p>

        <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-2xl paper shadow-card">
          <div className="px-3 py-3 text-center">
            <p className="font-mincho text-2xl text-ink tabular-nums">{total}</p>
            <p className="mt-0.5 text-[10px] tracking-wider text-inkSoft">解答数</p>
          </div>
          <div className="border-x border-ink/[0.08] px-3 py-3 text-center">
            <p className="font-mincho text-2xl text-ink tabular-nums">
              {rate === null ? '—' : `${rate}%`}
            </p>
            <p className="mt-0.5 text-[10px] tracking-wider text-inkSoft">正答率</p>
          </div>
          <div className="px-3 py-3 text-center">
            <p className="font-mincho text-2xl text-matcha tabular-nums">{correct}</p>
            <p className="mt-0.5 text-[10px] tracking-wider text-inkSoft">正答数</p>
          </div>
        </div>
      </section>

      <section className="mt-7">
        <SectionLabel index="①" title="学習モード" />
        <div className="grid gap-2.5">
          {MODES.map((item) => {
            const selected = mode === item.mode;
            const Icon = item.icon;
            return (
              <button
                key={item.mode}
                type="button"
                aria-pressed={selected}
                onClick={() => setMode(item.mode)}
                className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition active:scale-[0.99] ${
                  selected
                    ? 'border-ai/[0.45] bg-white shadow-lift'
                    : 'border-ink/[0.08] bg-white/[0.55] hover:bg-white/80'
                }`}
              >
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                    selected ? 'bg-ai text-washi' : 'bg-washiDeep text-inkSoft'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-inkSoft">
                    {item.subtitle}
                  </span>
                </span>
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                    selected ? 'border-ai bg-ai text-washi' : 'border-ink/20 text-transparent'
                  }`}
                >
                  <CheckIcon className="h-3 w-3" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-6">
        <SectionLabel index="②" title="出題形式" />
        <div className="grid grid-cols-3 gap-2">
          {FORMATS.map((item) => {
            const selected = format === item.format;
            const Icon = item.icon;
            return (
              <button
                key={item.format}
                type="button"
                aria-pressed={selected}
                onClick={() => setFormat(item.format)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1.5 py-3 text-center transition active:scale-[0.98] ${
                  selected
                    ? 'border-ai/[0.45] bg-white shadow-card'
                    : 'border-ink/[0.08] bg-white/50'
                }`}
              >
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full ${
                    selected ? 'bg-ai/10 text-ai' : 'bg-washiDeep text-inkSoft'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span
                  className={`text-[13px] font-semibold ${
                    selected ? 'text-ink' : 'text-inkSoft'
                  }`}
                >
                  {item.label}
                </span>
                <span className="text-[10px] leading-none text-inkSoft/80">{item.hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-7">
        <button
          type="button"
          onClick={() => onStart(mode, format)}
          disabled={!dict}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ai py-4 text-[16px] font-semibold text-washi shadow-lift transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {dictLoading || !dict ? '辞書を読み込み中…' : `${questionCount}問ではじめる`}
          {dict ? <ArrowRightIcon className="h-5 w-5" /> : null}
        </button>

        {dictError ? (
          <p className="mt-2 text-center text-xs text-shu">{dictError}</p>
        ) : null}
        {!dictError && !dict && dictLoading ? (
          <p className="mt-2 text-center text-xs text-inkSoft">
            マスター辞書を準備しています。
          </p>
        ) : null}

        <button
          type="button"
          onClick={onOpenStudio}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-ai/30 bg-white/70 py-3 text-sm font-semibold text-ai transition hover:bg-white active:scale-[0.99]"
        >
          <DatabaseIcon className="h-4 w-4" />
          PC向けデータ管理・問題作成
          {generatedCount > 0 ? (
            <span className="rounded-full bg-ai/10 px-2 py-0.5 text-[10px] font-semibold">
              作成済み {generatedCount}問
            </span>
          ) : null}
        </button>
        <p className="mt-1.5 text-center text-[10px] text-inkSoft">
          OCR取り込み・長文DB・LLM問題生成（PC推奨）
        </p>
      </div>

      <footer className="mt-auto pt-8 text-center text-[10px] leading-relaxed text-inkSoft/70">
        学習履歴はこの端末のブラウザ内に、ユーザーごとに保存されます。
      </footer>
    </div>
  );
}
