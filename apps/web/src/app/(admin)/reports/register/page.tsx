import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { locale } from '@/lib/money';
import { Card, PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, Empty, guard } from '../shared';

type Mark = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' | null;
interface Res {
  cls: string; teacher: string | null; month: string;
  dates: { date: string; closed: string | null; taken: boolean; future: boolean }[];
  rows: { studentId: string; name: string; admissionNo: string; rollNo: number | null; left: string | null; marks: Mark[]; present: number; absent: number; pct: number | null }[];
  daysTaken: number; daysMissed: number;
}
const letter: Record<string, string> = { PRESENT: 'P', ABSENT: 'A', LATE: 'L', LEAVE: 'Lv' };
/** Register letters in Hindi: उपस्थित, अनुपस्थित, देर से, छुट्टी, अवकाश. */
const hiLetter: Record<string, string> = { P: 'उ', A: 'अ', L: 'दे', Lv: 'छु', H: 'अव' };
const tone: Record<string, string> = { ABSENT: 'text-danger font-bold', LEAVE: 'text-info', LATE: 'text-warning' };

export default async function Register({ searchParams }: { searchParams: Promise<{ classId?: string; month?: string }> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const L = (x: string) => (lang === 'hi' ? hiLetter[x] ?? x : x);
  const { block } = await guard('register');
  if (block) return block;
  const { classes } = await serverApi<{ classes: { id: string; name: string; students: number }[] }>('/school/classes');
  const thisMonth = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : thisMonth;
  const classId = sp.classId && classes.some((c) => c.id === sp.classId) ? sp.classId : classes.find((c) => c.students > 0)?.id;
  const d = classId ? await serverApi<Res>(`/reports/register?classId=${classId}&month=${month}`) : null;
  const monthName = new Date(month + '-01T00:00:00Z').toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const cell = (m: Mark, i: number) => (d!.dates[i].closed ? L('H') : m ? L(letter[m]) : '');
  // Keep the number bold: split the sentence around {n}.
  const taken = d ? t(d.daysTaken === 1 ? 'Attendance taken on {n} day.' : 'Attendance taken on {n} days.').split('{n}') : [];
  const csvHead = d ? [t('Roll'), t('Adm. no.'), t('Student'), ...d.dates.map((x) => x.date.slice(8)), t('Present'), t('Absent'), '%'] : [];
  const csvRows = d ? d.rows.map((r) => [r.rollNo ?? '', r.admissionNo, r.name + (r.left != null ? ` (${t('left')})` : ''), ...r.marks.map(cell), r.present, r.absent, r.pct ?? '']) : [];
  return (
    <>
      <Back />
      <PageHead title={t('Attendance register')} sub={d ? `${d.cls} · ${monthName}${d.teacher ? ` · ${t('Class teacher: {name}', { name: d.teacher })}` : ''}` : undefined}
        action={d && <DownloadCsv filename={`attendance-${d.cls.replace(/\s+/g, '')}-${month}`} head={csvHead} rows={csvRows} />} />
      <form action="/reports/register" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 font-semibold">{t('Class')}
          <select name="classId" defaultValue={classId} className="min-h-12 rounded-md border border-border-strong bg-raised px-3">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">{t('Month')}<input type="month" name="month" defaultValue={month} max={thisMonth} className="min-h-12 rounded-md border border-border-strong bg-raised px-3" /></label>
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold">{t('Show')}</button>
      </form>
      {!d ? <Empty>{t('No classes yet.')}</Empty> : (
        <>
          <Card>
            <p className="m-0">
              {taken[0]}<b>{d.daysTaken}</b>{taken[1]}
              {d.daysMissed > 0 && <span className="font-semibold text-danger"> ! {t(d.daysMissed === 1 ? 'Not taken on {n} school day.' : 'Not taken on {n} school days.', { n: d.daysMissed })}</span>}
              <span className="text-muted"> {t('P present · A absent · L late · Lv leave · H holiday/Sunday')}</span>
            </p>
          </Card>
          {d.rows.length === 0 ? <Empty>{t('No students in this class.')}</Empty> : (
            <section className="overflow-x-auto rounded-lg border border-border bg-raised">
              <table className="border-collapse text-[14px]">
                <caption className="sr-only">{t('Attendance register of {cls}, {month}', { cls: d.cls, month: monthName })}</caption>
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-raised">{t('Student')}</th>
                    {d.dates.map((x) => <th key={x.date} title={x.closed ? t(x.closed) : undefined} className={`px-1 text-center ${x.closed ? 'text-muted' : ''}`}>{Number(x.date.slice(8))}</th>)}
                    <th>{L('P')}</th><th>{L('A')}</th><th>%</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r) => (
                    <tr key={r.studentId}>
                      <td className="sticky left-0 whitespace-nowrap bg-raised">
                        {r.rollNo != null && <span className="mr-1 text-muted tabular-nums">{r.rollNo}.</span>}
                        <Link href={`/students/${r.studentId}`} className="font-semibold">{r.name}</Link>
                        {r.left != null && <span className="ml-1 text-[12px] text-muted">({t('left')})</span>}
                      </td>
                      {r.marks.map((m, i) => <td key={i} className={`px-1 text-center ${d.dates[i].closed ? 'bg-sunken text-muted' : m ? tone[m] ?? '' : ''}`}>{cell(m, i)}</td>)}
                      <td className="tabular-nums">{r.present}</td><td className="tabular-nums">{r.absent}</td><td className="tabular-nums">{r.pct == null ? '—' : r.pct + '%'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}
