'use client';
import Link from 'next/link';
import { NAV } from './nav';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { LangSwitch } from '@/components/lang-switch';
import { Icon } from './icons';

export function Header({ name, place, logo, ribbon }: { name: string; place: string; logo: string | null; ribbon: string | null }) {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open]);
  const on = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  const initials = name.split(/\s+/).filter((w) => /^[A-Za-zऀ-ॿ]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-raised/95 backdrop-blur supports-[backdrop-filter]:bg-raised/85">
      {ribbon && (
        <Link href="/apply" className="block bg-accent px-4 py-2 text-center text-[14px] font-semibold text-[var(--on-accent)] no-underline hover:underline">
          {ribbon} <span aria-hidden="true">→</span>
        </Link>
      )}
      <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3 text-ink no-underline">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/site/img/${logo}`} alt="" className="size-12 shrink-0 rounded-md object-contain" />
          ) : (
            <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md bg-brand font-display text-[20px] font-bold text-on-brand">{initials || 'S'}</span>
          )}
          <span className="min-w-0">
            <span className="block truncate font-display text-[19px] font-bold leading-tight sm:text-[21px]">{name}</span>
            {place && <span className="block truncate text-[13px] text-muted">{place}</span>}
          </span>
        </Link>
        <nav aria-label={t('Main')} className="ml-auto hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={on(n.href) ? 'page' : undefined}
              className={`rounded-md px-3 py-2 text-[15px] font-semibold no-underline ${on(n.href) ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-sunken'}`}>
              {t(n.label)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-2">
          <span className="hidden sm:block"><LangSwitch /></span>
          <Link href="/apply#enquire" className="hidden min-h-12 items-center rounded-md bg-brand px-4 text-[15px] font-semibold text-on-brand no-underline hover:bg-brand-hover md:inline-flex">{t('Admission enquiry')}</Link>
          <button type="button" className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-md border border-border-strong text-brand lg:hidden" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen((x) => !x)}>
            <Icon name={open ? 'close' : 'menu'} />
            <span className="sr-only">{open ? t('Close menu') : t('Menu')}</span>
          </button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label={t('Main')} className="border-t border-border bg-raised px-4 pb-4 pt-2 lg:hidden">
          <ul className="m-0 flex list-none flex-col p-0">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={on(n.href) ? 'page' : undefined} className={`flex min-h-12 items-center justify-between rounded-md px-3 text-[17px] font-semibold no-underline ${on(n.href) ? 'bg-brand-soft text-brand' : 'text-ink'}`}>
                  {t(n.label)} <Icon name="chev" size={20} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <Link href="/apply#enquire" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-md bg-brand px-4 font-semibold text-on-brand no-underline">{t('Admission enquiry')}</Link>
            <LangSwitch />
          </div>
        </nav>
      )}
    </header>
  );
}
