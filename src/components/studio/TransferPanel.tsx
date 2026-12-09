import { useRef, useState } from 'react';
import { downloadBundle, parseBundle } from '../../lib/transfer';
import { importBundle, type ImportCounts } from '../../lib/storage';
import { Badge, PrimaryButton, Section, SoftButton } from './ui';
import { DownloadIcon, UploadIcon } from '../icons';

type Counts = {
  customWords: number;
  longTexts: number;
  generated: number;
  queue: number;
  history: number;
};

type Props = {
  userId: string;
  userName: string;
  counts: Counts;
  onImported: () => void;
  notify: (message: string, tone?: 'info' | 'error') => void;
};

function CountChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-ink/[0.08] bg-white px-3 py-2 text-center">
      <p className="text-[10px] tracking-[0.1em] text-inkSoft">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

export function TransferPanel({ userId, userName, counts, onImported, notify }: Props) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    counts: ImportCounts;
    userName?: string;
    exportedAt: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleExport() {
    try {
      const bundle = downloadBundle(userId, userName);
      notify(
        `JSONを書き出しました（語句${bundle.customWords.length}件 / 長文${bundle.longTexts.length}件 / 問題${bundle.generated.length}問）。`
      );
    } catch (exportError) {
      notify(
        exportError instanceof Error ? exportError.message : '書き出しに失敗しました。',
        'error'
      );
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setImporting(true);
    setError('');
    setResult(null);
    try {
      const text = await file.text();
      const bundle = parseBundle(text);
      const imported = importBundle(userId, bundle);
      setResult({
        counts: imported,
        userName: bundle.userName,
        exportedAt: bundle.exportedAt
      });
      notify('バックアップを取り込みました。');
      onImported();
    } catch (importError) {
      setError(
        importError instanceof Error ? importError.message : '取り込みに失敗しました。'
      );
    } finally {
      setImporting(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-4">
      <Section
        title="現在の保存データ"
        desc={`ユーザー「${userName}」のこのブラウザ内データ。`}
        action={<Badge tone="ink">localStorage</Badge>}
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <CountChip label="登録語句" value={counts.customWords} />
          <CountChip label="長文" value={counts.longTexts} />
          <CountChip label="作成問題" value={counts.generated} />
          <CountChip label="先読み" value={counts.queue} />
          <CountChip label="学習履歴" value={counts.history} />
        </div>
      </Section>

      <Section
        title="PC → スマホへ書き出す"
        desc="語句・長文・作成問題・先読みキュー・学習履歴・LLM設定を1つのJSONにまとめてダウンロードします。スマホ側の同じアプリで読み込んでください。"
        action={<Badge tone="matcha">バックアップ</Badge>}
      >
        <PrimaryButton onClick={handleExport}>
          <DownloadIcon className="h-4 w-4" />
          JSONをダウンロード
        </PrimaryButton>
        <p className="mt-2 text-[11px] leading-relaxed text-inkSoft">
          取り込みはID単位でマージされ、既存データは上書きされません。同じデータを複数回取り込んでも重複しません。
        </p>
      </Section>

      <Section
        title="バックアップを取り込む"
        desc="書き出したJSONファイルを選択すると、このユーザーへマージします。"
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          disabled={importing}
          onChange={(event) => void handleFile(event.target.files?.[0])}
          className="hidden"
        />
        <div className="flex flex-wrap items-center gap-2">
          <SoftButton
            onClick={() => inputRef.current?.click()}
            disabled={importing}
          >
            <UploadIcon className="h-4 w-4" />
            {importing ? '取り込み中…' : 'JSONを選択'}
          </SoftButton>
          <span className="text-[11px] text-inkSoft">
            取り込み先: {userName}
          </span>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-shu/[0.08] px-3 py-2 text-xs text-shu">{error}</p>
        ) : null}

        {result ? (
          <div className="mt-3 rounded-xl border border-matcha/25 bg-matcha/[0.06] p-3 text-xs text-ink">
            <p className="font-semibold">
              取り込み完了
              {result.userName ? `（元ユーザー: ${result.userName}）` : ''}
            </p>
            <p className="mt-1 text-inkSoft">
              語句 {result.counts.customWords} / 長文 {result.counts.longTexts} / 問題{' '}
              {result.counts.generated} / 先読み {result.counts.queue} / 履歴{' '}
              {result.counts.history}
            </p>
            <p className="mt-0.5 text-[10px] text-inkSoft">
              書き出し日時: {new Date(result.exportedAt).toLocaleString('ja-JP')}
            </p>
          </div>
        ) : null}
      </Section>

      <p className="px-1 text-[10px] leading-relaxed text-inkSoft/80">
        ※ データはブラウザのlocalStorageにユーザー別で保存されます。ブラウザのデータ消去や
        別端末への移行の前に、こまめにJSONを書き出してください。
      </p>
    </div>
  );
}
