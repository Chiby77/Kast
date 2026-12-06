import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Loader2, X, Lock, Check } from 'lucide-react';
import { Link } from '../lib/router';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

export const money = (n: number | null | undefined, compact = false) => {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (compact && Math.abs(n) >= 10_000) return '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  return (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
};

type Variant = 'primary' | 'gold' | 'ghost' | 'light' | 'outline' | 'quiet' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-cream hover:bg-ink-2 shadow-[0_1px_0_rgb(255_255_255/0.08)_inset]',
  gold: 'bg-gold text-ink hover:brightness-105',
  ghost: 'text-ink hover:bg-sand',
  light: 'border border-white/25 text-cream hover:bg-white/10',
  outline: 'border border-line bg-white text-ink hover:border-ink/30',
  quiet: 'bg-sand text-ink hover:bg-line',
  danger: 'bg-rust text-white hover:brightness-110',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  to,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode; to?: string }) {
  const cls = cx(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all disabled:opacity-50 whitespace-nowrap',
    size === 'sm' ? 'h-9 px-4 text-[13px]' : size === 'lg' ? 'h-13 px-7 text-[15px]' : 'h-11 px-5 text-sm',
    variants[variant],
    className
  );
  const inner = (
    <>
      {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
      {!loading && icon}
    </>
  );
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return (
    <button className={cls} disabled={loading || rest.disabled} {...rest}>
      {inner}
    </button>
  );
}

export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: any } & Record<string, any>) {
  return (
    <As className={cx('rounded-2xl border border-line shadow-card', /(^|\s)bg-/.test(className ?? '') ? '' : 'bg-white', className)} {...rest}>
      {children}
    </As>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('kicker text-emerald', className)}>{children}</p>;
}

export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink">{label}</span>
      {children}
      {hint && !error ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-rust">{error}</span> : null}
    </label>
  );
}

const inputCls = 'h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/60 transition focus:border-emerald focus:outline-none focus:ring-4 focus:ring-emerald/10';

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function MoneyInput({ value, onChange, ...rest }: { value: number | null; onChange: (n: number | null) => void; allowEmpty?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value === null ? '' : Math.round(value).toLocaleString('en-US'));
  useEffect(() => {
    const parsed = Number(text.replace(/[^0-9.]/g, ''));
    if (value === null ? text !== '' : parsed !== Math.round(value)) setText(value === null ? '' : Math.round(value).toLocaleString('en-US'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">$</span>
      <input
        inputMode="numeric"
        {...rest}
        className={cx(inputCls, 'num pl-7', rest.className)}
        value={text}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^0-9]/g, '');
          setText(raw ? Number(raw).toLocaleString('en-US') : '');
          onChange(raw ? Number(raw) : rest.allowEmpty ? null : 0);
        }}
      />
    </div>
  );
}

export function Select({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cx(inputCls, 'appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23122620%22%20stroke-width%3D%222.5%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22/%3E%3C/svg%3E")] bg-[position:right_14px_center] bg-no-repeat pr-9', props.className)}>
      {children}
    </select>
  );
}

export function Slider({ value, onChange, min = 0, max = 100, step = 1, color = '#2e6f56', label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; color?: string; label?: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      aria-label={label}
      className="slider"
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ ['--pct' as any]: `${pct}%`, ['--track-fill' as any]: color }}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Toggle<T extends string>({ options, value, onChange, className }: { options: Array<{ value: T; label: ReactNode }>; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx('inline-flex rounded-full border border-line bg-white p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('h-9 rounded-full px-4 text-[13px] font-semibold transition', o.value === value ? 'bg-ink text-cream shadow-sm' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx('rounded-full border px-3.5 py-2 text-[13px] font-medium transition', selected ? 'border-ink bg-ink text-cream' : 'border-line bg-white text-ink hover:border-ink/30')}>
      {selected ? <Check className="-ml-0.5 mr-1 inline size-3.5" /> : null}
      {children}
    </button>
  );
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'gold' | 'ink'; children: ReactNode; className?: string }) {
  const tones = { neutral: 'bg-sand text-ink', good: 'bg-sage text-emerald', warn: 'bg-gold-soft text-[#8a5c0b]', bad: 'bg-rust-soft text-rust', gold: 'bg-gold text-ink', ink: 'bg-ink text-cream' };
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase', tones[tone], className)}>{children}</span>;
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cx('num mt-1 text-2xl font-semibold tracking-tight', tone === 'good' ? 'text-emerald' : tone === 'warn' ? 'text-[#8a5c0b]' : 'text-ink')}>{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted">{sub}</p> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-muted" role="status">
      <Loader2 className="size-5 animate-spin" /> {label}…
    </div>
  );
}

export function Notice({ tone = 'neutral', children, action }: { tone?: 'neutral' | 'good' | 'warn' | 'bad'; children: ReactNode; action?: ReactNode }) {
  const tones = { neutral: 'border-line bg-white', good: 'border-emerald/20 bg-sage', warn: 'border-gold/30 bg-gold-soft/60', bad: 'border-rust/25 bg-rust-soft/70' };
  return (
    <div className={cx('flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center sm:justify-between', tones[tone])}>
      <div className="leading-relaxed">{children}</div>
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', on);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cx('animate-rise max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-cream shadow-lift sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-cream/95 px-6 py-4 backdrop-blur">
          <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-muted hover:bg-sand hover:text-ink">
            <X className="size-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

let toastSetter: ((t: { msg: string; tone: 'good' | 'bad' } | null) => void) | null = null;
export const toast = (msg: string, tone: 'good' | 'bad' = 'good') => toastSetter?.({ msg, tone });

export function Toaster() {
  const [t, setT] = useState<{ msg: string; tone: 'good' | 'bad' } | null>(null);
  useEffect(() => {
    toastSetter = setT;
    return () => {
      toastSetter = null;
    };
  }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => setT(null), 4200);
    return () => clearTimeout(h);
  }, [t]);
  if (!t) return null;
  return (
    <div role="status" className={cx('animate-rise fixed bottom-5 left-1/2 z-[60] max-w-[92vw] -translate-x-1/2 rounded-full px-5 py-3 text-sm font-medium shadow-lift', t.tone === 'good' ? 'bg-ink text-cream' : 'bg-rust text-white')}>
      {t.msg}
    </div>
  );
}

export function Locked({ title, body, cta, onCta }: { title: string; body: string; cta?: string; onCta?: () => void }) {
  return (
    <Card className="flex flex-col items-start gap-4 p-8">
      <span className="grid size-11 place-items-center rounded-full bg-sand">
        <Lock className="size-5 text-muted" />
      </span>
      <div>
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{body}</p>
      </div>
      {cta ? <Button onClick={onCta}>{cta}</Button> : null}
    </Card>
  );
}

export function SectionTitle({ eyebrow, title, sub, action }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? <Eyebrow className="mb-2">{eyebrow}</Eyebrow> : null}
        <h1 className="text-3xl font-semibold sm:text-[34px]">{title}</h1>
        {sub ? <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}
