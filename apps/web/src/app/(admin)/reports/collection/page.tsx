import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { fmtDate, fmtTime, modeLabel, rs } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Banner, Chip, PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, Empty, guard, Table } from '../shared';

interface Row { id: string; receiptNo: string; at: string; studentId: string; student: string; admissionNo: string; cls: string | null; mode: string; reference: string | null; amountPaise: number; by: string; cancelled: boolean; cancelReason: string | null }
interface Res { from: string; to: string; totalPaise: number; receipts: number; cancelled: number; byMode: { mode: string; paise: number; receipts: number }[]; byDay: { day: string; paise: number; receipts: number }[]; rows: Row[] }

const todayIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const okDate = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export default async function Collection({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const { block } = await guard('collection');
  if (block) return block;
  const today = todayIndia();
  const from = okDate(sp.from) ?? today.slice(0, 8) + '01';
  const to = okDate(sp.to) ?? today;
  let d: Res | null = null;
  let err: string | null = null;
  const days = (Date.parse(to) - Date.parse(from)) / 86400000;
  if (days < 0) err = t('The "to" date is before the "from" date.');
  else if (days > 366) err = t('Pick at most one year at a time.');
  else d = await serverApi<Res>(`/reports/collection?from=${from}&to=${to}`);
  const mode = (m: string) => (modeLabel[m] ? t(modeLabel[m]) : m);
  const head = [t('Receipt no.'), t('Date'), t('Time'), t('Adm. no.'), t('Student'), t('Class'), t('Mode'), t('Reference'), t('Amount (₹)'), t('Taken by'), t('Cancelled'), t('Cancel reason')];
  const rows = (d?.rows ?? []).map((r) => [r.receiptNo, fmtDate(r.at, lang), fmtTime(r.at, lang), r.admissionNo, r.student, r.cls ?? '', mode(r.mode), r.reference ?? '', (r.amountPaise / 100).toFixed(2), r.by, r.cancelled ? t('Yes') : '', r.cancelReason ?? '']);
  return (
    <>
      <Back />
      <PageHead title={t('Fee collection')} sub={d ? t('{from} to {to}', { from: fmtDate(from, lang), to: fmtDate(to, lang) }) : undefined} action={<DownloadCsv filename={`fee-collection-${from}-to-${to}`} head={head} rows={rows} />} />
      <form action="/reports/collection" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 font-semibold">{t('From')}<input type="date" name="from" defaultValue={from} max={today} className="min-h-12 rounded-md border border-border-strong bg-raised px-3" /></label>
        <label className="flex flex-col gap-1 font-semibold">{t('To')}<input type="date" name="to" defaultValue={to} max={today} className="min-h-12 rounded-md border border-border-strong bg-raised px-3" /></label>
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold">{t('Show')}</button>
      </form>
      {err && <Banner tone="danger"><b>! {err}</b></Banner>}
      {d && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
            <div className="rounded-lg border border-border bg-raised p-4"><div className="text-[14px] text-muted">{t('Collected')}</div><div className="text-[28px] font-bold tabular-nums">{rs(d.totalPaise)}</div><div className="text-[14px] text-muted">{t(d.receipts === 1 ? '{n} receipt' : '{n} receipts', { n: d.receipts })}</div></div>
            {d.byMode.map((m) => (
              <div key={m.mode} className="rounded-lg border border-border bg-raised p-4"><div className="text-[14px] text-muted">{mode(m.mode)}</div><div className="text-[22px] font-bold tabular-nums">{rs(m.paise)}</div><div className="text-[14px] text-muted">{t(m.receipts === 1 ? '{n} receipt' : '{n} receipts', { n: m.receipts })}</div></div>
            ))}
          </div>
          {d.cancelled > 0 && <Banner tone="warning"><b>! {t(d.cancelled === 1 ? '{n} cancelled receipt' : '{n} cancelled receipts', { n: d.cancelled })}</b> — {t('shown below, not counted in the total.')}</Banner>}
          {d.byDay.length > 1 && (
            <Table caption={t('Collection by day')} head={[t('Day'), t('Receipts'), t('Collected')]}>
              {d.byDay.map((x) => <tr key={x.day}><td>{fmtDate(x.day, lang)}</td><td className="tabular-nums">{x.receipts}</td><td className="tabular-nums">{rs(x.paise)}</td></tr>)}
            </Table>
          )}
          {d.rows.length === 0 ? <Empty>{t('No receipts in these dates.')}</Empty> : (
            <Table caption={t('Receipts')} head={[t('Receipt'), t('When'), t('Student'), t('Class'), t('Mode'), t('Amount'), t('Taken by')]}>
              {d.rows.map((r) => (
                <tr key={r.id} className={r.cancelled ? 'text-muted' : undefined}>
                  <td><Link href={`/fees/receipts/${r.id}`}>{r.receiptNo}</Link>{r.cancelled && <> <Chip tone="danger">✕ {t('Cancelled')}</Chip></>}</td>
                  <td className="whitespace-nowrap">{fmtDate(r.at, lang)} {fmtTime(r.at, lang)}</td>
                  <td><Link href={`/students/${r.studentId}`} className="font-semibold">{r.student}</Link></td>
                  <td>{r.cls ?? '—'}</td><td>{mode(r.mode)}</td>
                  <td className={`tabular-nums ${r.cancelled ? 'line-through' : ''}`}>{rs(r.amountPaise)}</td><td>{r.by}</td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </>
  );
}
