import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { Card, NeedsSetup, PageHead } from '@/components/ui';
import { getT } from '@/lib/i18n/server';
import { ClassLogins, type ClassRows } from './class-logins';

export default async function ParentLoginsPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const sp = await searchParams;
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  if (!me.session) return (<><PageHead title={t('Parent logins')} /><NeedsSetup what={t('add students')} t={t} /></>);
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') return (<><PageHead title={t('Parent logins')} /><Card><p className="m-0">{t('Only the owner and the office can make parent logins.')}</p></Card></>);
  const { classes } = await serverApi<{ classes: { id: string; name: string; students: number }[] }>('/school/classes');
  const withKids = classes.filter((c) => c.students > 0);
  const classId = sp.classId && classes.some((c) => c.id === sp.classId) ? sp.classId : withKids[0]?.id;
  const r = classId ? await serverApi<ClassRows>(`/parent-logins/classes/${classId}`) : null;
  return (
    <>
      <Link href="/students" className="min-h-12 content-center self-start print:hidden">← {t('Students')}</Link>
      <div className="print:hidden">
        <PageHead title={t('Parent logins')} sub={t('Parents log in on their phone to see attendance, fees and receipts. Make logins for a whole class, print the slips, and send them home.')} />
      </div>
      <nav aria-label={t('Classes')} className="flex flex-wrap gap-2 print:hidden">
        {withKids.map((c) => (
          <Link key={c.id} href={`/students/parent-logins?classId=${c.id}`} aria-current={c.id === classId ? 'page' : undefined}
            className={`inline-flex min-h-12 items-center rounded-md border px-4 font-semibold no-underline ${c.id === classId ? 'border-brand bg-brand-soft text-brand' : 'border-border-strong bg-raised text-ink'}`}>
            {c.name} <span className="ml-1 text-[13px] font-normal text-muted">({c.students})</span>
          </Link>
        ))}
      </nav>
      {r && classId ? <ClassLogins key={classId} classId={classId} r={r} school={me.school.name} /> : <Card><p className="m-0">{t('No students in any class yet.')}</p></Card>}
    </>
  );
}
