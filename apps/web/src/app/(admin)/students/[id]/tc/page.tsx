import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { fmtDate, rs } from '@/lib/money';
import { numberInWordsHi } from '@vidya/db/money';
import { getLang } from '@/lib/i18n/server';
import { hiMonth, makeT, type Lang } from '@/lib/i18n/core';
import { PrintButton } from './print-button';

interface Tc {
  school: { name: string; board: string | null; udise: string | null; address: string; phone: string | null; email: string | null };
  tcNo: string; issuedOn: string; issuedBy: string | null;
  student: {
    name: string; admissionNo: string; dob: string | null; gender: 'MALE' | 'FEMALE' | 'OTHER' | null; guardianName: string | null; motherName: string | null; rte: boolean;
    admittedOn: string | null; firstClass: string | null; lastClass: string | null; lastSession: string | null; leftOn: string | null; reason: string | null; conduct: string | null;
  };
  attendance: { present: number; total: number } | null;
  duesPaise: number; duesInWords: string | null; duesInWordsHi?: string | null;
}

// i18n-keys
const gender = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' } as const;

const dobWords = (d: string, lang: Lang) => {
  const x = new Date(d);
  if (lang === 'hi') return `${numberInWordsHi(x.getUTCDate())} ${hiMonth(x.getUTCMonth())} ${numberInWordsHi(x.getUTCFullYear())}`;
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty'];
  const day = x.getUTCDate();
  const dw = day < 20 ? ones[day] : `${tens[Math.floor(day / 10)]}${day % 10 ? '-' + ones[day % 10] : ''}`;
  const month = x.toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });
  const y = x.getUTCFullYear();
  const yw = y >= 2000 ? `Two Thousand${y % 100 ? ' ' + (y % 100 < 20 ? ones[y % 100] : `${['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'][Math.floor((y % 100) / 10)]}${y % 10 ? '-' + ones[y % 10] : ''}`) : ''}` : String(y);
  return `${dw} ${month} ${yw}`;
};

/** Printable Transfer Certificate (A4). Fields follow the usual CBSE / state TC. */
export default async function TcPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [tc, lang] = await Promise.all([serverApi<Tc>(`/students/${id}/tc`), getLang()]);
  const t = makeT(lang);
  const s = tc.student;
  const date = (d: string | null) => fmtDate(d, lang);
  const rows: [string, React.ReactNode][] = [
    [t('Name of the student'), <b key="n">{s.name}</b>],
    [t('Admission no.'), s.admissionNo],
    [t("Father's / guardian's name"), s.guardianName ?? '—'],
    [t("Mother's name"), s.motherName ?? '—'],
    [t('Gender'), s.gender ? t(gender[s.gender]) : '—'],
    [t('Date of birth (as in the admission register)'), s.dob ? <>{date(s.dob)} <span className="text-muted">({dobWords(s.dob, lang)})</span></> : '—'],
    [t('Date of admission, and class'), `${date(s.admittedOn)}${s.firstClass ? `, ${t('Class {cls}', { cls: s.firstClass })}` : ''}`],
    [t('Class in which the student last studied'), s.lastClass ? t('Class {cls} (session {session})', { cls: s.lastClass, session: s.lastSession }) : '—'],
    [t('Seat type'), s.rte ? t('RTE (25% quota)') : t('General')],
    [t('School days attended in the last session'), tc.attendance ? t('{present} of {total} days attendance was taken', { present: tc.attendance.present, total: tc.attendance.total }) : t('Not recorded')],
    [t('Date the student left the school'), date(s.leftOn)],
    [t('Reason for leaving'), s.reason ?? '—'],
    [t('General conduct'), s.conduct ?? '—'],
    [t('Whether all school dues are paid'), tc.duesPaise ? t('No — {amount} ({words}) pending on the date of issue', { amount: rs(tc.duesPaise), words: (lang === 'hi' ? tc.duesInWordsHi : null) ?? tc.duesInWords }) : t('Yes, up to the date of leaving')],
    [t('Date of issue of this certificate'), date(tc.issuedOn)],
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={`/students/${id}`} className="min-h-12 content-center">← {s.name}</Link>
        <span className="flex-1" />
        <PrintButton auto={sp.print === '1'} path={`/students/${id}/tc`} />
      </div>
      <article className="receipt mx-auto w-full max-w-[760px] rounded-lg border border-border bg-raised p-8 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="border-b-2 border-ink pb-3 text-center">
          <h1 className="m-0 font-display text-[26px] leading-tight font-bold">{tc.school.name}</h1>
          {tc.school.address && <p className="m-0 text-[14px]">{tc.school.address}</p>}
          <p className="m-0 text-[13px] text-muted">{[tc.school.board && `${tc.school.board}`, tc.school.udise && `UDISE ${tc.school.udise}`, tc.school.phone && t('Phone {phone}', { phone: tc.school.phone })].filter(Boolean).join(' · ')}</p>
          <h2 className="mt-3 mb-0 text-[20px] font-bold tracking-wide uppercase">{t('Transfer Certificate')}</h2>
        </header>
        <p className="my-3 flex justify-between text-[15px]"><span>{t('TC no.')} <b>{tc.tcNo}</b></span><span>{t('Adm. no.')} <b>{s.admissionNo}</b></span></p>
        <table className="w-full border-collapse text-[15px]">
          <tbody>
            {rows.map(([k, v], i) => (
              <tr key={k}>
                <td className="w-8 align-top text-muted tabular-nums">{i + 1}.</td>
                <td className="w-[46%] align-top">{k}</td>
                <td className="align-top">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <footer className="mt-16 grid grid-cols-3 gap-6 text-center text-[14px]">
          <span className="border-t border-ink pt-1">{t('Prepared by')}{tc.issuedBy ? ` (${tc.issuedBy})` : ''}</span>
          <span className="border-t border-ink pt-1">{t('Checked by')}</span>
          <span className="border-t border-ink pt-1">{t('Principal (with seal)')}</span>
        </footer>
        <p className="mt-6 mb-0 text-center text-[12px] text-muted">{t('Computer-made certificate from Vidya. Any change by hand makes it invalid.')}</p>
      </article>
    </>
  );
}
