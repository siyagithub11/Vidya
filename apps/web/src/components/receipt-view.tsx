import { fmtDate, fmtTime, modeLabel, rs } from '@/lib/money';
import { localizeMonths, makeT, type Lang } from '@/lib/i18n/core';
import { feeName } from '@/app/(admin)/fees/i18n';

export interface Receipt {
  id: string; receiptNo: string; amountPaise: number; amountInWords: string; amountInWordsHi: string; mode: string; reference: string | null;
  receivedAt: string; receivedBy: string; voidedAt: string | null; voidReason: string | null; fineWaived: boolean;
  school: { name: string; address: string | null; city: string | null; state: string | null; phone: string | null; udise: string | null };
  student: { name: string; admissionNo: string; guardianName: string | null; cls: string | null };
  items: { label: string; lines: { name: string; amountPaise: number }[]; billPaise: number; paidNowPaise: number }[];
  stillDuePaise: number;
}

/** The printed fee receipt. Used by the office (fees → receipt) and the parent app. */
export function ReceiptView({ r, lang }: { r: Receipt; lang: Lang }) {
  const t = makeT(lang);
  const place = [r.school.address, r.school.city, r.school.state].filter(Boolean).join(', ');
  return (
    <article className="receipt relative mx-auto w-full max-w-[720px] rounded-lg border border-border bg-raised p-4 sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0">
      {r.voidedAt && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-12 rounded-md border-4 border-danger px-6 py-2 text-[48px] font-bold tracking-widest text-danger opacity-30">{t('CANCELLED')}</span>
        </div>
      )}
      <header className="flex items-start gap-4 border-b-2 border-ink pb-4">
        <div className="flex-1">
          <h1 className="m-0 font-display text-[24px] leading-tight font-bold">{r.school.name}</h1>
          {place && <p className="m-0 text-[14px]">{place}</p>}
          <p className="m-0 text-[13px] text-muted">{[r.school.phone && t('Phone {phone}', { phone: r.school.phone }), r.school.udise && t('UDISE {code}', { code: r.school.udise })].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="text-right">
          <p className="m-0 text-[13px] font-semibold tracking-wide text-muted uppercase">{t('Fee receipt')}</p>
          <p className="m-0 text-[17px] font-bold">{r.receiptNo}</p>
          <p className="m-0 text-[14px]">{fmtDate(r.receivedAt, lang)}, {fmtTime(r.receivedAt, lang)}</p>
        </div>
      </header>

      <dl className="my-4 grid grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto_1fr] gap-x-4 gap-y-1 text-[15px]">
        <dt className="text-muted">{t('Student')}</dt><dd className="m-0 font-semibold">{r.student.name}</dd>
        <dt className="text-muted">{t('Adm. no.')}</dt><dd className="m-0">{r.student.admissionNo}</dd>
        <dt className="text-muted">{t('Class')}</dt><dd className="m-0">{r.student.cls ?? '—'}</dd>
        <dt className="text-muted">{t('Parent')}</dt><dd className="m-0">{r.student.guardianName ?? '—'}</dd>
      </dl>

      <table className="w-full border-collapse text-[15px]">
        <thead><tr><th>{t('For')}</th><th className="text-right">{t('Bill')}</th><th className="text-right">{t('Paid now')}</th></tr></thead>
        <tbody>
          {r.items.map((i, n) => (
            <tr key={n}>
              <td>
                <b>{localizeMonths(lang, i.label)}</b>
                <div className="text-[13px] text-muted">{i.lines.map((l) => `${feeName(lang, t, l.name)} ${rs(l.amountPaise)}`).join(' · ')}</div>
              </td>
              <td className="text-right tabular-nums">{rs(i.billPaise)}</td>
              <td className="text-right font-semibold tabular-nums">{rs(i.paidNowPaise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={2} className="pt-3 text-right font-bold">{t('Total received')}</td><td className="pt-3 text-right text-[20px] font-bold tabular-nums">{rs(r.amountPaise)}</td></tr>
        </tfoot>
      </table>

      <p className="mt-2 mb-0 text-[15px]"><b>{lang === 'hi' ? r.amountInWordsHi ?? r.amountInWords : r.amountInWords}</b></p>
      <p className="m-0 text-[15px]">{t('Paid by {mode}', { mode: modeLabel[r.mode] ? t(modeLabel[r.mode]) : r.mode })}{r.reference ? ` · ${t('ref. {ref}', { ref: r.reference })}` : ''}{r.fineWaived ? ` · ${t('late fine waived')}` : ''}</p>
      {!r.voidedAt && <p className="m-0 text-[15px]">{r.stillDuePaise > 0 ? t('Still due after this receipt: {amount}', { amount: rs(r.stillDuePaise) }) : t('No dues left up to this month.')}</p>}
      {r.voidedAt && (
        <p className="mt-3 mb-0 rounded-md bg-danger-soft p-3 text-[15px] text-danger">
          {t('Cancelled on {date}. Reason: {reason}. This money is not counted.', { date: fmtDate(r.voidedAt, lang), reason: r.voidReason })}
        </p>
      )}

      <footer className="mt-10 flex items-end justify-between text-[14px]">
        <span className="text-muted">{t('Received by {name}', { name: r.receivedBy })}</span>
        <span className="border-t border-ink px-6 pt-1">{t('Signature')}</span>
      </footer>
      <p className="mt-4 mb-0 text-center text-[12px] text-muted">{t('Computer-made receipt from Vidya. Please keep it safe.')}</p>
    </article>
  );
}
