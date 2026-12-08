import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSite } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Icon } from '../_c/icons';
import { fmtDay, PageHero, Para, Wrap } from '../_c/bits';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('Notices') };
}

export default async function NoticesPage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  const list = [...d.content.notices].sort((a, b) => Number(b.important) - Number(a.important) || b.date.localeCompare(a.date));
  return (
    <>
      <PageHero eyebrow={t('Notice board')} title={t('Notices')} sub={t('Holidays, exams, meetings and other news from the school.')} />
      <section className="py-12">
        <Wrap className="max-w-[860px]">
          {list.length === 0 ? (
            <div className="rounded-lg border border-border bg-raised p-10 text-center">
              <Icon name="bell" size={36} className="mx-auto text-muted" />
              <p className="m-0 mt-2 text-muted">{t('No notices right now.')}</p>
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {list.map((n, i) => (
                <li key={n.id} id={n.id} className="scroll-mt-28">
                  <details open={i === 0 || undefined} className={`group rounded-lg border bg-raised shadow-card ${n.important ? 'border-danger/50' : 'border-border'}`}>
                    <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                      <span className="flex w-16 shrink-0 flex-col items-center rounded-md bg-brand-soft py-1.5 text-brand">
                        <b className="font-display text-[22px] leading-none">{n.date.slice(8)}</b>
                        <span className="text-[12px] font-semibold uppercase">{fmtDay(n.date, lang).split(' ').slice(1).join(' ')}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        {n.important && <span className="mb-1 inline-block rounded-sm bg-danger-soft px-1.5 py-0.5 text-[12px] font-bold text-danger">{t('Important')}</span>}
                        <span className="block text-[17px] font-semibold">{n.title}</span>
                      </span>
                      {n.body && <Icon name="chev" className="shrink-0 rotate-90 text-muted transition-transform group-open:-rotate-90" />}
                    </summary>
                    {n.body && <div className="border-t border-border px-4 py-4 text-[16px] leading-relaxed sm:pl-24"><Para text={n.body} /></div>}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Wrap>
      </section>
    </>
  );
}
