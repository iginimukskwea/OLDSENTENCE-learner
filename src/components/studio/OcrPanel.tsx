import { useEffect, useRef, useState } from 'react';
import type { CustomWord, LongText, Mode } from '../../types';
import { makeId } from '../../lib/storage';
import {
  ocrImageFile,
  ocrPdfFile,
  terminateOcrWorker,
  type OcrProgress,
  type PdfProgress
} from '../../lib/ocr';
import { Badge, Empty, Field, MiniButton, PrimaryButton, Section, Select, SoftButton, TextArea, TextInput } from './ui';
import { TrashIcon, UploadIcon } from '../icons';

type Props = {
  customWords: CustomWord[];
  longTextCount: number;
  onAddWords: (words: CustomWord[]) => number;
  onAddLongText: (text: LongText) => void;
  onDeleteCustomWord: (id: string) => void;
  notify: (message: string, tone?: 'info' | 'error') => void;
};

type IngestMode = 'list' | 'long';

function splitMeanings(value: string): string[] {
  return value
    .split(/[、,，／/・;；|｜]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function defaultPos(mode: Mode): string {
  return mode === 'grammar' ? '文法' : '単語';
}

export function OcrPanel({
  customWords,
  longTextCount,
  onAddWords,
  onAddLongText,
  onDeleteCustomWord,
  notify
}: Props) {
  const [ingestMode, setIngestMode] = useState<IngestMode>('list');
  const [extractedText, setExtractedText] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ label: string; value: number } | null>(null);
  const [compressionNotes, setCompressionNotes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<Mode>('vocab');
  const [word, setWord] = useState('');
  const [reading, setReading] = useState('');
  const [pos, setPos] = useState('単語');
  const [meanings, setMeanings] = useState('');
  const [connection, setConnection] = useState('');
  const [conjugationType, setConjugationType] = useState('');
  const [note, setNote] = useState('');
  const [bulkPreview, setBulkPreview] = useState<CustomWord[] | null>(null);

  useEffect(() => {
    return () => {
      void terminateOcrWorker();
    };
  }, []);

  function changeCategory(next: Mode) {
    setCategory(next);
    if (pos === defaultPos(category)) setPos(defaultPos(next));
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setError('');
    setProgress({ label: '準備中…', value: 0 });

    const collected: string[] = [];
    const problems: string[] = [];

    try {
      for (const file of Array.from(fileList)) {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        try {
          if (isPdf) {
            setProgress({ label: `${file.name} を読み込み中…`, value: 0 });
            const text = await ocrPdfFile(file, (info: PdfProgress) => {
              setProgress({ label: `${file.name} ${info.status}`, value: info.progress });
            });
            collected.push(text);
          } else if (file.type.startsWith('image/')) {
            setProgress({ label: `${file.name} を圧縮中…`, value: 0.04 });
            const { text, compressed } = await ocrImageFile(
              file,
              (info: OcrProgress) => {
                setProgress({
                  label: `${file.name} OCR: ${info.status}`,
                  value: info.progress
                });
              }
            );
            setCompressionNotes((prev) =>
              [
                `${file.name}: ${compressed.originalWidth}×${compressed.originalHeight} → ${compressed.width}×${compressed.height}px / JPEG 80%`,
                ...prev
              ].slice(0, 6)
            );
            collected.push(text);
          } else {
            problems.push(`${file.name} は画像/PDFではありません。`);
          }
        } catch (fileError) {
          problems.push(
            `${file.name}: ${
              fileError instanceof Error ? fileError.message : '処理に失敗しました。'
            }`
          );
        }
      }

      const joined = collected.filter(Boolean).join('\n\n');
      if (joined) {
        setExtractedText((prev) => [prev, joined].filter(Boolean).join('\n\n'));
        notify('OCRが完了しました。テキストを確認してください。');
      }
      if (problems.length > 0) setError(problems.join(' / '));
      else if (!joined) {
        setError('テキストを抽出できませんでした。画像の向きや解像度を確認してください。');
      }
    } finally {
      setBusy(false);
      setProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function addSingle() {
    if (!word.trim()) {
      notify('語句を入力してください。', 'error');
      return;
    }
    const meaningList = splitMeanings(meanings);
    if (meaningList.length === 0) {
      notify('意味を1つ以上入力してください。', 'error');
      return;
    }
    const item: CustomWord = {
      id: makeId(),
      mode: category,
      word: word.trim(),
      reading: reading.trim() || undefined,
      partOfSpeech: pos.trim() || defaultPos(category),
      meanings: meaningList,
      connection: connection.trim() || undefined,
      conjugationType: conjugationType.trim() || undefined,
      note: note.trim(),
      createdAt: Date.now()
    };
    const added = onAddWords([item]);
    notify(added > 0 ? `「${item.word}」を登録しました。` : '同じ語句が登録済みです。');
    setWord('');
    setReading('');
    setMeanings('');
    setConnection('');
    setConjugationType('');
    setNote('');
  }

  function parseBulk() {
    if (!extractedText.trim()) {
      notify('先にOCRテキストを用意してください。', 'error');
      return;
    }
    const rows: CustomWord[] = [];
    for (const rawLine of extractedText.split(/\n+/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^[-=─━]{3,}$/.test(line)) continue;
      if (/^p(age)?\.?\s*\d+/i.test(line)) continue;
      const parts = line
        .split(/[\t,，:：|｜]+/)
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length < 2) continue;
      const head = parts[0].replace(/^[0-9０-９.．、)\s]+/, '').trim();
      if (!head || head.length > 30) continue;
      const meaningList = splitMeanings(parts.slice(1).join('、'));
      if (meaningList.length === 0) continue;
      rows.push({
        id: makeId(),
        mode: category,
        word: head,
        partOfSpeech: defaultPos(category),
        meanings: meaningList,
        note: '',
        createdAt: Date.now()
      });
    }
    setBulkPreview(rows);
    if (rows.length === 0) {
      notify('「語句 ｜ 意味」形式の行が見つかりませんでした。', 'error');
    }
  }

  function registerBulk() {
    if (!bulkPreview || bulkPreview.length === 0) return;
    const added = onAddWords(bulkPreview);
    notify(`${added}件を登録しました。`);
    setBulkPreview(null);
  }

  function saveLongText() {
    const body = extractedText.trim();
    if (!body) {
      notify('本文が空です。OCRを実行するか本文を入力してください。', 'error');
      return;
    }
    const heading =
      title.trim() || body.split(/\n/)[0]?.slice(0, 30) || '無題の長文';
    onAddLongText({
      id: makeId(),
      title: heading.slice(0, 60),
      body,
      source: 'OCR',
      createdAt: Date.now()
    });
    notify('古文長文DBに保存しました。');
    setTitle('');
    setExtractedText('');
  }

  const progressPercent = progress ? Math.round(progress.value * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setIngestMode('list')}
          className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
            ingestMode === 'list'
              ? 'border-ai bg-ai text-washi'
              : 'border-ink/[0.12] bg-white/70 text-inkSoft'
          }`}
        >
          単語・文法リスト登録
        </button>
        <button
          type="button"
          onClick={() => setIngestMode('long')}
          className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
            ingestMode === 'long'
              ? 'border-ai bg-ai text-washi'
              : 'border-ink/[0.12] bg-white/70 text-inkSoft'
          }`}
        >
          古文長文データ蓄積
        </button>
      </div>

      <Section
        title="画像・PDFからOCR"
        desc="画像は長辺1600px・JPEG品質80%に自動圧縮してから日本語OCR（jpn）を実行します。初回は言語データを取得するため時間がかかります。"
        action={<Badge tone="ai">jpn / tesseract.js</Badge>}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,application/pdf"
          multiple
          disabled={busy}
          onChange={(event) => void handleFiles(event.target.files)}
          className="hidden"
        />
        <label
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
            busy
              ? 'cursor-wait border-ai/30 bg-ai/[0.04]'
              : 'border-ink/20 bg-washi/40 hover:border-ai/50 hover:bg-ai/[0.03]'
          }`}
        >
          <UploadIcon className="h-6 w-6 text-ai" />
          <span className="text-sm font-semibold text-ink">
            {busy ? 'OCR処理中…' : '画像またはPDFを選択'}
          </span>
          <span className="text-[11px] text-inkSoft">
            複数ファイル可 / ドラッグ＆ドロップにも対応
          </span>
          <input
            type="file"
            accept="image/*,.pdf,application/pdf"
            multiple
            disabled={busy}
            onChange={(event) => void handleFiles(event.target.files)}
            className="hidden"
          />
        </label>

        {progress ? (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-inkSoft">
              <span className="truncate">{progress.label}</span>
              <span className="tabular-nums">{progressPercent}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink/10">
              <div
                className="h-full rounded-full bg-ai transition-all duration-300"
                style={{ width: `${Math.max(3, progressPercent)}%` }}
              />
            </div>
          </div>
        ) : null}

        {compressionNotes.length > 0 ? (
          <ul className="mt-3 space-y-1 text-[11px] text-inkSoft">
            {compressionNotes.map((note) => (
              <li key={note}>・{note}</li>
            ))}
          </ul>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-lg bg-shu/[0.08] px-3 py-2 text-xs text-shu">{error}</p>
        ) : null}
      </Section>

      <Section
        title="抽出テキスト"
        desc="OCR結果はそのまま編集できます。"
        action={
          <MiniButton
            onClick={() => {
              setExtractedText('');
              setBulkPreview(null);
            }}
          >
            クリア
          </MiniButton>
        }
      >
        <TextArea
          value={extractedText}
          onChange={(event) => setExtractedText(event.target.value)}
          rows={8}
          placeholder="OCR結果がここに表示されます。直接貼り付けも可能です。"
        />
        <p className="mt-1 text-right text-[10px] text-inkSoft">
          {extractedText.length}文字
        </p>
      </Section>

      {ingestMode === 'long' ? (
        <Section
          title="古文長文DBへ保存"
          desc={`保存済みの長文: ${longTextCount}件`}
        >
          <div className="space-y-2">
            <Field label="タイトル">
              <TextInput
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例：枕草子 第一段"
              />
            </Field>
            <PrimaryButton onClick={saveLongText} disabled={!extractedText.trim()}>
              この本文を長文DBに保存
            </PrimaryButton>
          </div>
        </Section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="語句を1件登録" desc="辞書の意味リストは問題生成時の選択肢になります。">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Field label="区分">
                  <Select
                    value={category}
                    onChange={(event) => changeCategory(event.target.value as Mode)}
                  >
                    <option value="vocab">古文単語</option>
                    <option value="grammar">古文文法</option>
                  </Select>
                </Field>
                <Field label="品詞">
                  <TextInput
                    value={pos}
                    onChange={(event) => setPos(event.target.value)}
                    placeholder="例：助動詞"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="語句 *">
                  <TextInput
                    value={word}
                    onChange={(event) => setWord(event.target.value)}
                    placeholder="例：けり"
                  />
                </Field>
                <Field label="読み">
                  <TextInput
                    value={reading}
                    onChange={(event) => setReading(event.target.value)}
                    placeholder="例：けり"
                  />
                </Field>
              </div>
              <Field label="意味（、区切り）*">
                <TextInput
                  value={meanings}
                  onChange={(event) => setMeanings(event.target.value)}
                  placeholder="例：過去、詠嘆"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="接続">
                  <TextInput
                    value={connection}
                    onChange={(event) => setConnection(event.target.value)}
                    placeholder="例：連用形接続"
                  />
                </Field>
                <Field label="活用型">
                  <TextInput
                    value={conjugationType}
                    onChange={(event) => setConjugationType(event.target.value)}
                    placeholder="例：ラ変型"
                  />
                </Field>
              </div>
              <Field label="解説">
                <TextInput
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="任意"
                />
              </Field>
              <PrimaryButton onClick={addSingle}>登録する</PrimaryButton>
            </div>
          </Section>

          <div className="space-y-4">
            <Section
              title="OCRテキストから一括登録"
              desc="1行を「語句 ｜ 意味1、意味2」の形式で解析します。"
            >
              <div className="flex flex-wrap gap-2">
                <SoftButton onClick={parseBulk} disabled={!extractedText.trim()}>
                  <UploadIcon className="h-4 w-4" />
                  行を一括解析
                </SoftButton>
                {bulkPreview ? (
                  <PrimaryButton
                    onClick={registerBulk}
                    disabled={bulkPreview.length === 0}
                  >
                    {bulkPreview.length}件を登録
                  </PrimaryButton>
                ) : null}
              </div>
              {bulkPreview && bulkPreview.length > 0 ? (
                <ul className="mt-3 max-h-40 space-y-1 overflow-auto text-xs text-inkSoft">
                  {bulkPreview.slice(0, 30).map((row) => (
                    <li key={row.id} className="truncate">
                      <span className="font-semibold text-ink">{row.word}</span>
                      <span className="mx-1">—</span>
                      {row.meanings.join(' / ')}
                    </li>
                  ))}
                  {bulkPreview.length > 30 ? (
                    <li>…ほか {bulkPreview.length - 30}件</li>
                  ) : null}
                </ul>
              ) : null}
            </Section>

            <Section
              title="登録済みの語句"
              desc={`${customWords.length}件`}
            >
              {customWords.length === 0 ? (
                <Empty>まだ登録されていません。</Empty>
              ) : (
                <ul className="max-h-64 space-y-1.5 overflow-auto pr-1">
                  {customWords.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2 rounded-lg border border-ink/[0.08] bg-white px-2.5 py-1.5"
                    >
                      <Badge tone={item.mode === 'grammar' ? 'ai' : 'gold'}>
                        {item.mode === 'grammar' ? '文法' : '単語'}
                      </Badge>
                      <span className="shrink-0 text-sm font-semibold text-ink">
                        {item.word}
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
        </div>
      )}
    </div>
  );
}
