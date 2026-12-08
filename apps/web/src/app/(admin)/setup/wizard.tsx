'use client';
import Link from 'next/link';
import { useState } from 'react';
import { GRADES } from '@vidya/db/school';
import { api, ApiError } from '@/lib/api';
import { roleLabel, type Role } from '@/lib/types';
import { useT } from '@/lib/i18n/client';
import { gradeLabel } from '../admissions/types';
import { Banner, Button, Card, Field, Input, PageHead } from '@/components/ui';

type Band = 'preprimary' | 'primary' | 'middle' | 'senior';
interface Fees { tuition: Record<Band, number>; admission: number; transport: number; dueDay: number }
export interface SetupData {
  school: { name: string; city: string | null; board: string | null; setupDone: boolean };
  session: { id: string; name: string; startsOn: string; endsOn: string; status: string } | null;
  counts: Record<string, number>;
  fees: Fees | null;
  staff: { id: string; name: string; phone: string; role: Role }[];
}

// i18n-keys
const STEPS: [string, string][] = [
  ['About your school', 'Name, city, board'],
  ['Session and classes', 'Classes and sections'],
  ['Fees', 'Main fees and due date'],
  ['Your team', 'Principal, accountant, teachers'],
  ['Done', 'Bring in students next'],
];

// i18n-keys
const BANDS: [Band, string][] = [['preprimary', 'Nursery–KG'], ['primary', 'Class 1–5'], ['middle', 'Class 6–10'], ['senior', 'Class 11–12']];
/** Stored as English; shown with t(b). */
const BOARDS = ['CBSE', 'State board', 'ICSE'];

const DEFAULT_COUNTS: Record<string, number> = Object.fromEntries(GRADES.map((g) => [g, ['11', '12'].includes(g) ? 0 : 2]));

function thisSessionStart() {
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { startsOn: `${y}-04-01`, endsOn: `${y + 1}-03-31` };
}

export function Wizard({ initial }: { initial: SetupData }) {
  const t = useT();
  const [step, setStep] = useState(0);
  const [school, setSchool] = useState({ name: initial.school.name, city: initial.school.city ?? '', board: initial.school.board ?? 'CBSE' });
  const [dates, setDates] = useState(
    initial.session ? { startsOn: initial.session.startsOn.slice(0, 10), endsOn: initial.session.endsOn.slice(0, 10) } : thisSessionStart(),
  );
  const hasClasses = Object.values(initial.counts).some((n) => n > 0);
  const [counts, setCounts] = useState<Record<string, number>>(hasClasses ? initial.counts : DEFAULT_COUNTS);
  const [fees, setFees] = useState<Fees>(
    initial.fees ?? { tuition: { preprimary: 0, primary: 0, middle: 0, senior: 0 }, admission: 0, transport: 0, dueDay: 10 },
  );
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  // "{total}" is left in place by t() and becomes the bold count.
  const [inAllBefore, inAllAfter] = t('{total} in all. Sections are named A, B, C … Streams for Class 11–12 can be added later.').split('{total}');

  async function saveStep(): Promise<boolean> {
    setError(null);
    setFields({});
    try {
      if (step === 0) await api('/school', { method: 'PATCH', body: { name: school.name, city: school.city || null, board: school.board } });
      if (step === 1) {
        await api('/setup/session', { method: 'PUT', body: dates });
        await api('/setup/classes', { method: 'PUT', body: { counts } });
      }
      // Only save fees when they changed here, so per-class amounts set later in Fee structure are not flattened.
      if (step === 2 && JSON.stringify(fees) !== JSON.stringify(initial.fees)) await api('/setup/fees', { method: 'PUT', body: fees });
      if (step === 3) await api('/setup/finish', { method: 'POST' });
      return true;
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
        setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      } else setError(t('Could not save. Check your internet and try again.'));
      return false;
    }
  }

  async function next() {
    setBusy(true);
    if (await saveStep()) setStep((s) => Math.min(4, s + 1));
    setBusy(false);
  }

  const money = (v: number, set: (n: number) => void, label: string, key: string) => (
    <Field label={label} error={fields[key]} id={`money-${key}`}>
      <div className="flex items-center gap-2">
        <span className="text-muted">₹</span>
        <Input id={`money-${key}`} type="number" min={0} inputMode="numeric" value={v || ''} placeholder="0" onChange={(e) => set(Number(e.target.value))} aria-invalid={!!fields[key]} />
      </div>
    </Field>
  );

  return (
    <>
      <PageHead title={t('Set up your school')} sub={t('About 20 minutes. Each step is saved when you press Next, so you can stop and come back.')} />
      <div className="flex flex-wrap items-start gap-6">
        <ol className="m-0 flex w-[260px] list-none flex-col gap-1 p-0" aria-label={t('Steps')}>
          {STEPS.map(([label, sub], i) => {
            const done = i < step, on = i === step;
            return (
              <li key={label} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${on ? 'bg-brand-soft' : ''}`} aria-current={on ? 'step' : undefined}>
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${
                    done ? 'bg-success text-on-brand' : on ? 'bg-brand text-on-brand' : 'border-2 border-border-strong text-muted'
                  }`}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span className="flex flex-col">
                  <span className="font-semibold">{t(label)}</span>
                  <span className="text-[13px] text-muted">{t(sub)}</span>
                </span>
              </li>
            );
          })}
        </ol>

        <Card className="flex min-w-[320px] flex-1 flex-col gap-5">
          {error && <Banner tone="danger">! {error}</Banner>}

          {step === 0 && (
            <>
              <h2 className="m-0 font-display text-[21px] font-semibold">1. {t('About your school')}</h2>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
                <Field label={t('School name')} error={fields.name}>
                  <Input value={school.name} onChange={(e) => setSchool({ ...school, name: e.target.value })} />
                </Field>
                <Field label={t('City')} error={fields.city}>
                  <Input value={school.city} onChange={(e) => setSchool({ ...school, city: e.target.value })} />
                </Field>
              </div>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 text-[14px] font-semibold">{t('Board')}</legend>
                <div className="flex flex-wrap gap-2">
                  {BOARDS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      aria-pressed={school.board === b}
                      onClick={() => setSchool({ ...school, board: b })}
                      className={`min-h-12 rounded-full px-4 text-[15px] font-semibold ${
                        school.board === b ? 'border-2 border-brand bg-brand-soft text-brand' : 'border border-border-strong bg-raised text-ink'
                      }`}
                    >
                      {school.board === b ? '✓ ' : ''}{t(b)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <p className="m-0 text-[14px] text-muted">{t('School logo, address and UDISE+ code can be added in School details.')}</p>
            </>
          )}

          {step === 1 && (
            <>
              <h2 className="m-0 font-display text-[21px] font-semibold">2. {t('Session and classes')}</h2>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
                <Field label={t('Session starts')} error={fields.startsOn}>
                  <Input type="date" value={dates.startsOn} onChange={(e) => setDates({ ...dates, startsOn: e.target.value })} />
                </Field>
                <Field label={t('Session ends')} error={fields.endsOn}>
                  <Input type="date" value={dates.endsOn} onChange={(e) => setDates({ ...dates, endsOn: e.target.value })} />
                </Field>
              </div>
              <div>
                <p className="m-0 mb-3 font-semibold">{t('How many sections does each class have? Use − and +. Set 0 for classes you do not run.')}</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
                  {GRADES.map((g) => (
                    <div key={g} className="flex min-h-14 items-center gap-2 rounded-md border border-border bg-surface px-3">
                      <span className="flex-1 font-semibold">{gradeLabel(g, t)}</span>
                      <button type="button" aria-label={t('Fewer sections in {cls}', { cls: gradeLabel(g, t) })} onClick={() => setCounts({ ...counts, [g]: Math.max(0, counts[g] - 1) })} className="size-12 rounded-md border border-border-strong bg-raised text-[20px] text-brand">−</button>
                      <span className="w-6 text-center text-[17px] font-bold" aria-live="polite">{counts[g]}</span>
                      <button type="button" aria-label={t('More sections in {cls}', { cls: gradeLabel(g, t) })} onClick={() => setCounts({ ...counts, [g]: Math.min(8, counts[g] + 1) })} className="size-12 rounded-md border border-border-strong bg-raised text-[20px] text-brand">+</button>
                    </div>
                  ))}
                </div>
                <p className="mb-0 text-[14px] text-muted">{inAllBefore}<b className="text-ink">{t('{n} sections', { n: total })}</b>{inAllAfter}</p>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="m-0 font-display text-[21px] font-semibold">3. {t('Fees')}</h2>
              <p className="m-0 text-muted">{t('Start with the main fees. You can set a different amount for each class, and add more heads and concessions, in Fee structure later.')}</p>
              {initial.fees && (
                <Banner tone="info">{t('Fees are already set. If you change a number here, that band’s classes all get the new amount.')}</Banner>
              )}
              <div>
                <p className="m-0 mb-2 font-semibold">{t('Tuition · per month')}</p>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
                  {BANDS.map(([b, label]) => (
                    <div key={b}>{money(fees.tuition[b], (n) => setFees({ ...fees, tuition: { ...fees.tuition, [b]: n } }), t(label), `tuition.${b}`)}</div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
                {money(fees.admission, (n) => setFees({ ...fees, admission: n }), t('Admission · one time, all classes'), 'admission')}
                {money(fees.transport, (n) => setFees({ ...fees, transport: n }), t('Transport · per month, bus users only'), 'transport')}
                <Field label={t('Fee is due on day')} hint={t('Day of each month, 1 to 28')} error={fields.dueDay}>
                  <Input type="number" min={1} max={28} value={fees.dueDay} onChange={(e) => setFees({ ...fees, dueDay: Number(e.target.value) })} />
                </Field>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="m-0 font-display text-[21px] font-semibold">4. {t('Your team')}</h2>
              <p className="m-0 text-muted">{t('These people can log in now. Add the principal, accountant and teachers in Staff & roles.')}</p>
              <ul className="m-0 flex list-none flex-col p-0">
                {initial.staff.map((p) => (
                  <li key={p.id} className="flex min-h-12 items-center gap-3 border-b border-border last:border-0">
                    <span className="flex-1 font-semibold">{p.name}</span>
                    <span className="text-muted">{p.phone}</span>
                    <span className="w-36 text-[14px]">{t(roleLabel[p.role])}</span>
                  </li>
                ))}
              </ul>
              <div><Link href="/settings/staff" className="inline-flex min-h-12 items-center font-semibold">+ {t('Add people in Staff & roles')}</Link></div>
            </>
          )}

          {step === 4 && (
            <div className="flex flex-col items-start gap-4 py-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-[28px] text-success">✓</span>
              <h2 className="m-0 font-display text-[26px] font-semibold">{t('Your school is set up')}</h2>
              <p className="m-0 text-[17px]">{t('{n} sections, fees and your team are ready. Next, bring in your students. Most schools do this from their old Excel sheet.', { n: total })}</p>
              <div className="flex flex-wrap gap-3">
                <Link href="/students/import" className="inline-flex min-h-12 items-center rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:text-on-brand">{t('Import students from Excel')}</Link>
                <Link href="/students/new" className="inline-flex min-h-12 items-center rounded-md border border-border-strong px-5 font-semibold no-underline">{t('Add one student')}</Link>
              </div>
            </div>
          )}

          {step < 4 && (
            <div className="flex items-center gap-3 border-t border-border pt-4">
              {step > 0 && <Button variant="ghost" onClick={() => { setError(null); setStep(step - 1); }}>{t('Back')}</Button>}
              <span className="flex-1 text-[13px] text-muted">{t('You can change all of this later in Settings')}</span>
              <Button onClick={next} disabled={busy}>{busy ? t('Saving…') : step === 3 ? t('Finish setup') : t('Save and next')}</Button>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
