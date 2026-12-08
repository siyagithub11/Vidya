import Link from 'next/link';
import { redirect } from 'next/navigation';
import { parentApi, type ParentMe, type Mark } from '@/lib/parent-api';
import { getLang } from '@/lib/i18n/server';
import { localizeMonths, makeT } from '@/lib/i18n/core';
import { fmtDate, modeLabel, rs } from '@/lib/money';
import { Card, Chip } from '@/components/ui';
import { feeName, monthName } from '@/app/(admin)/fees/i18n';
import { TopBar } from '../../top-bar';
import { MonthGrid } from '@/components/month-grid';

interface Child {
  student: { id: string; name: string; admissionNo: string; cls: string | null; rollNo: number | null; classTeacher: string | null };
  attendance: {
    session: null | { days: number; present: number; absent: number; late: number; leave: number; pct: number | null };
    month: { month: string; present: number; absent: number; pct: number | null; days: { date: string; status: Mark | null; closed: string | null; state: 'mark' | 'closed' | 'future' | 'not-taken' | 'not-enrolled' }[] };
  };
  fees: { items: { invoiceId: string; label: string; lines: { name: string; amountPaise: number }[]; totalPaise: number; paidPaise: number; balancePaise: number; dueOn: string; overdue: boolean; finePaise: number }[]; totalPaise: number; finePaise: number; totalInWords: string; totalInWordsHi: string };
  receipts: { id: string; receiptNo: string; amountPaise: number; mode: string; receivedAt: string; cancelled: boolean }[];
}


export default async function ChildPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const [{ id }, sp, lang] = await Promise.all([params, searchParams, getLang()]);
  const t = makeT(lang);
  const [me, c] = await Promise.all([parentApi<ParentMe>('/me'), parentApi<Child>(`/children/${id}${sp.month ? `?month=${encodeURIComponent(sp.month)}` : ''}`)]);
  if (me.parent.mustChange) redirect('/parent/password');
  const s = c.student;
  const m = c.attendance.month;
  const sess = c.attendance.session;
  // Late fines already charged are one bill per month; show them as one line so the list stays short.
  const fines = c.fees.items.filter((i) => i.label.startsWith('Late fine · '));
  const bills = c.fees.items.filter((i) => !i.label.startsWith('Late fine · '));

  return (
    <>
      <TopBar school={me.school.name} back="/parent" backLabel={t('Home')} />
      <main className="flex flex-col gap-4 p-4">
        <header>
          <h1 className="m-0 font-display text-[24px] leading-tight font-semibold">{s.name}</h1>
          <p className="m-0 text-[14px] text-muted">
            {s.cls ? t('Class {cls}', { cls: s.cls }) : t('Not in a class this session')}
            {s.rollNo != null ? ` · ${t('Roll no.')} ${s.rollNo}` : ''} · {t('Adm. no.')} {s.admissionNo}
          </p>
          {s.classTeacher && <p className="m-0 text-[14px] text-muted">{t('Class teacher: {name}', { name: s.classTeacher })}</p>}
        </header>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-[20px] font-semibold">{t('Attendance')}</h2>
          {sess && sess.days > 0 && (
            <p className="m-0 text-[15px]">
              {t('This session: {pct}% present ({a} of {b} days)', { pct: sess.pct ?? 0, a: sess.present, b: sess.days })}
              {sess.pct != null && sess.pct < 75 && sess.days >= 5 && <> <Chip tone="danger">! {t('Below 75%')}</Chip></>}
            </p>
          )}
          <MonthGrid m={m} lang={lang} />
          <p className="m-0 text-[15px]">
            {m.present + m.absent > 0
              ? t('{month}: present {p}, absent {a} ({pct}%)', { month: monthName(m.month, lang), p: m.present, a: m.absent, pct: m.pct ?? 0 })
              : t('No attendance in {month} yet.', { month: monthName(m.month, lang) })}
          </p>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-[20px] font-semibold">{t('Fees')}</h2>
          {c.fees.totalPaise === 0 ? (
            <p className="m-0"><Chip tone="success">✓ {t('Nothing due')}</Chip> <span className="text-muted">{t('up to this month')}</span></p>
          ) : (
            <>
              <div>
                <div className="text-[13px] text-muted">{t('Total due now')}</div>
                <div className="text-[28px] leading-9 font-bold tabular-nums">{rs(c.fees.totalPaise)}</div>
                <div className="text-[14px] text-muted">{lang === 'hi' ? c.fees.totalInWordsHi : c.fees.totalInWords}</div>
              </div>
              <ul className="m-0 flex list-none flex-col p-0">
                {bills.map((i) => (
                  <li key={i.invoiceId} className="flex flex-col gap-0.5 border-t border-border py-2">
                    <div className="flex items-baseline gap-2">
                      <b className="flex-1">{localizeMonths(lang, i.label)}</b>
                      <b className="tabular-nums">{rs(i.balancePaise + i.finePaise)}</b>
                    </div>
                    <div className="text-[13px] text-muted">{i.lines.map((l) => `${feeName(lang, t, l.name)} ${rs(l.amountPaise)}`).join(' · ')}</div>
                    <div className="text-[13px]">
                      {i.overdue ? <span className="text-danger">! {t('Was due on {date}', { date: fmtDate(i.dueOn, lang) })}</span> : <span className="text-muted">{t('Due by {date}', { date: fmtDate(i.dueOn, lang) })}</span>}
                      {i.paidPaise > 0 ? <span className="text-muted"> · {t('{amount} already paid', { amount: rs(i.paidPaise) })}</span> : null}
                      {i.finePaise > 0 ? <span className="text-danger"> · {t('late fine {amount}', { amount: rs(i.finePaise) })}</span> : null}
                    </div>
                  </li>
                ))}
                {fines.length > 0 && (
                  <li className="flex flex-col gap-0.5 border-t border-border py-2">
                    <div className="flex items-baseline gap-2">
                      <b className="flex-1">{t('Late fine')}</b>
                      <b className="tabular-nums">{rs(fines.reduce((a, i) => a + i.balancePaise, 0))}</b>
                    </div>
                    <div className="text-[13px] text-muted">{fines.map((i) => `${localizeMonths(lang, i.label.replace(/^Late fine · /, ''))} ${rs(i.balancePaise)}`).join(' · ')}</div>
                  </li>
                )}
              </ul>
              <p className="m-0 rounded-md bg-sunken p-3 text-[14px]">{t('Pay at the school office. Online payment comes later.')}</p>
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-2">
          <h2 className="m-0 font-display text-[20px] font-semibold">{t('Receipts')}</h2>
          {c.receipts.length === 0 && <p className="m-0 text-muted">{t('No receipts yet.')}</p>}
          <ul className="m-0 flex list-none flex-col p-0">
            {c.receipts.map((r) => (
              <li key={r.id} className="border-t border-border first:border-0">
                <Link href={`/parent/receipts/${r.id}`} className="flex min-h-14 items-center gap-3 text-ink no-underline">
                  <span className="flex-1">
                    <b>{r.receiptNo}</b>
                    <span className="block text-[13px] text-muted">{fmtDate(r.receivedAt, lang)} · {modeLabel[r.mode] ? t(modeLabel[r.mode]) : r.mode}</span>
                  </span>
                  {r.cancelled ? <Chip tone="danger">{t('Cancelled')}</Chip> : <b className="tabular-nums">{rs(r.amountPaise)}</b>}
                  <span aria-hidden className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </>
  );
}
