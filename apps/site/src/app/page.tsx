import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSite, telLink } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Icon } from './_c/icons';
import { Photo } from './_c/photo';
import { fmtDay, Para, SectionHead, Wrap } from './_c/bits';

export default async function HomePage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  const c = d.content;
  const open = c.admissions.open && d.enquiryOpen;
  const tel = telLink(c.contact.phone);
  const notices = [...c.notices].sort((a, b) => Number(b.important) - Number(a.important) || b.date.localeCompare(a.date)).slice(0, 3);
  const place = [d.school.board, d.school.city].filter(Boolean).join(' · ');

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-raised">
        <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-1/2 bg-brand-soft lg:block" style={{ clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 0 100%)' }} />
        <Wrap className="relative grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            {place && <p className="m-0 mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-[14px] font-semibold text-brand"><Icon name="school" size={18} />{place}</p>}
            <h1 className="m-0 font-display text-[36px] leading-[1.1] font-bold text-ink sm:text-[50px]">{c.tagline || d.school.name}</h1>
            <p className="mt-4 mb-0 max-w-[560px] text-[18px] leading-relaxed text-muted">{c.intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/apply#enquire" className="inline-flex min-h-13 items-center gap-2 rounded-md bg-brand px-6 text-[17px] font-semibold text-on-brand no-underline shadow-card hover:bg-brand-hover">
                {open ? t('Apply for admission') : t('Admission enquiry')} <Icon name="arrow" size={20} />
              </Link>
              {tel && <a href={tel} className="inline-flex min-h-13 items-center gap-2 rounded-md border border-border-strong bg-raised px-5 text-[17px] font-semibold text-brand no-underline hover:bg-brand-soft"><Icon name="phone" size={20} />{c.contact.phone}</a>}
            </div>
          </div>
          <div className="relative">
            <Photo id={c.heroImage} alt={t('{school} campus', { school: d.school.name })} priority className="rounded-lg shadow-[0_18px_40px_rgba(0,0,0,.16)]" ratio="aspect-[4/3]" />
            {open && c.admissions.session && (
              <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-lg bg-raised px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,.15)] sm:left-[-20px]">
                <span className="flex size-11 items-center justify-center rounded-full bg-accent text-[var(--on-accent)]"><Icon name="star" size={22} /></span>
                <span><span className="block text-[13px] text-muted">{t('Admissions open')}</span><b className="font-display text-[19px]">{c.admissions.session}</b></span>
              </div>
            )}
          </div>
        </Wrap>
      </section>

      {/* Facts */}
      {c.stats.length > 0 && (
        <section aria-label={t('At a glance')} className="border-y border-border bg-surface">
          <Wrap className="grid grid-cols-2 gap-px py-2 sm:grid-cols-4">
            {c.stats.map((s, i) => (
              <div key={i} className="px-3 py-5 text-center">
                <p className="m-0 font-display text-[26px] leading-tight font-bold text-brand sm:text-[30px]">{s.value}</p>
                <p className="m-0 text-[14px] text-muted">{t(s.label)}</p>
              </div>
            ))}
          </Wrap>
        </section>
      )}

      {/* Notices + quick links */}
      <section className="py-14">
        <Wrap className={`grid gap-6 ${notices.length ? 'lg:grid-cols-[1.6fr_1fr]' : ''}`}>
          {notices.length > 0 && <div className="rounded-lg border border-border bg-raised p-5 shadow-card sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="m-0 flex items-center gap-2 font-display text-[23px] font-bold"><Icon name="bell" className="text-brand" />{t('Latest notices')}</h2>
              <Link href="/notices" className="text-[15px] font-semibold text-brand no-underline hover:underline">{t('All notices')} →</Link>
            </div>
            <ul className="m-0 flex list-none flex-col p-0">
                {notices.map((n) => (
                  <li key={n.id} className="border-b border-border py-3 last:border-0">
                    <Link href={`/notices#${n.id}`} className="group flex gap-4 text-ink no-underline">
                      <span className="flex w-14 shrink-0 flex-col items-center rounded-md bg-brand-soft py-1.5 text-brand">
                        <b className="font-display text-[20px] leading-none">{n.date.slice(8)}</b>
                        <span className="text-[12px] font-semibold uppercase">{fmtDay(n.date, lang).split(' ')[1]}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold group-hover:underline">{n.important && <span className="mr-2 rounded-sm bg-danger-soft px-1.5 py-0.5 text-[12px] font-bold text-danger">{t('Important')}</span>}{n.title}</span>
                        {n.body && <span className="line-clamp-1 block text-[14px] text-muted">{n.body}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </div>}
          <div className={`grid gap-3 sm:grid-cols-2 ${notices.length ? 'lg:grid-cols-1' : 'lg:grid-cols-4'}`}>
            {[
              { href: '/apply', icon: 'doc' as const, title: t('Admissions'), text: open ? t('Classes, documents and how to apply') : t('How admission works') },
              ...(c.admissions.showFees && d.fees.length ? [{ href: '/apply#fees', icon: 'book' as const, title: t('Fee structure'), text: t('Fees for each class this year') }] : []),
              { href: '/contact', icon: 'pin' as const, title: t('Visit us'), text: c.contact.timings || t('Address and timings') },
              { href: '/verify-tc', icon: 'shield' as const, title: t('Verify a TC'), text: t('For schools checking a transfer certificate') },
            ].map((q) => (
              <Link key={q.href} href={q.href} className="group flex items-center gap-4 rounded-lg border border-border bg-raised p-4 text-ink no-underline shadow-card hover:border-brand">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand"><Icon name={q.icon} /></span>
                <span className="min-w-0 flex-1"><b className="block">{q.title}</b><span className="block text-[14px] text-muted">{q.text}</span></span>
                <Icon name="chev" className="text-muted group-hover:text-brand" />
              </Link>
            ))}
          </div>
        </Wrap>
      </section>

      {/* Why us */}
      {c.highlights.length > 0 && (
        <section className="bg-raised py-16">
          <Wrap>
            <SectionHead eyebrow={t('Why parents choose us')} title={t('A school that knows your child')} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {c.highlights.map((h, i) => (
                <div key={i} className="rounded-lg border border-border bg-surface p-6">
                  <span className="mb-4 flex size-12 items-center justify-center rounded-md bg-brand text-on-brand"><Icon name={h.icon} /></span>
                  <h3 className="m-0 mb-2 font-display text-[20px] font-bold">{h.title}</h3>
                  <p className="m-0 text-[15px] text-muted">{h.text}</p>
                </div>
              ))}
            </div>
          </Wrap>
        </section>
      )}

      {/* Principal */}
      {c.principal.message && (
        <section className="py-16">
          <Wrap className="grid items-center gap-8 md:grid-cols-[320px_1fr]">
            <Photo id={c.principal.photo} alt={c.principal.name} icon="quote" ratio="aspect-[4/5]" className="max-w-[320px] rounded-lg" />
            <figure className="m-0">
              <Icon name="quote" size={40} className="text-accent" />
              <blockquote className="m-0 mt-2 font-display text-[22px] leading-snug font-semibold sm:text-[26px]">{c.principal.message}</blockquote>
              <figcaption className="mt-4 text-[16px]"><b>{c.principal.name}</b>{c.principal.role && <span className="text-muted"> · {c.principal.role}</span>}</figcaption>
            </figure>
          </Wrap>
        </section>
      )}

      {/* Facilities */}
      {c.facilities.length > 0 && (
        <section className="bg-raised py-16">
          <Wrap>
            <SectionHead eyebrow={t('Campus')} title={t('Facilities')} action={{ href: '/about#facilities', label: t('More about the school') }} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {c.facilities.slice(0, 4).map((f, i) => (
                <article key={i} className="overflow-hidden rounded-lg border border-border bg-surface">
                  <Photo id={f.image} alt={f.title} icon={(['library', 'lab', 'book', 'sports'] as const)[i % 4]} ratio="aspect-[3/2]" />
                  <div className="p-4"><h3 className="m-0 mb-1 font-display text-[19px] font-bold">{f.title}</h3><p className="m-0 text-[15px] text-muted">{f.text}</p></div>
                </article>
              ))}
            </div>
          </Wrap>
        </section>
      )}

      {/* Achievements */}
      {c.achievements.length > 0 && (
        <section className="py-16">
          <Wrap>
            <SectionHead eyebrow={t('Proud moments')} title={t('Achievements')} />
            <div className="grid gap-4 md:grid-cols-3">
              {c.achievements.slice(0, 6).map((a, i) => (
                <div key={i} className="rounded-lg border-l-4 border-accent bg-raised p-5 shadow-card">
                  {a.year && <p className="m-0 text-[13px] font-bold text-accent-ink">{a.year}</p>}
                  <h3 className="m-0 mt-1 mb-1 font-display text-[19px] font-bold">{a.title}</h3>
                  {a.text && <p className="m-0 text-[15px] text-muted">{a.text}</p>}
                </div>
              ))}
            </div>
          </Wrap>
        </section>
      )}

      {/* Gallery */}
      {c.gallery.length > 0 && (
        <section className="py-16">
          <Wrap>
            <SectionHead eyebrow={t('Life at school')} title={t('Gallery')} action={{ href: '/gallery', label: t('See all photos') }} />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {c.gallery.slice(0, 5).map((g, i) => (
                <Link key={i} href={`/gallery#p${i}`} className={`overflow-hidden rounded-lg ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
                  <Photo id={g.image} alt={g.caption || t('School photo')} ratio="aspect-square" className="transition-transform duration-300 hover:scale-105" />
                </Link>
              ))}
            </div>
          </Wrap>
        </section>
      )}

      {/* Closing call */}
      <section className="pb-16">
        <Wrap>
          <div className="relative overflow-hidden rounded-lg bg-brand p-8 text-on-brand sm:p-12" style={{ backgroundImage: 'radial-gradient(circle at 90% 0%, rgba(255,255,255,.14), transparent 45%), linear-gradient(135deg, var(--brand), var(--site-deep))' }}>
            <h2 className="m-0 font-display text-[28px] font-bold sm:text-[36px]">{open ? t('Admissions are open for {session}', { session: c.admissions.session || t('the new session') }) : t('Come and see the school')}</h2>
            <Para text={c.admissions.note || t('Visit us any working day. We will be happy to show you around.')} className="mt-3 max-w-[640px] text-[17px] text-white/85" />
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/apply#enquire" className="inline-flex min-h-13 items-center gap-2 rounded-md bg-accent px-6 text-[17px] font-semibold text-[var(--on-accent)] no-underline hover:brightness-95">{t('Send an enquiry')} <Icon name="arrow" size={20} /></Link>
              <Link href="/contact" className="inline-flex min-h-13 items-center rounded-md border border-white/50 px-6 text-[17px] font-semibold text-white no-underline hover:bg-white/10">{t('Address and timings')}</Link>
            </div>
          </div>
        </Wrap>
      </section>
    </>
  );
}
