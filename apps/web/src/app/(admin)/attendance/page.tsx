import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import { fmtTime, locale } from '@/lib/money';
import { getLang, getT } from '@/lib/i18n/server';
import type { Lang, T } from '@/lib/i18n/core';
import type { Me } from '@/lib/types';
import { Banner, Card, Chip, NeedsSetup, PageHead } from '@/components/ui';
import { NotForRole } from './not-for-role';
import { dayLabel, monthLabel, todayIndia, type DayView, type MonthView } from './types';
import { rich } from './rich';

type Sp = { tab?: string; date?: string; month?: string };

// i18n-keys
const TABS = [['day', 'Day'], ['month', 'Month']] as const;

/** A ring like the design: the share present, with the number in the middle. */
function Ring({ value }: { value: number | null }) {
  const v = value ?? 0;
  return (
    <div
      aria-hidden
      className="flex size-[88px] shrink-0 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(var(--color-brand) 0 ${v}%, var(--color-sunken) ${v}% 100%)` }}
    >
      <div className="flex size-[68px] items-center justify-center rounded-full bg-raised text-[18px] font-bold tabular-nums">{value == null ? '—' : `${value}%`}</div>
    </div>
  );
}

function Bar({ label, value, sub }: { label: string; value: number | null; sub?: string }) {
  const low = value != null && value < 90;
  return (
    <li className="grid grid-cols-[minmax(96px,140px)_minmax(0,1fr)_56px] items-center gap-3">
      <span className="text-[15px]">{label}{sub && <span className="block text-[13px] text-muted">{sub}</span>}</span>
      <span className="h-3 overflow-hidden rounded-full bg-sunken">
        <span className={`block h-full rounded-full ${low ? 'bg-warning' : 'bg-brand'}`} style={{ width: `${value ?? 0}%` }} />
      </span>
      <span className={`text-right text-[15px] font-bold tabular-nums ${low ? 'text-warning' : ''}`}>{value == null ? '—' : `${value}%`}</span>
    </li>
  );
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const [me, t, lang] = await Promise.all([serverApi<Me>('/auth/me'), getT(), getLang()]);
  if (me.user.role === 'ACCOUNTANT') return (<><PageHead title={t('Attendance')} /><NotForRole t={t} /></>);
  if (!me.session) return (<><PageHead title={t('Attendance')} /><NeedsSetup what={t('take attendance')} t={t} /></>);
  const office = me.user.role === 'OWNER' || me.user.role === 'ADMIN';
  const tab = office && sp.tab === 'month' ? 'month' : 'day';
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;

  if (!office) return <TeacherView date={date} />;

  const [day, month] = await Promise.all([
    tab === 'day' ? serverApi<DayView>('/attendance/day' + (date ? `?date=${date}` : '')) : null,
    tab === 'month' ? serverApi<MonthView>('/attendance/month' + (sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? `?month=${sp.month}` : '')) : null,
  ]);

  return (
    <>
      <PageHead
        title={t('Attendance')}
        sub={day ? `${dayLabel(day.date, lang)}${day.isToday ? ` ${t('(today)')}` : ''} · ${t('whole school')}` : month ? `${monthLabel(month.month, lang)} · ${t('whole school')}` : undefined}
        action={
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/attendance/holidays">{t('Holidays')}</LinkButton>
            <LinkButton href="/attendance/teachers">{t('Class teachers')}</LinkButton>
          </div>
        }
      />

      <nav aria-label={t('Attendance views')} className="flex gap-1 border-b border-border">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={k === 'day' ? '/attendance' : '/attendance?tab=month'}
            aria-current={tab === k ? 'page' : undefined}
            className={`-mb-px min-h-12 content-center border-b-2 px-4 text-[15px] font-semibold no-underline ${tab === k ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t(label)}
          </Link>
        ))}
      </nav>

      {day && <DayTab d={day} t={t} lang={lang} />}
      {month && <MonthTab m={month} t={t} lang={lang} />}
    </>
  );
}

function DayTab({ d, t, lang }: { d: DayView; t: T; lang: Lang }) {
  const nf = new Intl.NumberFormat(locale(lang));
  const tot = d.totals;
  const notMarked = d.sections.filter((s) => s.students > 0 && !s.day);
  return (
    <>
      <form action="/attendance" className="flex flex-wrap items-center gap-2">
        <label htmlFor="att-date" className="text-[15px] font-semibold">{t('Day')}</label>
        <input id="att-date" type="date" name="date" defaultValue={d.date} max={todayIndia()} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[16px]" />
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Show')}</button>
        {!d.isToday && <Link href="/attendance" className="min-h-12 content-center px-2 font-semibold">{t('Back to today')}</Link>}
      </form>

      {d.closed ? (
        <Banner tone="info"><b>{t('School closed: {why}.', { why: t(d.closed) })}</b> {t('No attendance on this day.')}</Banner>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <Card className="flex items-center gap-5">
            <Ring value={tot.pct} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[14px] text-muted">{d.isToday ? t('Present today') : t('Present that day')}</span>
              <span className="text-[15px]">
                {tot.total ? rich(t('{present} of {total} students', { total: nf.format(tot.total) }), { present: <b>{nf.format(tot.present)}</b> }) : t('No class has taken attendance yet')}
                {tot.late ? <span className="text-muted"> · {t('{n} late', { n: tot.late })}</span> : null}
              </span>
              <span>
                {tot.toMark ? <Chip tone="warning">◷ {t(tot.classes === 1 ? '{n} of {all} class still to mark' : '{n} of {all} classes still to mark', { n: tot.toMark, all: tot.classes })}</Chip> : tot.classes ? <Chip tone="success">✓ {t('All {n} classes marked', { n: tot.classes })}</Chip> : <Chip>{t('No students yet')}</Chip>}
              </span>
            </div>
          </Card>
          {notMarked.length > 0 && (
            <Card className="flex flex-col gap-2">
              <h2 className="m-0 text-[17px] font-bold">◷ {t(notMarked.length === 1 ? '{n} class not marked yet' : '{n} classes not marked yet', { n: notMarked.length })}</h2>
              <ul className="m-0 flex list-none flex-col p-0">
                {notMarked.slice(0, 6).map((s) => (
                  <li key={s.id} className="flex min-h-12 items-center gap-2 border-b border-border last:border-0">
                    <b>{s.name}</b>
                    <span className="min-w-0 flex-1 truncate text-muted">· {s.teacher ? s.teacher.name : t('no class teacher')}</span>
                    {d.canTake && <Link href={`/attendance/${s.id}?date=${d.date}`} className="inline-flex min-h-12 items-center font-semibold">{t('Take →')}</Link>}
                  </li>
                ))}
              </ul>
              {notMarked.length > 6 && <p className="m-0 text-[14px] text-muted">{t('and {n} more in the table below', { n: notMarked.length - 6 })}</p>}
            </Card>
          )}
        </div>
      )}

      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <caption className="sr-only">{t('Every class on {day}', { day: dayLabel(d.date, lang) })}</caption>
          <thead>
            <tr><th>{t('Class')}</th><th>{t('Class teacher')}</th><th className="text-right">{t('Students')}</th><th>{t('Attendance')}</th><th>{t('Taken by')}</th><th><span className="sr-only">{t('Action')}</span></th></tr>
          </thead>
          <tbody>
            {d.sections.filter((s) => s.students > 0).map((s) => (
              <tr key={s.id}>
                <td className="font-semibold">{s.name}</td>
                <td>{s.teacher?.name ?? <span className="text-muted">{t('Not set')}</span>}</td>
                <td className="text-right tabular-nums">{s.students}</td>
                <td>
                  {s.day ? (
                    <span className="flex flex-wrap gap-1">
                      <Chip tone="success">✓ {t('{n} present', { n: s.day.present })}</Chip>
                      {s.day.absent > 0 && <Chip tone="danger">! {t('{n} absent', { n: s.day.absent })}</Chip>}
                    </span>
                  ) : d.closed ? <Chip>{t('Closed')}</Chip> : <Chip tone="warning">◷ {t('Not marked')}</Chip>}
                </td>
                <td className="text-[14px]">
                  {s.day ? <>{s.day.markedBy} · {fmtTime(s.day.markedAt, lang)}{s.day.updatedBy && <div className="text-muted">{t('changed by {name}', { name: s.day.updatedBy })} · {fmtTime(s.day.updatedAt, lang)}</div>}</> : '—'}
                </td>
                <td className="text-right">
                  {!d.closed && (
                    <Link href={`/attendance/${s.id}?date=${d.date}`} className="inline-flex min-h-12 items-center font-semibold whitespace-nowrap">
                      {s.day ? t('Open|verb') : d.canTake ? t('Take →') : t('Open|verb')}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
            {d.sections.every((s) => s.students === 0) && (
              <tr><td colSpan={6} className="py-6 text-center text-muted">{t('No students in any class yet.')} <Link href="/students">{t('Add or import students')}</Link>.</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <section id="absent" className="flex scroll-mt-20 flex-col gap-2">
        <h2 className="m-0 text-[19px] font-bold">{t('Absent 3 days or more')}</h2>
        {d.streaks.length === 0 ? (
          <p className="m-0 text-muted">✓ {t('Nobody has been away 3 school days in a row.')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col rounded-lg border border-border bg-raised p-0">
            {d.streaks.map((k) => (
              <li key={k.studentId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2 last:border-0">
                <div className="min-w-0 flex-1">
                  <Link href={`/students/${k.studentId}`} className="font-semibold">{k.name}</Link>
                  <div className="text-[14px] text-muted">{k.cls} · {t('{n} school days, since {day}', { n: k.days, day: dayLabel(k.since, lang) })}</div>
                </div>
                {k.informed ? <Chip tone="success">✓ {t('Leave note')}</Chip> : <Chip tone="danger">! {t('Call parent')}</Chip>}
                {k.phone && <a href={`tel:${k.phone}`} className="inline-flex min-h-12 items-center font-semibold">{t('Call {phone}', { phone: k.phone })}</a>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function MonthTab({ m, t, lang }: { m: MonthView; t: T; lang: Lang }) {
  return (
    <>
      <form action="/attendance" className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="month" />
        <label htmlFor="att-month" className="text-[15px] font-semibold">{t('Month')}</label>
        <input id="att-month" type="month" name="month" defaultValue={m.month} max={todayIndia().slice(0, 7)} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[16px]" />
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Show')}</button>
      </form>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <Card className="flex items-center gap-5">
          <Ring value={m.pct} />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[14px] text-muted">{t('{month} average', { month: monthLabel(m.month, lang) })}</span>
            <span className="text-[15px]">
              {m.schoolDays ? t(m.schoolDays === 1 ? '{n} school day with attendance' : '{n} school days with attendance', { n: m.schoolDays }) : t('No attendance taken this month')}
              {m.best && <> · {rich(t('best: {name} at {pct}%', { pct: m.best.pct }), { name: <b>{m.best.name}</b> })}</>}
            </span>
          </div>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-[17px] font-bold">{t('By class group')}</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {m.groups.map((g) => <Bar key={g.name} label={t(g.name)} value={g.pct} />)}
          </ul>
          <p className="m-0 text-[13px] text-muted">{t('Below 90% is shown in amber.')}</p>
        </Card>
      </div>

      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <caption className="sr-only">{t('Every class in {month}', { month: monthLabel(m.month, lang) })}</caption>
          <thead><tr><th>{t('Class')}</th><th>{t('Class teacher')}</th><th className="text-right">{t('Days taken')}</th><th className="text-right">{t('Present')}</th></tr></thead>
          <tbody>
            {m.classes.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.name}</td>
                <td>{c.teacher ?? <span className="text-muted">{t('Not set')}</span>}</td>
                <td className="text-right tabular-nums">{c.days}{m.schoolDays > c.days && <span className="text-muted"> {t('of {n}', { n: m.schoolDays })}</span>}</td>
                <td className={`text-right font-semibold tabular-nums ${c.pct != null && c.pct < 90 ? 'text-warning' : ''}`}>{c.pct == null ? '—' : `${c.pct}%`}</td>
              </tr>
            ))}
            {m.classes.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted">{t('No students in any class yet.')}</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-[19px] font-bold">{t('Below 75% this session')}</h2>
        <p className="m-0 text-[14px] text-muted">{t('CBSE asks for 75% attendance to sit the board exam. Counted from 5 school days on.')}</p>
        {m.low.length === 0 ? (
          <p className="m-0 text-muted">✓ {t('Every student is at 75% or more.')}</p>
        ) : (
          <section className="overflow-x-auto rounded-lg border border-border bg-raised">
            <table className="w-full border-collapse">
              <thead><tr><th>{t('Student')}</th><th>{t('Class')}</th><th className="text-right">{t('Days absent')}</th><th className="text-right">{t('Present')}</th></tr></thead>
              <tbody>
                {m.low.map((s) => (
                  <tr key={s.studentId}>
                    <td><Link href={`/students/${s.studentId}`} className="font-semibold">{s.name}</Link></td>
                    <td>{s.cls}</td>
                    <td className="text-right tabular-nums">{t('{n} of {all}', { n: s.absent, all: s.days })}</td>
                    <td className="text-right font-semibold text-danger tabular-nums">! {s.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </section>
    </>
  );
}

/** A teacher sees only their own classes, with one big button each. */
async function TeacherView({ date }: { date?: string }) {
  const [d, t, lang] = await Promise.all([serverApi<DayView>('/attendance/day' + (date ? `?date=${date}` : '')), getT(), getLang()]);
  return (
    <>
      <PageHead title={t('Attendance')} sub={`${dayLabel(d.date, lang)}${d.isToday ? ` ${t('(today)')}` : ''}`} />
      {d.closed && <Banner tone="info"><b>{t('School closed: {why}.', { why: t(d.closed) })}</b> {t('No attendance today.')}</Banner>}
      {d.sections.length === 0 && (
        <Card><p className="m-0">{t('You are not a class teacher yet. Ask the office to set you as the class teacher of your class (Attendance → Class teachers).')}</p></Card>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {d.sections.map((s) => (
          <Card key={s.id} className="flex flex-col gap-3">
            <div>
              <h2 className="m-0 text-[19px] font-bold">{t('Attendance · {cls}', { cls: s.name })}</h2>
              <p className="m-0 text-[14px] text-muted">{t(s.students === 1 ? '{n} student' : '{n} students', { n: s.students })}</p>
            </div>
            {s.day ? (
              <Banner tone="success"><b>✓ {t('Done')}</b> · {t('{p} present, {a} absent', { p: s.day.present, a: s.day.absent })} · {fmtTime(s.day.updatedAt, lang)}</Banner>
            ) : d.closed ? null : (
              <p className="m-0 text-[15px]"><Chip tone="warning">◷ {t('Not taken')}</Chip> {t('Take it by 10:00 AM.')}</p>
            )}
            {!d.closed && s.students > 0 && (
              <LinkButton href={`/attendance/${s.id}`} variant={s.day ? 'secondary' : 'primary'}>{s.day ? t('See or change') : t('Take attendance')}</LinkButton>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
