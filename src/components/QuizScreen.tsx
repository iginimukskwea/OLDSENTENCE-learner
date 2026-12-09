import { useState } from 'react';
import type { AnswerResult, Format, Session } from '../types';
import { judgeWriting } from '../lib/quiz';
import { ExampleText } from './ExampleText';
import { WordDetails } from './WordDetails';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CrossIcon,
  RotateIcon
} from './icons';

const FORMAT_LABEL: Record<Format, string> = {
  choice: '四択クイズ',
  writing: '記述クイズ',
  card: '暗記カード'
};

type Props = {
  session: Session;
  onFinish: (answers: AnswerResult[]) => void;
  onExit: () => void;
};

export function QuizScreen({ session, onFinish, onExit }: Props) {
  const total = session.questions.length;
  const isGrammar = session.mode === 'grammar';
  const format = session.format;

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerResult[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const question = session.questions[index];

  if (!question) {
    return null;
  }

  const { entry, sample, choices } = question;
  const correctAnswer = sample.correctMeaning;
  const isLast = index + 1 >= total;
  const progress = Math.round(((index + (revealed ? 1 : 0)) / total) * 100);

  function resetForNext() {
    setSelected(null);
    setInput('');
    setRevealed(false);
    setLastCorrect(false);
    setFlipped(false);
  }

  function submitChoice() {
    if (!selected || revealed) return;
    const correct = selected === correctAnswer;
    setAnswers((prev) => [
      ...prev,
      { questionId: sample.id, correct, userAnswer: selected }
    ]);
    setLastCorrect(correct);
    setRevealed(true);
  }

  function submitWriting() {
    if (!input.trim() || revealed) return;
    const correct = judgeWriting(input, sample.acceptKeywords, correctAnswer);
    setAnswers((prev) => [
      ...prev,
      { questionId: sample.id, correct, userAnswer: input.trim() }
    ]);
    setLastCorrect(correct);
    setRevealed(true);
  }

  function goNext() {
    if (isLast) {
      onFinish(answers);
      return;
    }
    setIndex((current) => current + 1);
    resetForNext();
  }

  function rateCard(correct: boolean) {
    const nextAnswers = [
      ...answers,
      {
        questionId: sample.id,
        correct,
        userAnswer: correct ? '覚えた' : 'まだ'
      }
    ];
    setAnswers(nextAnswers);
    if (isLast) {
      onFinish(nextAnswers);
      return;
    }
    setIndex((current) => current + 1);
    resetForNext();
  }

  function handleExit() {
    if (answers.length > 0 && !window.confirm('学習を中断してホームに戻りますか？')) {
      return;
    }
    onExit();
  }

  function toggleFlip() {
    setFlipped((value) => !value);
  }

  const prompt =
    format === 'choice'
      ? isGrammar
        ? '傍線部の助動詞の意味（用法）は？'
        : '傍線部の古文単語の意味は？'
      : isGrammar
        ? '傍線部の助動詞の意味（用法）を書きなさい'
        : '傍線部の古文単語の意味を書きなさい';

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-4 safe-top safe-bottom">
      <header className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={handleExit}
          aria-label="ホームに戻る"
          className="grid h-9 w-9 place-items-center rounded-full text-inkSoft transition hover:bg-black/5 active:scale-95"
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </button>

        <div className="text-center">
          <p className="text-[10px] tracking-[0.18em] text-inkSoft">
            {isGrammar ? '文法' : '単語'}・{FORMAT_LABEL[format]}
          </p>
          <p className="text-xs font-semibold tabular-nums text-ink">
            {index + 1} <span className="text-inkSoft">/ {total}</span>
          </p>
        </div>

        <div className="grid h-9 w-9 place-items-center">
          <span className="font-mincho text-sm text-inkSoft">{progress}%</span>
        </div>
      </header>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/10">
        <div
          className="h-full rounded-full bg-ai transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {format === 'card' ? (
        <>
          <div
            role="button"
            tabIndex={0}
            onClick={toggleFlip}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggleFlip();
              }
            }}
            className="paper animate-card-in mt-5 min-h-[320px] cursor-pointer select-none rounded-2xl p-5 shadow-card transition active:scale-[0.995]"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-washiDeep px-2.5 py-0.5 text-[11px] text-inkSoft">
                {flipped ? '裏面' : '表面'}
              </span>
              <span className="text-[11px] text-inkSoft/70">
                {flipped ? 'タップで表面へ' : 'タップで裏面へ'}
              </span>
            </div>

            {!flipped ? (
              <div className="mt-8">
                <div className="mb-4 flex items-center gap-2">
                  <span className="rounded-md bg-ai/10 px-2 py-0.5 text-xs font-semibold text-ai">
                    {entry.word}
                  </span>
                  <span className="text-[11px] text-inkSoft">{entry.partOfSpeech}</span>
                </div>
                <ExampleText html={entry.example} size="lg" />
                <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-inkSoft">
                  <RotateIcon className="h-4 w-4" />
                  意味を思い出したらタップ
                </p>
              </div>
            ) : (
              <div className="animate-card-in mt-5">
                <div className="mb-4 flex items-baseline gap-2">
                  <span className="font-mincho text-2xl text-ink">{entry.word}</span>
                  <span className="text-[11px] text-inkSoft">{entry.partOfSpeech}</span>
                </div>
                <WordDetails entry={entry} mode={session.mode} dense />
              </div>
            )}
          </div>

          {flipped ? (
            <div className="animate-rise mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => rateCard(false)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-shu/40 bg-white py-3.5 text-[15px] font-semibold text-shu transition active:scale-[0.98]"
              >
                <CrossIcon className="h-4 w-4" />
                まだ
              </button>
              <button
                type="button"
                onClick={() => rateCard(true)}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-matcha py-3.5 text-[15px] font-semibold text-white transition active:scale-[0.98]"
              >
                <CheckIcon className="h-4 w-4" />
                覚えた
              </button>
            </div>
          ) : (
            <p className="mt-4 text-center text-xs text-inkSoft">
              カードをタップして意味を確認しましょう。
            </p>
          )}
        </>
      ) : (
        <>
          <div className="paper animate-card-in mt-5 rounded-2xl p-5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-ai/10 px-2 py-0.5 text-xs font-semibold text-ai">
                {entry.word}
              </span>
              <span className="truncate text-[11px] text-inkSoft">{entry.partOfSpeech}</span>
            </div>
            <ExampleText html={entry.example} size="lg" className="mt-4" />
          </div>

          <p className="mt-4 text-[13px] font-semibold text-ink">{prompt}</p>

          {format === 'choice' ? (
            <div className="mt-2.5 grid gap-2">
              {choices.map((choice, optionIndex) => {
                const isSelected = selected === choice;
                const isCorrectChoice = choice === correctAnswer;
                let tone =
                  'border-ink/[0.12] bg-white text-ink hover:border-ai/30 hover:bg-washiDeep/30';
                if (!revealed && isSelected) {
                  tone = 'border-ai bg-ai/[0.07] text-ink ring-1 ring-ai/30';
                }
                if (revealed && isCorrectChoice) {
                  tone = 'border-matcha/60 bg-matcha/[0.10] text-ink';
                } else if (revealed && isSelected && !isCorrectChoice) {
                  tone = 'border-shu/50 bg-shu/[0.07] text-ink';
                } else if (revealed) {
                  tone = 'border-ink/[0.08] bg-white/60 text-inkSoft';
                }

                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={revealed}
                    onClick={() => setSelected(choice)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] transition active:scale-[0.99] ${tone}`}
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                        revealed && isCorrectChoice
                          ? 'bg-matcha text-white'
                          : revealed && isSelected
                            ? 'bg-shu text-white'
                            : isSelected
                              ? 'bg-ai text-white'
                              : 'bg-washiDeep text-inkSoft'
                      }`}
                    >
                      {String.fromCharCode(65 + optionIndex)}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{choice}</span>
                    {revealed && isCorrectChoice ? (
                      <CheckIcon className="h-4 w-4 shrink-0 text-matcha" />
                    ) : null}
                    {revealed && isSelected && !isCorrectChoice ? (
                      <CrossIcon className="h-4 w-4 shrink-0 text-shu" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitWriting();
              }}
            >
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                disabled={revealed}
                placeholder={isGrammar ? '例：受身　など' : '例：しみじみと感じる　など'}
                className="w-full rounded-xl border border-ink/[0.12] bg-white px-4 py-3 text-[15px] text-ink outline-none transition placeholder:text-inkSoft/50 focus:border-ai/50 focus:ring-2 focus:ring-ai/[0.15] disabled:bg-washiDeep/40"
              />
              {!revealed ? (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="mt-2.5 w-full rounded-xl bg-ai py-3 text-[15px] font-semibold text-washi transition active:scale-[0.99] disabled:opacity-40"
                >
                  判定する
                </button>
              ) : null}
            </form>
          )}

          {format === 'choice' && !revealed ? (
            <button
              type="button"
              onClick={submitChoice}
              disabled={!selected}
              className="mt-3 w-full rounded-xl bg-ai py-3 text-[15px] font-semibold text-washi transition active:scale-[0.99] disabled:opacity-40"
            >
              判定する
            </button>
          ) : null}

          {revealed ? (
            <div className="animate-rise mt-4">
              <div
                className={`flex items-center gap-2 rounded-xl px-4 py-3 ${
                  lastCorrect
                    ? 'bg-matcha/[0.12] text-matcha'
                    : 'bg-shu/[0.1] text-shu'
                }`}
              >
                {lastCorrect ? (
                  <CheckIcon className="h-5 w-5" />
                ) : (
                  <CrossIcon className="h-5 w-5" />
                )}
                <span className="text-sm font-semibold">
                  {lastCorrect ? '正解' : '不正解'}
                </span>
                {!lastCorrect ? (
                  <span className="ml-auto text-xs text-inkSoft">
                    正解：<span className="font-semibold text-ink">{correctAnswer}</span>
                  </span>
                ) : null}
              </div>

              <div className="paper mt-3 rounded-2xl p-4 shadow-card">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold tracking-wide text-ink">解説</h3>
                  <span className="font-mincho text-sm text-inkSoft">
                    {entry.word}（{entry.reading ?? entry.word}）
                  </span>
                </div>
                <WordDetails entry={entry} mode={session.mode} />
              </div>

              <button
                type="button"
                onClick={goNext}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ai py-3.5 text-[15px] font-semibold text-washi shadow-card transition active:scale-[0.99]"
              >
                {isLast ? '結果を見る' : '次の問題へ'}
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </>
      )}

      <div className="mt-auto" />
    </div>
  );
}
