import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSite, telLink, waLink } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Icon, type IconName } from '../_c/icons';
import { PageHero, Wrap } from '../_c/bits';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('Contact') };
}

export default async function ContactPage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  const c = d.content.contact;
  const wa = waLink(c.whatsapp || c.phone, t('Hello, I have a question about {school}.', { school: d.school.name }));
  const rows: { icon: IconName; label: string; value: string; href?: string | null }[] = [];
  if (c.phone) rows.push({ icon: 'phone', label: t('Phone'), value: c.phone, href: telLink(c.phone) });
  if (c.phone2) rows.push({ icon: 'phone', label: t('Other phone'), value: c.phone2, href: telLink(c.phone2) });
  if (wa) rows.push({ icon: 'whatsapp', label: t('WhatsApp'), value: c.whatsapp || c.phone, href: wa });
  if (c.email) rows.push({ icon: 'mail', label: t('Email'), value: c.email, href: `mailto:${c.email}` });
  if (c.timings) rows.push({ icon: 'clock', label: t('Office timings'), value: c.timings });
  const map = c.mapLink || (c.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${d.school.name}, ${c.address}`)}` : null);

  return (
    <>
      <PageHero eyebrow={t('Contact')} title={t('Visit or call us')} sub={t('The office is happy to answer your questions.')} />
      <section className="py-12">
        <Wrap className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="rounded-lg border border-border bg-raised p-2 shadow-card">
            {rows.length === 0 && <p className="m-0 p-4 text-muted">{t('Contact details will be added soon.')}</p>}
            <ul className="m-0 list-none p-0">
              {rows.map((r, i) => {
                const inner = (
                  <>
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand"><Icon name={r.icon} /></span>
                    <span className="min-w-0"><span className="block text-[14px] text-muted">{r.label}</span><span className="block text-[18px] font-semibold break-words">{r.value}</span></span>
                  </>
                );
                return (
                  <li key={i} className="border-b border-border last:border-0">
                    {r.href ? <a href={r.href} target={r.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="flex items-center gap-4 rounded-md p-4 text-ink no-underline hover:bg-brand-soft">{inner}</a>
                      : <div className="flex items-center gap-4 p-4">{inner}</div>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex flex-col gap-4">
            {c.address && (
              <div className="rounded-lg border border-border bg-raised p-6 shadow-card">
                <h2 className="m-0 mb-2 flex items-center gap-2 font-display text-[22px] font-bold"><Icon name="pin" className="text-brand" />{t('Address')}</h2>
                <p className="m-0 text-[17px] whitespace-pre-line">{d.school.name}{'\n'}{c.address}</p>
                {map && <a href={map} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:bg-brand-hover">{t('Open in Google Maps')} <Icon name="arrow" size={18} /></a>}
              </div>
            )}
            <Link href="/apply#enquire" className="flex items-center gap-4 rounded-lg bg-brand-soft p-5 text-ink no-underline">
              <span className="flex size-12 items-center justify-center rounded-full bg-brand text-on-brand"><Icon name="doc" /></span>
              <span className="flex-1"><b className="block">{t('Admission enquiry')}</b><span className="text-[14px] text-muted">{t('Leave your number. We will call you.')}</span></span>
              <Icon name="chev" className="text-brand" />
            </Link>
          </div>
        </Wrap>
      </section>
    </>
  );
}
