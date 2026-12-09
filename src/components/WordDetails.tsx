import type { DictEntry, Mode } from '../types';

type Props = {
  entry: DictEntry;
  mode: Mode;
  dense?: boolean;
};

function Block({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="mb-1 text-[11px] font-semibold tracking-[0.16em] text-inkSoft">
        {label}
      </dt>
      <dd className="text-[15px] leading-relaxed text-ink">{value}</dd>
    </div>
  );
}

export function WordDetails({ entry, mode, dense = false }: Props) {
  return (
    <dl className={dense ? 'space-y-3' : 'space-y-4'}>
      <div>
        <dt className="mb-1.5 text-[11px] font-semibold tracking-[0.16em] text-inkSoft">
          意味
        </dt>
        <dd className="flex flex-wrap gap-1.5">
          {entry.meanings.map((meaning) => (
            <span
              key={meaning}
              className="rounded-md bg-washiDeep/80 px-2 py-0.5 text-sm text-ink"
            >
              {meaning}
            </span>
          ))}
        </dd>
      </div>

      {mode === 'grammar' && entry.connection ? (
        <Block label="接続" value={entry.connection} />
      ) : null}
      {mode === 'grammar' && entry.conjugationType ? (
        <Block label="活用型" value={entry.conjugationType} />
      ) : null}
      {mode === 'vocab' ? <Block label="品詞" value={entry.partOfSpeech} /> : null}

      <Block label="解説" value={entry.note} />
      <Block label="現代語訳" value={entry.translation} />
    </dl>
  );
}
