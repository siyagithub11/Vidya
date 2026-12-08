import { Fragment } from 'react';
import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { fmtDate } from '@/lib/money';
import { Card, Chip } from '@/components/ui';
import { MonthGrid, type MonthDays } from '@/components/month-grid';
import { feeTone, feeWord, type FeeState } from '../fees';

interface Kid {
  student: { id: string; name: string; admissionNo: string; dob: string | null; gender: 'MALE' | 'FEMALE' | 'OTHER' | null; guardianName: string | null; guardianPhone: string | null; address: string | null; rollNo: number | null; cls: string };
  attendance: { session: null | { days: number; present: number; absent: number; late: number; leave: number; pct: number | null }; month: MonthDays };
  fees: FeeState;
}
// i18n-keys
const gender = { MALE: 'Boy', FEMALE: 'Girl', OTHER: 'Other' } as const;

export default async function MyStudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const [{ id }, sp, lang] = await Promise.all([params, searchParams, getLang()]);
  const t = makeT(lang);
  const k = await serverApi<Kid>(`/my-class/students/${id}${sp.month ? `?month=${encodeURIComponent(sp.month)}` : ''}`);
  const s = k.student;
  const sess = k.attendance.session;
  const m = k.attendance.month;
  const rows: [string, React.ReactNode][] = [
    [t('Parent'), s.guardianName ?? '—'],
    [t('Phone'), s.guardianPhone ? <a href={`tel:${s.guardianPhone}`} className="font-semibold tabular-nums">{s.guardianPhone}</a> : '—'],
    [t('Date of birth'), fmtDate(s.dob, lang)],
    [t('Gender'), s.gender ? t(gender[s.gender]) : '—'],
    [t('Address'), s.address ?? '—'],
  ];
  return (
    <>
      <Link href="/my-class" className="min-h-12 content-center self-start">← {t('My class')}</Link>
      <header>
        <h1 className="m-0 font-display text-[26px] leading-[34px] font-semibold">{s.name}</h1>
        <p className="m-0 text-muted">{t('Class {cls}', { cls: s.cls })}{s.rollNo != null ? ` · ${t('Roll no.')} ${s.rollNo}` : ''} · {t('Adm. no.')} {s.admissionNo}</p>
      </header>
      <Card>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          {rows.map(([a, b]) => (<Fragment key={a}><dt className="text-muted">{a}</dt><dd className="m-0">{b}</dd></Fragment>))}
          <dt className="text-muted">{t('Fees')}</dt><dd className="m-0"><Chip tone={feeTone[k.fees]}>{t(feeWord[k.fees])}</Chip></dd>
        </dl>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Attendance')}</h2>
        {sess && sess.days > 0 && (
          <p className="m-0 text-[15px]">
            {t('This session: {pct}% present ({a} of {b} days)', { pct: sess.pct ?? 0, a: sess.present, b: sess.days })}
            {sess.pct != null && sess.pct < 75 && sess.days >= 5 && <> <Chip tone="danger">! {t('Below 75%')}</Chip></>}
          </p>
        )}
        <MonthGrid m={m} lang={lang} />
      </Card>
    </>
  );
}
