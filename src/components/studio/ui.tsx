import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes
} from 'react';

export const inputClass =
  'w-full rounded-xl border border-ink/[0.12] bg-white px-3 py-2 text-sm text-ink outline-none transition placeholder:text-inkSoft/50 focus:border-ai/50 focus:ring-2 focus:ring-ai/[0.15] disabled:bg-washiDeep/40';

export const selectClass = `${inputClass} cursor-pointer appearance-none pr-8`;

export function TextInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${className}`} />;
}

export function TextArea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClass} leading-relaxed ${className}`} />;
}

export function Select({
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${selectClass} ${className}`} />;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function PrimaryButton({ className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-ai px-4 py-2 text-sm font-semibold text-washi transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    />
  );
}

export function SoftButton({ className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-ink/[0.14] bg-white px-3 py-2 text-sm font-semibold text-ink transition hover:border-ai/30 hover:bg-washiDeep/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    />
  );
}

export function MiniButton({ className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1 rounded-lg border border-ink/[0.12] bg-white px-2 py-1 text-[11px] font-medium text-inkSoft transition hover:border-ai/30 hover:text-ink active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    />
  );
}

type Tone = 'ai' | 'matcha' | 'shu' | 'gold' | 'ink';

const TONE: Record<Tone, string> = {
  ai: 'bg-ai/10 text-ai',
  matcha: 'bg-matcha/15 text-matcha',
  shu: 'bg-shu/10 text-shu',
  gold: 'bg-gold/15 text-[#8a6a25]',
  ink: 'bg-ink/[0.07] text-inkSoft'
};

export function Badge({
  tone = 'ink',
  children
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export function Section({
  title,
  desc,
  action,
  children
}: {
  title: string;
  desc?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-ink/[0.09] bg-white/75 p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {desc ? (
            <p className="mt-0.5 text-xs leading-relaxed text-inkSoft">{desc}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  children
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold tracking-[0.12em] text-inkSoft">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[10px] text-inkSoft/80">{hint}</span> : null}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-ink/15 bg-washi/40 px-3 py-6 text-center text-xs leading-relaxed text-inkSoft">
      {children}
    </p>
  );
}
