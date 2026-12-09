import { useCallback, useEffect, useState } from 'react';
import type {
  AnswerResult,
  Format,
  GeneratedQuestion,
  HistoryItem,
  MasterDict,
  Mode,
  Session,
  UserProfile
} from './types';
import { loadMasterDict } from './lib/dict';
import { prepareGeneratedSession, prepareRetry, prepareSession, shuffle } from './lib/quiz';
import {
  appendHistory,
  clearHistory,
  createUser,
  loadActiveUserId,
  loadGenerated,
  loadHistory,
  loadUsers,
  makeId,
  saveActiveUserId,
  saveUsers
} from './lib/storage';
import { SAMPLE_QUESTIONS } from './data/sampleQuestions';
import { HomeScreen } from './components/HomeScreen';
import { QuizScreen } from './components/QuizScreen';
import { ResultScreen } from './components/ResultScreen';
import { StudioScreen } from './components/studio/StudioScreen';

type Screen = 'home' | 'quiz' | 'result' | 'studio';

export default function App() {
  const [dict, setDict] = useState<MasterDict | null>(null);
  const [dictLoading, setDictLoading] = useState(true);
  const [dictError, setDictError] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>(() => loadUsers());
  const [activeUserId, setActiveUserId] = useState<string>(() => loadActiveUserId());
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [generatedCount, setGeneratedCount] = useState(0);

  const [screen, setScreen] = useState<Screen>('home');
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let alive = true;
    setDictLoading(true);
    loadMasterDict()
      .then((data) => {
        if (!alive) return;
        setDict(data);
        setDictError(null);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setDictError(
          error instanceof Error ? error.message : '辞書の読み込みに失敗しました。'
        );
      })
      .finally(() => {
        if (alive) setDictLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const refreshData = useCallback(() => {
    setHistory(loadHistory(activeUserId));
    setGeneratedCount(loadGenerated(activeUserId).length);
  }, [activeUserId]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (users.length === 0) return;
    if (!users.some((user) => user.id === activeUserId)) {
      const id = users[0].id;
      setActiveUserId(id);
      saveActiveUserId(id);
    }
  }, [users, activeUserId]);

  const startSession = useCallback(
    (mode: Mode, format: Format) => {
      if (!dict) return;
      const questions = prepareSession(mode, format, dict, SAMPLE_QUESTIONS);
      if (questions.length === 0) return;
      setSession({ mode, format, questions, answers: [] });
      setScreen('quiz');
    },
    [dict]
  );

  const startGeneratedSession = useCallback(
    (mode: Mode, format: Format, questions: GeneratedQuestion[]) => {
      if (!dict) return;
      const prepared = prepareGeneratedSession(mode, format, questions, dict);
      if (prepared.length === 0) return;
      setSession({ mode, format, questions: prepared, answers: [] });
      setScreen('quiz');
    },
    [dict]
  );

  const finishSession = useCallback(
    (answers: AnswerResult[]) => {
      if (!session) return;
      const entryById = new Map(session.questions.map((q) => [q.sample.id, q.entry]));
      const items: HistoryItem[] = answers.flatMap((answer) => {
        const entry = entryById.get(answer.questionId);
        if (!entry) return [];
        return [
          {
            id: makeId(),
            ts: Date.now(),
            mode: session.mode,
            format: session.format,
            dictId: entry.id,
            word: entry.word,
            correct: answer.correct,
            userAnswer: answer.userAnswer
          }
        ];
      });
      if (items.length > 0) {
        setHistory(appendHistory(activeUserId, items));
      }
      setSession({ ...session, answers });
      setScreen('result');
    },
    [session, activeUserId]
  );

  function handleRetryWrong() {
    if (!session) return;
    const wrongIds = new Set(
      session.answers.filter((answer) => !answer.correct).map((a) => a.questionId)
    );
    const remaining = prepareRetry(session.questions, wrongIds);
    if (remaining.length === 0) return;
    setSession({ ...session, questions: shuffle(remaining), answers: [] });
    setScreen('quiz');
  }

  function handleRetryAll() {
    if (!session) return;
    setSession({ ...session, questions: shuffle(session.questions), answers: [] });
    setScreen('quiz');
  }

  function goHome() {
    setScreen('home');
    setSession(null);
  }

  function switchUser(id: string) {
    setActiveUserId(id);
    saveActiveUserId(id);
  }

  function addUser(name: string) {
    if (!name.trim()) return;
    const user = createUser(name, users);
    const next = [...users, user];
    setUsers(next);
    saveUsers(next);
    setActiveUserId(user.id);
    saveActiveUserId(user.id);
  }

  function handleClearHistory() {
    clearHistory(activeUserId);
    setHistory([]);
  }

  if (screen === 'quiz' && session) {
    return <QuizScreen session={session} onFinish={finishSession} onExit={goHome} />;
  }

  if (screen === 'result' && session) {
    return (
      <ResultScreen
        session={session}
        onRetryWrong={handleRetryWrong}
        onRetryAll={handleRetryAll}
        onHome={goHome}
      />
    );
  }

  if (screen === 'studio') {
    const active = users.find((user) => user.id === activeUserId);
    return (
      <StudioScreen
        dict={dict}
        userId={activeUserId}
        userName={active?.name ?? 'ゲスト'}
        onClose={() => setScreen('home')}
        onStartGenerated={startGeneratedSession}
        onDataChanged={refreshData}
      />
    );
  }

  return (
    <HomeScreen
      dict={dict}
      dictLoading={dictLoading}
      dictError={dictError}
      users={users}
      activeUserId={activeUserId}
      history={history}
      generatedCount={generatedCount}
      onSwitchUser={switchUser}
      onAddUser={addUser}
      onClearHistory={handleClearHistory}
      onStart={startSession}
      onOpenStudio={() => setScreen('studio')}
    />
  );
}
