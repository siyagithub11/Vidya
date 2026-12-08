// Base parts from the design system. Rules: token colours only, 48px tap targets,
// text 13px or larger, one primary button per screen.
import { cloneElement, isValidElement, useId } from 'react';
import { makeT, type T } from '@/lib/i18n/core';
import type { ButtonHTMLAttributes, ComponentProps, ReactElement, ReactNode, SelectHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-hover',
  secondary: 'bg-raised text-brand border border-border-strong hover:bg-brand-soft',
  ghost: 'bg-transparent text-brand hover:bg-brand-soft',
  danger: 'bg-raised text-danger border border-danger hover:bg-danger-soft',
};

export function Button({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...p}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-[15px] font-semibold disabled:opacity-60 ${variants[variant]} ${className}`}
    />
  );
}

// The label points at the control with htmlFor (not by wrapping it), so a <select>'s
// name is just the label, not the label plus the chosen option. Hint and error are
// tied to the control with aria-describedby. If the control sits inside a wrapper
// (e.g. a ₹ prefix), pass the same `id` to Field and to the control.
export function Field({ label, hint, error, id, children }: { label: string; hint?: string; error?: string; id?: string; children: ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  const noteId = `${fid}-note`;
  const note = error || hint ? noteId : undefined;
  let control = children;
  // Components (Input, Select) and native controls get the id; a plain wrapper <div> does not.
  if (isValidElement(children) && (typeof children.type !== 'string' || ['input', 'select', 'textarea'].includes(children.type))) {
    const el = children as ReactElement<Record<string, unknown>>;
    control = cloneElement(el, {
      id: (el.props.id as string | undefined) ?? fid,
      'aria-describedby': [el.props['aria-describedby'], note].filter(Boolean).join(' ') || undefined,
    });
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fid} className="text-[14px] font-semibold">{label}</label>
      {control}
      {error ? (
        <span id={noteId} className="text-[13px] font-semibold text-danger" role="alert">! {error}</span>
      ) : hint ? (
        <span id={noteId} className="text-[13px] text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

const inputCls =
  'min-h-12 w-full rounded-md border border-border-strong bg-raised px-3 text-[16px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft aria-[invalid=true]:border-danger';

export function Input(p: ComponentProps<'input'>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${inputCls} ${p.className ?? ''}`} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-border bg-raised p-5 shadow-card ${className}`}>{children}</section>;
}

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';
const tones: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-sunken text-muted',
  brand: 'bg-brand-soft text-brand',
};
/** Status chip. Always pass a word, never colour alone (design rule: icon/sign + word). */
export function Chip({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[13px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-4">
      <div className="flex-1">
        <h1 className="m-0 font-display text-[26px] leading-[34px] font-semibold">{title}</h1>
        {sub && <p className="m-0 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode }) {
  const t = { info: 'bg-info-soft', warning: 'bg-warning-soft', danger: 'bg-danger-soft', success: 'bg-success-soft' }[tone];
  return <div className={`rounded-md px-4 py-3 text-[15px] ${t}`}>{children}</div>;
}

/** Shown on pages that need the setup wizard done first. */
// `what` is already translated by the caller, e.g. t('add students').
export function NeedsSetup({ what, t = makeT('en') }: { what: string; t?: T }) {
  return (
    <Card>
      <p className="m-0">{t('Before you can {what}, add this year’s session and classes.', { what })}</p>
      <p className="mb-0"><a href="/setup" className="inline-flex min-h-12 items-center font-semibold">{t('Open the setup wizard →')}</a></p>
    </Card>
  );
}
