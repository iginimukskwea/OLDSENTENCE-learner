import type { AnswerResult, Format, Session } from '../types';
import { ExampleText } from './ExampleText';
import { WordDetails } from './WordDetails';
import {
  ArrowRightIcon,
  CheckIcon,
  CrossIcon,
  HomeIcon,
  RotateIcon
} from './icons';

const FORMAT_LABEL: Record<Format, string> = {
  choice: '四択クイズ',
  writing: '記述クイズ',
  card: '暗記カード'
};

type Props = {
  session: Session;
  onRetryWrong: () => void;
  onRetryAll: () => void;
  onHome: () => void;
};

function scoreMessage(rate: number): string {
  if (rate >= 1) return '全問正解。見事です。';
  if (rate >= 0.8) return 'あと少しで完璧です。';
  if (rate >= 0.5) return '基礎は固まってきました。';
  return '解説を読み直して、もう一度。';
}

export function ResultScreen({ session, onRetryWrong, onRetryAll, onHome }: Props) {
  const total = session.questions.length;
  const answerMap = new Map<string, AnswerResult>();
  for (const answer of session.answers) {
    answerMap.set(answer.questionId, answer);
  }

  const correctCount = session.answers.filter((answer) => answer.correct).length;
  const rate = total > 0 ? correctCount / total : 0;
  const percent = Math.round(rate * 100);
  const wrongCount = total - correctCount;
  const circumference = 2 * Math.PI * 52;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-4 safe-top safe-bottom">
      <header className="flex items-center justify-between pt-2">
        <div>
          <p className="text-[10px] tracking-[0.24em] text-inkSoft">
            {session.mode === 'grammar' ? '文法' : '単語'}・{FORMAT_LABEL[session.format]}
          </p>
          <h1 className="font-mincho text-[22px] leading-tight text-ink">リザルト</h1>
        </div>
        <button
          type="button"
          onClick={onHome}
          aria-label="ホームへ"
          className="grid h-9 w-9 place-items-center rounded-full text-inkSoft transition hover:bg-black/5 active:scale-95"
        >
          <HomeIcon className="h-5 w-5" />
        </button>
      </header>

      <section className="animate-rise mt-5 rounded-2xl paper p-5 text-center shadow-card">
        <div className="relative mx-auto grid h-32 w-32 place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 h-32 w-32 -rotate-90">
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="rgba(38,36,31,0.1)"
              strokeWidth="10"
            />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="var(--ai)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - rate)}
              className="transition-all duration-700"
            />
          </svg>
          <div className="text-center">
            <p className="font-mincho text-3xl leading-none text-ink tabular-nums">
              {correctCount}
              <span className="text-lg text-inkSoft"> / {total}</span>
            </p>
            <p className="mt-1 text-[11px] tracking-wider text-inkSoft">正答率 {percent}%</p>
          </div>
        </div>
        <p className="mt-3 font-mincho text-[15px] text-ink">{scoreMessage(rate)}</p>
      </section>

      <div className="mt-3 flex flex-col gap-2.5">
        {wrongCount > 0 ? (
          <button
            type="button"
            onClick={onRetryWrong}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ai py-3.5 text-[15px] font-semibold text-washi shadow-card transition active:scale-[0.99]"
          >
            <RotateIcon className="h-4 w-4" />
            不正解のみ再挑戦（{wrongCount}問）
          </button>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onRetryAll}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-ink/15 bg-white/70 py-3 text-sm font-semibold text-ink transition active:scale-[0.99]"
          >
            <RotateIcon className="h-4 w-4" />
            同じ問題
          </button>
          <button
            type="button"
            onClick={onHome}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-ink/15 bg-white/70 py-3 text-sm font-semibold text-ink transition active:scale-[0.99]"
          >
            <HomeIcon className="h-4 w-4" />
            ホームへ
          </button>
        </div>
      </div>

      <section className="mt-7">
        <div className="mb-2.5 flex items-baseline gap-2">
          <h2 className="text-[15px] font-semibold tracking-wide text-ink">
            全{total}問の結果
          </h2>
          <span className="h-px flex-1 bg-ink/10" />
        </div>

        <div className="space-y-3">
          {session.questions.map((question, index) => {
            const answer = answerMap.get(question.sample.id);
            const correct = answer?.correct ?? false;
            const userAnswer = answer?.userAnswer ?? '未回答';
            const isCard = session.format === 'card';

            return (
              <article
                key={question.sample.id}
                className="rounded-2xl paper p-4 shadow-card"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                      correct ? 'bg-matcha text-white' : 'bg-shu text-white'
                    }`}
                  >
                    {correct ? (
                      <CheckIcon className="h-3.5 w-3.5" />
                    ) : (
                      <CrossIcon className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[11px] text-inkSoft">問{index + 1}</span>
                      <span className="font-mincho text-lg leading-tight text-ink">
                        {question.entry.word}
                      </span>
                      <span className="text-[11px] text-inkSoft">
                        {question.entry.partOfSpeech}
                      </span>
                    </div>
                    <ExampleText
                      html={question.entry.example}
                      size="sm"
                      className="mt-1.5 text-inkSoft"
                    />
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      correct
                        ? 'bg-matcha/15 text-matcha'
                        : 'bg-shu/10 text-shu'
                    }`}
                  >
                    {correct ? '正解' : '不正解'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-washiDeep/60 px-2.5 py-2">
                    <p className="text-[10px] tracking-wider text-inkSoft">
                      {isCard ? '自己判定' : 'あなたの解答'}
                    </p>
                    <p className="mt-0.5 break-words text-ink">{userAnswer || '—'}</p>
                  </div>
                  <div className="rounded-lg bg-matcha/[0.08] px-2.5 py-2">
                    <p className="text-[10px] tracking-wider text-inkSoft">正解</p>
                    <p className="mt-0.5 break-words text-ink">
                      {question.sample.correctMeaning}
                    </p>
                  </div>
                </div>

                <div className="mt-3 border-t border-ink/[0.08] pt-3">
                  <WordDetails entry={question.entry} mode={session.mode} dense />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <button
        type="button"
        onClick={onHome}
        className="mt-5 flex items-center justify-center gap-1.5 self-center text-sm text-inkSoft underline underline-offset-4"
      >
        ホームへ戻る
        <ArrowRightIcon className="h-4 w-4" />
      </button>

      <div className="mt-auto" />
    </div>
  );
}
