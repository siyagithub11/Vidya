import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSite } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Icon } from '../_c/icons';
import { Photo } from '../_c/photo';
import { PageHero, Para, SectionHead, Wrap } from '../_c/bits';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('About us') };
}

export default async function AboutPage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  const c = d.content;
  const facts = [
    c.established && { k: t('Established'), v: c.established },
    d.school.board && { k: t('Board'), v: d.school.board },
    d.grades.length > 0 && { k: t('Classes'), v: d.grades.length > 1 ? `${d.grades[0].label} – ${d.grades[d.grades.length - 1].label}` : d.grades[0].label },
    d.school.udise && { k: t('UDISE code'), v: d.school.udise },
  ].filter(Boolean) as { k: string; v: string }[];

  return (
    <>
      <PageHero eyebrow={t('About us')} title={d.school.name} sub={c.tagline} />
      <section className="py-14">
        <Wrap className="grid items-start gap-10 lg:grid-cols-[1.3fr_1fr]">
          <div className="text-[17px] leading-relaxed">
            <h2 className="m-0 mb-4 font-display text-[28px] font-bold">{t('Our story')}</h2>
            <Para text={c.about.story || c.intro} />
          </div>
          <div className="flex flex-col gap-4">
            <Photo id={c.about.image} alt={t('{school} campus', { school: d.school.name })} className="rounded-lg" />
            {facts.length > 0 && (
              <dl className="m-0 grid grid-cols-2 gap-3">
                {facts.map((f) => (
                  <div key={f.k} className="rounded-md border border-border bg-raised p-3">
                    <dt className="text-[13px] text-muted">{f.k}</dt>
                    <dd className="m-0 font-semibold">{f.v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </Wrap>
      </section>

      {(c.about.vision || c.about.mission) && (
        <section className="bg-raised py-14">
          <Wrap className="grid gap-5 md:grid-cols-2">
            {c.about.vision && (
              <div className="rounded-lg bg-brand p-7 text-on-brand" style={{ backgroundImage: 'linear-gradient(135deg, var(--brand), var(--site-deep))' }}>
                <Icon name="star" size={30} />
                <h2 className="m-0 mt-3 mb-2 font-display text-[24px] font-bold">{t('Vision')}</h2>
                <Para text={c.about.vision} className="text-[17px] text-white/90" />
              </div>
            )}
            {c.about.mission && (
              <div className="rounded-lg border border-border bg-surface p-7">
                <Icon name="heart" size={30} className="text-brand" />
                <h2 className="m-0 mt-3 mb-2 font-display text-[24px] font-bold">{t('Mission')}</h2>
                <Para text={c.about.mission} className="text-[17px]" />
              </div>
            )}
          </Wrap>
        </section>
      )}

      {c.principal.message && (
        <section className="py-14">
          <Wrap className="grid items-start gap-8 md:grid-cols-[280px_1fr]">
            <Photo id={c.principal.photo} alt={c.principal.name} icon="quote" ratio="aspect-[4/5]" className="max-w-[280px] rounded-lg" />
            <div>
              <SectionHead eyebrow={c.principal.role || t('Principal')} title={t('Message from the principal')} />
              <div className="text-[17px] leading-relaxed"><Para text={c.principal.message} /></div>
              <p className="mt-4 mb-0 font-semibold">{c.principal.name}</p>
            </div>
          </Wrap>
        </section>
      )}

      {c.facilities.length > 0 && (
        <section id="facilities" className="scroll-mt-24 bg-raised py-14">
          <Wrap>
            <SectionHead eyebrow={t('Campus')} title={t('Facilities')} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {c.facilities.map((f, i) => (
                <article key={i} className="overflow-hidden rounded-lg border border-border bg-surface">
                  <Photo id={f.image} alt={f.title} icon={(['library', 'lab', 'computer', 'sports', 'bus', 'art'] as const)[i % 6]} ratio="aspect-[3/2]" />
                  <div className="p-5"><h3 className="m-0 mb-1 font-display text-[20px] font-bold">{f.title}</h3><p className="m-0 text-[15px] text-muted">{f.text}</p></div>
                </article>
              ))}
            </div>
          </Wrap>
        </section>
      )}

      {c.achievements.length > 0 && (
        <section className="py-14">
          <Wrap>
            <SectionHead eyebrow={t('Proud moments')} title={t('Achievements')} />
            <ol className="m-0 grid list-none gap-0 border-l-2 border-border p-0 pl-6">
              {c.achievements.map((a, i) => (
                <li key={i} className="relative pb-6 last:pb-0">
                  <span aria-hidden="true" className="absolute top-1.5 -left-[31px] size-3 rounded-full bg-accent ring-4 ring-surface" />
                  {a.year && <p className="m-0 text-[13px] font-bold text-accent-ink">{a.year}</p>}
                  <h3 className="m-0 font-display text-[19px] font-bold">{a.title}</h3>
                  {a.text && <p className="m-0 mt-1 text-[15px] text-muted">{a.text}</p>}
                </li>
              ))}
            </ol>
          </Wrap>
        </section>
      )}

      <section className="pb-16">
        <Wrap className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-raised p-6 shadow-card">
          <p className="m-0 font-display text-[22px] font-bold">{t('Want to see the school for yourself?')}</p>
          <Link href="/contact" className="inline-flex min-h-12 items-center gap-2 rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:bg-brand-hover">{t('Plan a visit')} <Icon name="arrow" size={18} /></Link>
        </Wrap>
      </section>
    </>
  );
}
