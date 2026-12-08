import Link from 'next/link';
import type { T } from '@/lib/i18n/core';
import { telLink, waLink } from '@/lib/site';
import { Icon } from './icons';

/** Phones: Call · WhatsApp · Enquire, always at the bottom of the screen. */
export function ActionBar({ phone, whatsapp, school, t }: { phone: string; whatsapp: string; school: string; t: T }) {
  const tel = telLink(phone);
  const wa = waLink(whatsapp, t('Hello, I want to know about admission at {school}.', { school }));
  const cell = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-semibold no-underline';
  return (
    <nav aria-label={t('Contact the school')} className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-raised shadow-[0_-4px_16px_rgba(0,0,0,.08)] md:hidden">
      {tel && <a href={tel} className={`${cell} text-brand`}><Icon name="phone" size={22} />{t('Call')}</a>}
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${cell} text-[#1E7A46]`}><Icon name="whatsapp" size={22} />WhatsApp</a>}
      <Link href="/apply#enquire" className={`${cell} bg-brand text-on-brand`}><Icon name="doc" size={22} />{t('Enquire')}</Link>
    </nav>
  );
}
