import Link from 'next/link';
import { makeT, type Lang } from '@/lib/i18n/core';
import { fmtDate } from '@/lib/money';
import { monthName } from '@/app/(admin)/fees/i18n';
import { markSign, markTone, markWord } from '@/app/parent/marks';
import type { Mark } from '@/lib/parent-api';

export interface MonthDays {
  month: string; present: number; absent: number; pct: number | null;
  days: { date: string; status: Mark | null; closed: string | null; state: 'mark' | 'closed' | 'future' | 'not-taken' | 'not-enrolled' }[];
}

const shift = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const tone: Record<string, string> = {
  success: 'bg-success-soft text-success', danger: 'bg-danger-soft text-danger', warning: 'bg-warning-soft text-warning', info: 'bg-info-soft text-info',
};

/** One student's month, day by day, with ‹ › to move between months (?month=YYYY-MM). Parent app and teacher's class. */
export function MonthGrid({ m, lang }: { m: MonthDays; lang: Lang }) {
  const t = makeT(lang);
  const thisMonth = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 7);
  const firstDow = (new Date(m.month + '-01T00:00:00Z').getUTCDay() + 6) % 7; // Monday first
  const weekdays = lang === 'hi' ? ['सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि', 'रवि'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <>
      <nav className="flex items-center gap-2" aria-label={t('Month')}>
        <Link href={`?month=${shift(m.month, -1)}`} className="flex size-12 items-center justify-center rounded-md border border-border text-[20px]" aria-label={t('Previous month')}>‹</Link>
        <span className="flex-1 text-center font-semibold">{monthName(m.month, lang)}</span>
        {m.month < thisMonth ? (
          <Link href={`?month=${shift(m.month, 1)}`} className="flex size-12 items-center justify-center rounded-md border border-border text-[20px]" aria-label={t('Next month')}>›</Link>
        ) : <span className="size-12" />}
      </nav>
      <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={monthName(m.month, lang)}>
        {weekdays.map((w) => <div key={w} className="text-[12px] font-semibold text-muted">{w}</div>)}
        {Array.from({ length: firstDow }, (_, i) => <div key={'e' + i} />)}
        {m.days.map((d) => {
          const n = +d.date.slice(8);
          const label = d.status ? t(markWord[d.status]) : d.state === 'closed' ? t(d.closed ?? 'Closed') : d.state === 'not-taken' ? t('Not taken') : d.state === 'future' ? '' : t('Not in class');
          const cls = d.status ? tone[markTone[d.status]] : d.state === 'closed' ? 'bg-sunken text-muted' : 'text-muted';
          return (
            <div key={d.date} role="gridcell" title={label} aria-label={`${fmtDate(d.date, lang)}: ${label || t('Not yet')}`}
              className={`flex aspect-square min-h-10 flex-col items-center justify-center rounded-md text-[14px] ${cls}`}>
              <span className="leading-none">{n}</span>
              <span aria-hidden className="text-[12px] leading-none font-bold">{d.status ? markSign[d.status] : d.state === 'closed' ? '–' : ''}</span>
            </div>
          );
        })}
      </div>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        {(['PRESENT', 'ABSENT', 'LATE', 'LEAVE'] as Mark[]).map((k) => <span key={k}><b>{markSign[k]}</b> {t(markWord[k])}</span>)}
        <span><b>–</b> {t('School closed')}</span>
      </p>
    </>
  );
}
