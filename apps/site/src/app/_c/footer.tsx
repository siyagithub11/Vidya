import Link from 'next/link';
import type { SiteData } from '@/lib/site';
import { staffUrl, telLink } from '@/lib/site';
import type { T } from '@/lib/i18n/core';
import { NAV } from './nav';
import { Icon } from './icons';

export function Footer({ d, t }: { d: SiteData; t: T }) {
  const c = d.content.contact;
  const s = d.content.social;
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto bg-[var(--site-deep)] pb-24 text-white/85 md:pb-0">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="m-0 font-display text-[22px] font-bold text-white">{d.school.name}</p>
          {d.content.tagline && <p className="mt-1 mb-4 text-[15px]">{d.content.tagline}</p>}
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px]">
            {c.address && <li className="flex gap-2"><Icon name="pin" size={20} className="mt-0.5" /><span>{c.address}</span></li>}
            {c.phone && <li className="flex gap-2"><Icon name="phone" size={20} className="mt-0.5" /><a className="text-white" href={telLink(c.phone) ?? undefined}>{c.phone}</a>{c.phone2 && <>, <a className="text-white" href={telLink(c.phone2) ?? undefined}>{c.phone2}</a></>}</li>}
            {c.email && <li className="flex gap-2"><Icon name="mail" size={20} className="mt-0.5" /><a className="break-all text-white" href={`mailto:${c.email}`}>{c.email}</a></li>}
            {c.timings && <li className="flex gap-2"><Icon name="clock" size={20} className="mt-0.5" /><span>{c.timings}</span></li>}
          </ul>
        </div>
        <nav aria-label={t('Footer')}>
          <p className="m-0 mb-3 text-[13px] font-semibold tracking-wide text-white/60 uppercase">{t('Pages')}</p>
          <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2 p-0 text-[15px] md:grid-cols-1">
            {NAV.map((n) => <li key={n.href}><Link className="text-white no-underline hover:underline" href={n.href}>{t(n.label)}</Link></li>)}
          </ul>
        </nav>
        <div>
          <p className="m-0 mb-3 text-[13px] font-semibold tracking-wide text-white/60 uppercase">{t('For parents and schools')}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px]">
            <li><Link className="text-white no-underline hover:underline" href="/apply#enquire">{t('Admission enquiry')}</Link></li>
            {d.content.admissions.showFees && d.fees.length > 0 && <li><Link className="text-white no-underline hover:underline" href="/apply#fees">{t('Fee structure')}</Link></li>}
            <li><Link className="text-white no-underline hover:underline" href="/verify-tc">{t('Verify a TC')}</Link></li>
            {d.school.udise && <li className="text-white/70">UDISE+ {d.school.udise}</li>}
          </ul>
          {(s.facebook || s.instagram || s.youtube) && (
            <p className="mt-4 mb-0 flex gap-4 text-[15px]">
              {s.facebook && <a className="text-white" href={s.facebook} rel="noopener noreferrer" target="_blank">Facebook</a>}
              {s.instagram && <a className="text-white" href={s.instagram} rel="noopener noreferrer" target="_blank">Instagram</a>}
              {s.youtube && <a className="text-white" href={s.youtube} rel="noopener noreferrer" target="_blank">YouTube</a>}
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-[13px] text-white/65 sm:px-6">
          <span>© {year} {d.school.name}</span>
          <span className="flex gap-4">
            <a className="text-white/80 no-underline hover:underline" href={staffUrl()}>{t('Staff login')}</a>
            <span>{t('Made with Vidya')}</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
