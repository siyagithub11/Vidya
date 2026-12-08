import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { Card, Chip, PageHead } from '@/components/ui';
import { feeTone, feeWord, type FeeState } from './fees';

interface MyClass {
  session: string;
  classes: { id: string; name: string; students: { id: string; name: string; admissionNo: string; rollNo: number | null; guardianName: string | null; guardianPhone: string | null; days: number; present: number; absent: number; pct: number | null; fees: FeeState }[] }[];
}

export default async function MyClassPage() {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  if (me.user.role !== 'TEACHER') return (<><PageHead title={t('My class')} /><Card><p className="m-0">{t('This page is for class teachers. The office sees every class in Students.')}</p></Card></>);
  const d = await serverApi<MyClass>('/my-class');
  return (
    <>
      <PageHead title={t('My class')} sub={t('Your students, their parents’ phone, attendance this session and whether fees are due. Fee amounts are with the office.')} />
      {d.classes.length === 0 && <Card><p className="m-0">{t('You are not a class teacher yet. Ask the office to set your class in Attendance → Class teachers.')}</p></Card>}
      {d.classes.map((c) => {
        const low = c.students.filter((s) => s.pct != null && s.pct < 75 && s.days >= 5).length;
        return (
          <Card key={c.id} className="flex flex-col gap-3">
            <header className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Class {cls}', { cls: c.name })} · {t(c.students.length === 1 ? '{n} student' : '{n} students', { n: c.students.length })}</h2>
              {low > 0 && <Chip tone="danger">! {t('{n} below 75%', { n: low })}</Chip>}
              <Link href={`/attendance/${c.id}`} className="inline-flex min-h-12 items-center font-semibold">{t('Take attendance')} →</Link>
            </header>
            <ul className="m-0 flex list-none flex-col p-0">
              {c.students.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 last:border-0">
                  <span className="w-8 shrink-0 text-right text-[14px] text-muted tabular-nums">{s.rollNo ?? '—'}</span>
                  <span className="min-w-0 flex-1">
                    <Link href={`/my-class/${s.id}`} className="font-semibold">{s.name}</Link>
                    <span className="block text-[13px] text-muted">
                      {s.guardianName ?? t('Parent')}{s.guardianPhone && <> · <a href={`tel:${s.guardianPhone}`} className="tabular-nums">{s.guardianPhone}</a></>}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {s.days > 0 ? <Chip tone={s.pct != null && s.pct < 75 && s.days >= 5 ? 'danger' : 'neutral'}>{t('{pct}% present', { pct: s.pct ?? 0 })}</Chip> : <Chip>{t('No attendance yet')}</Chip>}
                    <Chip tone={feeTone[s.fees]}>{t(feeWord[s.fees])}</Chip>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </>
  );
}
