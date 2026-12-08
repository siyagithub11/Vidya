import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import { Card, Chip, NeedsSetup, PageHead } from '@/components/ui';
import { fmtDate, fmtTime, modeLabel, rs } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT, type T } from '@/lib/i18n/core';
import type { Me } from '@/lib/types';
import type { DayBook, Outstanding, Summary } from './types';
import { MakeBills } from './make-bills';
import { ExportDues } from './export-dues';
import { monthName, rich, statusLabel } from './i18n';

type Sp = { tab?: string; q?: string; classId?: string; overdue?: string; page?: string; day?: string };

// i18n-keys
const TABS = [['dues', 'Who owes'], ['daybook', 'Day book']] as const;

const todayIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

const statusChip = (s: 'DUE' | 'PART' | 'OVERDUE' | 'PART_OVERDUE', t: T) => {
  const tone = s === 'OVERDUE' || s === 'PART_OVERDUE' ? 'danger' : s === 'PART' ? 'warning' : 'neutral';
  return <Chip tone={tone}>{tone === 'danger' ? '! ' : ''}{t(statusLabel[s])}</Chip>;
};

export default async function FeesPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('Fees')} /><NeedsSetup what={t('collect fees')} t={t} /></>);
  const tab = sp.tab === 'daybook' ? 'daybook' : 'dues';
  const page = Math.max(1, Number(sp.page) || 1);
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : todayIndia();

  const qs = new URLSearchParams({ page: String(page) });
  if (sp.q) qs.set('q', sp.q);
  if (sp.classId) qs.set('classId', sp.classId);
  if (sp.overdue) qs.set('overdue', '1');

  const [sum, classes, list, book] = await Promise.all([
    serverApi<Summary>('/fees/summary'),
    serverApi<{ classes: { id: string; name: string }[] }>('/school/classes'),
    tab === 'dues' ? serverApi<Outstanding>('/fees/outstanding?' + qs) : null,
    tab === 'daybook' ? serverApi<DayBook>('/fees/payments?day=' + day) : null,
  ]);
  const canEditStructure = me.user.role === 'OWNER' || me.user.role === 'ADMIN';
  const nf = new Intl.NumberFormat('en-IN');
  const href = (o: Partial<Sp>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab, q: sp.q, classId: sp.classId, overdue: sp.overdue, day: sp.day, ...o })) if (v && !(k === 'tab' && v === 'dues')) p.set(k, String(v));
    const s = p.toString();
    return '/fees' + (s ? '?' + s : '');
  };

  const kpis = [
    { label: t('Collected today'), value: rs(sum.collectedTodayPaise), note: t(sum.receiptsToday === 1 ? '{n} receipt' : '{n} receipts', { n: nf.format(sum.receiptsToday) }) },
    { label: t('Overdue'), value: rs(sum.overduePaise), note: t(sum.overdueStudents === 1 ? '{n} student' : '{n} students', { n: nf.format(sum.overdueStudents) }), tone: sum.overduePaise ? 'text-danger' : '' },
    { label: t('{month} paid', { month: monthName(sum.month, lang) }), value: sum.monthPaidPct == null ? '—' : `${sum.monthPaidPct}%`, note: sum.monthBilledPaise ? t('of {amount} billed', { amount: rs(sum.monthBilledPaise) }) : t('No bills made yet') },
  ];

  return (
    <>
      <PageHead
        title={t('Fees')}
        sub={sum.billedThrough ? t('Session {session} · bills made up to {month}', { session: sum.session, month: monthName(sum.billedThrough, lang) }) : t('Session {session} · no bills made yet', { session: sum.session })}
        action={
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/fees/structure">{canEditStructure ? t('Fee structure') : t('See fee structure')}</LinkButton>
            <LinkButton href="/fees/collect" variant="primary">{t('Collect fees')}</LinkButton>
          </div>
        }
      />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        {kpis.map((k) => (
          <Card key={k.label} className="flex flex-col gap-1">
            <span className="text-[14px] text-muted">{k.label}</span>
            <span className={`text-[28px] leading-8 font-bold ${k.tone ?? ''}`}>{k.value}</span>
            <span className="text-[14px] text-muted">{k.note}</span>
          </Card>
        ))}
        <MakeBills session={sum.session} billedThrough={sum.billedThrough} month={sum.month} closed={me.session.status === 'CLOSED'} />
      </div>

      <nav aria-label={t('Fee lists')} className="flex gap-1 border-b border-border">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={k === 'dues' ? '/fees' : '/fees?tab=daybook'}
            aria-current={tab === k ? 'page' : undefined}
            className={`-mb-px min-h-12 content-center border-b-2 px-4 text-[15px] font-semibold no-underline ${tab === k ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t(label)}
          </Link>
        ))}
      </nav>

      {list && (
        <>
          <form action="/fees" className="flex flex-wrap items-center gap-2">
            <select name="classId" defaultValue={sp.classId ?? ''} aria-label={t('Class')} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[15px]">
              <option value="">{t('All classes')}</option>
              {classes.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label className="flex min-h-12 items-center gap-2 px-2 text-[15px]">
              <input type="checkbox" name="overdue" value="1" defaultChecked={!!sp.overdue} className="size-5" /> {t('Overdue only')}
            </label>
            <input name="q" defaultValue={sp.q ?? ''} placeholder={t('Name, adm. no. or phone')} aria-label={t('Search')} className="min-h-12 w-64 rounded-md border border-border-strong bg-raised px-3 text-[15px]" />
            <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Show')}</button>
            {(sp.q || sp.classId || sp.overdue) && <Link href="/fees" className="min-h-12 content-center px-2">{t('Clear')}</Link>}
            <span className="flex-1" />
            <ExportDues query={qs.toString()} />
          </form>

          <p className="m-0 text-[15px]">
            {rich(t(list.total === 1 ? '{n} student owes {amount}' : '{n} students owe {amount}'), { n: <b>{nf.format(list.total)}</b>, amount: <b>{rs(list.totalDuePaise)}</b> })}
            <span className="text-muted"> · {t('late fine is added at the counter')}</span>
          </p>

          {/* Phone: one card per student. Laptop: the table below. */}
          <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
            {list.items.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-border bg-raised p-3">
                <div className="flex items-start gap-2">
                  <span className="min-w-0 flex-1">
                    <Link href={`/students/${r.id}`} className="font-semibold">{r.name}</Link>
                    <span className="block text-[13px] text-muted">{r.cls ?? '—'} · {r.admissionNo}</span>
                  </span>
                  <b className="text-[18px] tabular-nums">{rs(r.duePaise)}</b>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[14px]">
                  {statusChip(r.status, t)}
                  <span className="text-muted">{t('Oldest due date')}: {fmtDate(r.oldestDueOn, lang)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1 text-[14px]">{r.guardianName ?? '—'}{r.guardianPhone && <> · <a href={`tel:${r.guardianPhone}`} className="tabular-nums">{r.guardianPhone}</a></>}</span>
                  <Link href={`/fees/collect?student=${r.id}`} className="inline-flex min-h-12 items-center font-semibold">{t('Collect →')}</Link>
                </div>
              </li>
            ))}
            {list.items.length === 0 && (
              <li className="rounded-lg border border-border bg-raised p-4 text-center text-muted">
                {sp.q || sp.classId || sp.overdue ? t('Nobody matches this filter.') : sum.billedThrough ? `✓ ${t('Nobody owes anything right now.')}` : t('No bills yet. Make this month’s bills first.')}
              </li>
            )}
          </ul>
          <section className="hidden overflow-x-auto rounded-lg border border-border bg-raised md:block">
            <table className="w-full border-collapse">
              <thead>
                <tr><th>{t('Student')}</th><th>{t('Class')}</th><th>{t('Parent')}</th><th className="text-right">{t('Due')}</th><th>{t('Oldest due date')}</th><th>{t('Status')}</th><th><span className="sr-only">{t('Action')}</span></th></tr>
              </thead>
              <tbody>
                {list.items.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/students/${r.id}`} className="font-semibold">{r.name}</Link><div className="text-[13px] text-muted">{r.admissionNo}</div></td>
                    <td>{r.cls ?? '—'}</td>
                    <td>{r.guardianName ?? '—'}<div className="text-[13px] text-muted">{r.guardianPhone ?? ''}</div></td>
                    <td className="text-right font-semibold tabular-nums">{rs(r.duePaise)}</td>
                    <td>{fmtDate(r.oldestDueOn, lang)}</td>
                    <td>{statusChip(r.status, t)}</td>
                    <td className="text-right"><Link href={`/fees/collect?student=${r.id}`} className="inline-flex min-h-12 items-center font-semibold">{t('Collect →')}</Link></td>
                  </tr>
                ))}
                {list.items.length === 0 && (
                  <tr><td colSpan={7} className="py-6 text-center text-muted">
                    {sp.q || sp.classId || sp.overdue ? t('Nobody matches this filter.') : sum.billedThrough ? `✓ ${t('Nobody owes anything right now.')}` : t('No bills yet. Make this month’s bills first.')}
                  </td></tr>
                )}
              </tbody>
            </table>
          </section>
          {list.total > list.pageSize && (
            <nav aria-label={t('Pages')} className="flex items-center gap-4 text-[15px]">
              <span className="text-muted">{t('Page {page} of {pages} · biggest dues first', { page, pages: Math.ceil(list.total / list.pageSize) })}</span>
              <span className="flex-1" />
              {page > 1 && <Link href={href({ page: String(page - 1) })} className="min-h-12 content-center">{t('← Previous')}</Link>}
              {page * list.pageSize < list.total && <Link href={href({ page: String(page + 1) })} className="min-h-12 content-center">{t('Next →')}</Link>}
            </nav>
          )}
        </>
      )}

      {book && (
        <>
          <form action="/fees" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="tab" value="daybook" />
            <label className="flex items-center gap-2 text-[15px] font-semibold">
              {t('Day')} <input type="date" name="day" defaultValue={day} max={todayIndia()} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[15px]" />
            </label>
            <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Show')}</button>
          </form>
          <div className="flex flex-wrap gap-4">
            <Card className="flex min-w-[220px] flex-col gap-1">
              <span className="text-[14px] text-muted">{t('Total on {date}', { date: fmtDate(day, lang) })}</span>
              <span className="text-[28px] leading-8 font-bold">{rs(book.totalPaise)}</span>
              <span className="text-[14px] text-muted">{t(book.count === 1 ? '{n} receipt' : '{n} receipts', { n: book.count })} · {t('cancelled ones not counted')}</span>
            </Card>
            {Object.entries(book.byMode).map(([m, v]) => (
              <Card key={m} className="flex min-w-[160px] flex-col gap-1">
                <span className="text-[14px] text-muted">{modeLabel[m] ? t(modeLabel[m]) : m}</span>
                <span className="text-[22px] font-bold">{rs(v)}</span>
              </Card>
            ))}
          </div>
          <section className="overflow-x-auto rounded-lg border border-border bg-raised">
            <table className="w-full border-collapse">
              <thead><tr><th>{t('Time')}</th><th>{t('Receipt')}</th><th>{t('Student')}</th><th>{t('Mode')}</th><th className="text-right">{t('Amount')}</th><th>{t('Taken by')}</th></tr></thead>
              <tbody>
                {book.rows.map((r) => (
                  <tr key={r.id} className={r.voidedAt ? 'text-muted' : ''}>
                    <td className="whitespace-nowrap">{fmtTime(r.receivedAt, lang)}</td>
                    <td><Link href={`/fees/receipts/${r.id}`} className="font-semibold">{r.receiptNo}</Link></td>
                    <td>{r.student.name}<div className="text-[13px] text-muted">{r.student.admissionNo}</div></td>
                    <td>{modeLabel[r.mode] ? t(modeLabel[r.mode]) : r.mode}{r.reference ? <div className="text-[13px] text-muted">{r.reference}</div> : null}</td>
                    <td className={`text-right font-semibold tabular-nums ${r.voidedAt ? 'line-through' : ''}`}>{rs(r.amountPaise)}</td>
                    <td>{r.receivedBy.name}{r.voidedAt && <div><Chip tone="danger">{t('Cancelled')}</Chip></div>}</td>
                  </tr>
                ))}
                {book.rows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted">{t('No money collected on this day.')}</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
