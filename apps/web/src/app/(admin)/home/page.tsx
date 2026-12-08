import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import { locale, rs } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT, type Lang, type T, type Vars } from '@/lib/i18n/core';
import type { Me } from '@/lib/types';
import { Banner, Card, Chip, PageHead } from '@/components/ui';
import { DayBars } from '@/components/day-bars';

interface Dash {
  setupDone: boolean;
  session: { name: string; status: string } | null;
  students: { active: number; joinedThisMonth: number; dobMissing: number };
  classes: number;
  staff: number;
  fees: null | {
    collectedTodayPaise: number; receiptsToday: number; overduePaise: number; overdueStudents: number;
    month: string; monthBilledPaise: number; monthPaidPct: number | null; billedThrough: string | null;
    last7: { day: string; paise: number; receipts: number }[];
  };
  admissions: null | { enquiry: number; visit: number; form: number; admitted: number; open: number; stale: number; visitsToday: number };
  attention: { tone: 'danger' | 'warning' | 'info'; text: string; vars?: Vars; href: string; action: string }[];
  activity: { id: string; summary: string; at: string }[];
  attendance: null | {
    closed: string | null; canTake: boolean; inProgress: boolean;
    classes: number; marked: number; toMark: number; present: number; total: number; pct: number | null;
    mine?: { id: string; name: string; students: number; day: { present: number; absent: number } | null }[];
  };
}

const greet = (t: T) => {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  return h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening');
};
const today = (lang: Lang) => new Date().toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
const when = (d: string, lang: Lang) => new Date(d).toLocaleString(locale(lang), { day: 'numeric', month: lang === 'hi' ? 'long' : 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const sign = { danger: '!', warning: '!', info: 'i' } as const;

function Kpi({ label, value, note, href, tone }: { label: string; value: string; note: React.ReactNode; href?: string; tone?: string }) {
  const body = (
    <>
      <span className="text-[14px] text-muted">{label}</span>
      <span className={`text-[22px] leading-7 font-bold tabular-nums sm:text-[28px] sm:leading-8 ${tone ?? ''}`}>{value}</span>
      <span className="text-[14px]">{note}</span>
    </>
  );
  return href ? (
    <Link href={href} className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-raised p-4 sm:p-5 text-ink no-underline shadow-card hover:border-brand">{body}</Link>
  ) : (
    <section className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-raised p-4 shadow-card sm:p-5">{body}</section>
  );
}

type Att = NonNullable<Dash['attendance']>;

function attNote(a: Att, t: T) {
  if (a.closed) return <Chip>{t('School closed: {why}', { why: t(a.closed) })}</Chip>;
  if (!a.classes) return <span className="text-muted">{t('No students yet')}</span>;
  if (a.inProgress) return <Chip tone="info">{t('Attendance in progress · {done} of {all} classes', { done: a.marked, all: a.classes })}</Chip>;
  if (a.toMark) return <Chip tone="warning">! {t(a.toMark === 1 ? '{n} class not marked' : '{n} classes not marked', { n: a.toMark })}</Chip>;
  return <Chip tone="success">✓ {t('All {n} classes marked', { n: a.classes })}</Chip>;
}

/** Teacher home: one card per class they teach, like "Teacher Today" in the design. */
function TeacherToday({ att, t }: { att: Dash['attendance']; t: T }) {
  if (!att) return null;
  if (!att.mine?.length) {
    return <Card><p className="m-0">{t('You are not a class teacher yet. Ask the office to set your class in Attendance → Class teachers.')}</p></Card>;
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
      {att.mine.map((c) => (
        <Card key={c.id} className="flex flex-col gap-3">
          <h2 className="m-0 text-[19px] font-bold">{t('Attendance · {cls}', { cls: c.name })}</h2>
          {att.closed ? (
            <p className="m-0">{t('School closed today: {why}.', { why: t(att.closed) })}</p>
          ) : c.day ? (
            <Banner tone="success"><b>✓ {t('Done')}</b> · {t('{p} present, {a} absent', { p: c.day.present, a: c.day.absent })}</Banner>
          ) : (
            <p className="m-0"><Chip tone="warning">◷ {t('Not taken')}</Chip> {t('Take it by 10:00 AM.')}</p>
          )}
          {!att.closed && c.students > 0 && (
            <LinkButton href={`/attendance/${c.id}`} variant={c.day ? 'secondary' : 'primary'}>{c.day ? t('See or change') : t('Take attendance')}</LinkButton>
          )}
        </Card>
      ))}
    </div>
  );
}

export default async function Home() {
  const [me, d, lang] = await Promise.all([serverApi<Me>('/auth/me'), serverApi<Dash>('/dashboard'), getLang()]);
  const t = makeT(lang);
  const nf = new Intl.NumberFormat('en-IN');
  const first = me.user.name.split(' ')[0];
  const canAdmit = me.user.role === 'OWNER' || me.user.role === 'ADMIN';

  if (!d.fees || !d.admissions) {
    // Teachers, or a school with no session yet.
    return (
      <>
        <PageHead title={`${greet(t)}, ${first} ji`} sub={`${me.school.name} · ${today(lang)}`} />
        {!d.session && canAdmit && <Banner tone="warning"><b>! {t('School setup is not finished.')}</b> <Link href="/setup">{t('Open the setup wizard')}</Link> {t('to add the session, classes and fees.')}</Banner>}
        {me.user.role === 'TEACHER' && <TeacherToday att={d.attendance} t={t} />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <Kpi label={t('Students')} value={nf.format(d.students.active)} note={t('{n} classes', { n: nf.format(d.classes) })} />
          <Kpi label={t('Staff with login')} value={nf.format(d.staff)} note={t('Teachers and office')} />
        </div>
      </>
    );
  }

  const f = d.fees;
  const a = d.admissions;
  const week = f.last7.reduce((s, x) => s + x.paise, 0);

  return (
    <>
      <PageHead
        title={`${greet(t)}, ${first} ji`}
        sub={`${me.school.name} · ${today(lang)} · ${t('session {name}', { name: d.session?.name })}`}
        action={
          <div className="flex flex-wrap gap-3">
            {canAdmit && <LinkButton href="/admissions/new">{t('New admission')}</LinkButton>}
            <LinkButton href="/fees/collect" variant="primary">{t('Collect fees')}</LinkButton>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {d.attendance ? (
          <Kpi label={t('Today’s attendance')} value={d.attendance.closed || d.attendance.pct == null ? '—' : `${d.attendance.pct}%`} href="/attendance"
            note={attNote(d.attendance, t)} />
        ) : (
          <Kpi label={t('Students')} value={nf.format(d.students.active)} href="/students"
            note={d.students.joinedThisMonth ? <Chip tone="success">✓ {t('{n} joined this month', { n: d.students.joinedThisMonth })}</Chip> : <span className="text-muted">{t('{n} classes', { n: nf.format(d.classes) })}</span>} />
        )}
        <Kpi label={t('Fees collected today')} value={rs(f.collectedTodayPaise)} href="/fees?tab=daybook"
          note={f.receiptsToday ? <Chip tone="success">✓ {t(f.receiptsToday === 1 ? '{n} receipt' : '{n} receipts', { n: f.receiptsToday })}</Chip> : <span className="text-muted">{t('No receipts yet today')}</span>} />
        <Kpi label={t('Overdue fees')} value={rs(f.overduePaise)} href="/fees?overdue=1" tone={f.overduePaise ? 'text-danger' : ''}
          note={f.overdueStudents ? <Chip tone="danger">! {t(f.overdueStudents === 1 ? '{n} student · see list' : '{n} students · see list', { n: f.overdueStudents })}</Chip> : <Chip tone="success">✓ {t('Nobody overdue')}</Chip>} />
        <Kpi label={t('Admissions in progress')} value={nf.format(a.open)} href="/admissions"
          note={a.stale ? <Chip tone="warning">! {t('{n} not called in 2 days', { n: a.stale })}</Chip> : a.visitsToday ? <Chip tone="info">{t(a.visitsToday === 1 ? '{n} visit today' : '{n} visits today', { n: a.visitsToday })}</Chip> : <span className="text-muted">{t('{n} admitted this session', { n: a.admitted })}</span>} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="flex flex-col gap-3">
          <header className="flex flex-wrap items-baseline gap-2">
            <h2 className="m-0 font-display text-[21px] font-semibold">{t('Fees collected, last 7 days')}</h2>
            <span className="text-[14px] text-muted">{t('{amount} in all', { amount: rs(week) })}{f.monthPaidPct != null ? ` · ${t('this month’s bills {pct}% paid', { pct: f.monthPaidPct })}` : ''}</span>
          </header>
          <DayBars days={f.last7} lang={lang} />
          <Link href="/fees?tab=daybook" className="min-h-12 content-center self-start text-[15px] font-semibold">{t('Open day book →')}</Link>
        </Card>

        <Card className="flex flex-col gap-2">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('Needs your attention')}</h2>
          {d.attention.length === 0 ? (
            <p className="m-0 py-4 text-[16px] font-semibold text-success">✓ {t('All clear for today')}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {d.attention.map((x) => (
                <li key={x.text} className="flex min-h-14 items-center gap-3 border-b border-border py-2 last:border-0">
                  <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${x.tone === 'danger' ? 'bg-danger-soft text-danger' : x.tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info'}`}>{sign[x.tone]}</span>
                  <span className="flex-1 text-[15px]">{t(x.text, x.vars)}</span>
                  <Link href={x.href} className="inline-flex min-h-12 items-center text-[14px] font-semibold whitespace-nowrap">{t(x.action)} →</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {d.activity.length > 0 && (
        <Card>
          <header className="mb-2 flex items-baseline">
            <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Recent activity')}</h2>
            <Link href="/settings/audit" className="min-h-12 content-center text-[14px] font-semibold">{t('Full audit log →')}</Link>
          </header>
          <ul className="m-0 flex list-none flex-col p-0">
            {d.activity.map((x) => (
              <li key={x.id} className="flex min-h-12 items-center gap-4 border-b border-border last:border-0">
                <span className="w-32 shrink-0 text-[14px] text-muted">{when(x.at, lang)}</span>
                <span className="text-[15px]">{x.summary}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
