import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './icons';

export const Wrap = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`mx-auto max-w-[1200px] px-4 sm:px-6 ${className}`}>{children}</div>;

export function SectionHead({ eyebrow, title, sub, action }: { eyebrow?: string; title: string; sub?: string; action?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-[680px]">
        {eyebrow && <p className="m-0 mb-1 text-[13px] font-bold tracking-[.08em] text-brand uppercase">{eyebrow}</p>}
        <h2 className="m-0 font-display text-[28px] leading-tight font-bold sm:text-[34px]">{title}</h2>
        {sub && <p className="mt-2 mb-0 text-[17px] text-muted">{sub}</p>}
      </div>
      {action && <Link href={action.href} className="inline-flex min-h-12 items-center gap-1 font-semibold text-brand no-underline hover:underline">{action.label} <Icon name="arrow" size={18} /></Link>}
    </div>
  );
}

export function PageHero({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <section className="relative overflow-hidden bg-brand text-on-brand" style={{ backgroundImage: 'radial-gradient(circle at 85% 10%, rgba(255,255,255,.12), transparent 40%), linear-gradient(135deg, var(--brand), var(--site-deep))' }}>
      <Wrap className="py-12 sm:py-16">
        {eyebrow && <p className="m-0 mb-2 text-[13px] font-bold tracking-[.08em] text-white/75 uppercase">{eyebrow}</p>}
        <h1 className="m-0 font-display text-[34px] leading-tight font-bold sm:text-[44px]">{title}</h1>
        {sub && <p className="mt-3 mb-0 max-w-[720px] text-[18px] text-white/85">{sub}</p>}
      </Wrap>
    </section>
  );
}

/** Text the school typed: keep its line breaks. */
export const Para = ({ text, className = '' }: { text: string; className?: string }) => (
  <>{text.split(/\n{2,}/).map((p, i) => <p key={i} className={`m-0 mb-4 whitespace-pre-line last:mb-0 ${className}`}>{p}</p>)}</>
);

export function fmtDay(iso: string, lang: string) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
