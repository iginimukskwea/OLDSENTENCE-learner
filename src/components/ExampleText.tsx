import { useMemo } from 'react';

type Part = { text: string; target: boolean };

const TARGET_RE = /<u data-target="true">([\s\S]*?)<\/u>/g;

function parseExample(html: string): Part[] {
  const parts: Part[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TARGET_RE.lastIndex = 0;

  while ((match = TARGET_RE.exec(html)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: html.slice(lastIndex, match.index), target: false });
    }
    parts.push({ text: match[1], target: true });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < html.length) {
    parts.push({ text: html.slice(lastIndex), target: false });
  }
  return parts.length > 0 ? parts : [{ text: html, target: false }];
}

type Props = {
  html: string;
  className?: string;
  size?: 'lg' | 'md' | 'sm';
};

const SIZE: Record<NonNullable<Props['size']>, string> = {
  lg: 'text-[1.55rem] leading-[2.5]',
  md: 'text-xl leading-[2.3]',
  sm: 'text-base leading-[2.1]'
};

export function ExampleText({ html, className = '', size = 'lg' }: Props) {
  const parts = useMemo(() => parseExample(html), [html]);
  return (
    <p
      className={`font-mincho text-ink ${SIZE[size]} ${className}`}
      style={{ writingMode: 'horizontal-tb' }}
    >
      {parts.map((part, index) =>
        part.target ? (
          <span key={index} className="target">
            {part.text}
          </span>
        ) : (
          <span key={index}>{part.text}</span>
        )
      )}
    </p>
  );
}
