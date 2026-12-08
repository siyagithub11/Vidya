import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSite, telLink } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { rs } from '@/lib/money';
import { Icon } from '../_c/icons';
import { PageHero, Para, SectionHead, Wrap } from '../_c/bits';
import { EnquiryForm } from './enquiry-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('Admissions') };
}

const FREQ: Record<string, string> = { MONTHLY: 'per month', QUARTERLY: 'per quarter', ANNUAL: 'per year', ONE_TIME: 'one time' }; // i18n-keys

export default async function AdmissionsPage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  const a = d.content.admissions;
  const open = a.open && d.enquiryOpen;
  const tel = telLink(d.content.contact.phone);
  const fees = a.showFees ? d.fees.filter((f) => f.items.length) : [];
  // Columns = every fee name any class has, in first-seen order.
  const heads: { name: string; frequency: string }[] = [];
  for (const f of fees) for (const i of f.items) if (!heads.some((h) => h.name === i.name && h.frequency === i.frequency)) heads.push({ name: i.name, frequency: i.frequency });

  return (
    <>
      <PageHero eyebrow={t('Admissions')} title={open ? t('Admissions open for {session}', { session: a.session || t('the new session') }) : t('Admissions')}
        sub={a.classes ? t('Classes: {classes}', { classes: a.classes }) : undefined} />

      <section className="py-14">
        <Wrap className="grid items-start gap-8 lg:grid-cols-[1fr_1fr]">
          <div>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[14px] font-bold ${open ? 'bg-success-soft text-success' : 'bg-sunken text-muted'}`}>
              <span className={`size-2 rounded-full ${open ? 'bg-success' : 'bg-muted'}`} />{open ? t('Admissions open') : t('Admissions closed for now')}
            </span>
            {a.note && <div className="mt-4 text-[17px] leading-relaxed"><Para text={a.note} /></div>}
            {a.steps.length > 0 && (
              <>
                <h2 className="mt-8 mb-4 font-display text-[24px] font-bold">{t('How to apply')}</h2>
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {a.steps.map((s, i) => (
                    <li key={i} className="flex gap-4 rounded-md border border-border bg-raised p-4">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand font-display font-bold text-on-brand">{i + 1}</span>
                      <span className="pt-1">{s}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
          <div>
            {a.documents.length > 0 && (
              <div className="rounded-lg border border-border bg-raised p-6 shadow-card">
                <h2 className="m-0 mb-4 flex items-center gap-2 font-display text-[22px] font-bold"><Icon name="doc" className="text-brand" />{t('Documents to bring')}</h2>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {a.documents.map((x, i) => <li key={i} className="flex gap-2"><Icon name="check" size={20} className="mt-0.5 shrink-0 text-success" />{x}</li>)}
                </ul>
                <p className="mt-4 mb-0 text-[14px] text-muted">{t('Bring the originals for checking and one photocopy of each.')}</p>
              </div>
            )}
            {tel && (
              <a href={tel} className="mt-4 flex items-center gap-4 rounded-lg bg-brand-soft p-5 text-ink no-underline">
                <span className="flex size-12 items-center justify-center rounded-full bg-brand text-on-brand"><Icon name="phone" /></span>
                <span><span className="block text-[14px] text-muted">{t('Questions? Call the office')}</span><b className="text-[19px]">{d.content.contact.phone}</b></span>
              </a>
            )}
          </div>
        </Wrap>
      </section>

      <section id="enquire" className="scroll-mt-24 bg-raised py-14">
        <Wrap className="max-w-[860px]">
          <SectionHead eyebrow={t('Takes one minute')} title={t('Admission enquiry')} sub={t('Leave your details and the school office will call you back.')} />
          <EnquiryForm grades={d.grades} school={d.school.name} open={open} />
        </Wrap>
      </section>

      {fees.length > 0 && (
        <section id="fees" className="scroll-mt-24 py-14">
          <Wrap>
            <SectionHead eyebrow={a.session || undefined} title={t('Fee structure')} sub={t('Fees set by the school for this session. Ask the office about concessions.')} />
            <div className="overflow-x-auto rounded-lg border border-border bg-raised shadow-card">
              <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
                <thead className="bg-sunken">
                  <tr>
                    <th scope="col" className="sticky left-0 bg-sunken p-3 font-semibold">{t('Class')}</th>
                    {heads.map((h) => <th key={h.name + h.frequency} scope="col" className="p-3 text-right font-semibold">{h.name}<span className="block text-[12px] font-normal text-muted">{t(FREQ[h.frequency] ?? h.frequency)}</span></th>)}
                  </tr>
                </thead>
                <tbody>
                  {fees.map((f) => (
                    <tr key={f.grade} className="border-t border-border">
                      <th scope="row" className="sticky left-0 bg-raised p-3 font-semibold">{t(f.label)}</th>
                      {heads.map((h) => {
                        const it = f.items.find((i) => i.name === h.name && i.frequency === h.frequency);
                        return <td key={h.name + h.frequency} className="p-3 text-right tabular-nums">{it ? rs(it.amountPaise) : '—'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Wrap>
        </section>
      )}
    </>
  );
}
