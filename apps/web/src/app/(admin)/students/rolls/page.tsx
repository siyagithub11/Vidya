import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { Card, NeedsSetup, PageHead } from '@/components/ui';
import { RollEditor, type Rolls } from './roll-editor';
import { getT } from '@/lib/i18n/server';

export default async function RollsPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const sp = await searchParams;
  const me = await serverApi<Me>('/auth/me');
  const t = await getT();
  if (!me.session) return (<><PageHead title={t('Roll numbers')} /><NeedsSetup what={t('set roll numbers')} t={t} /></>);
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') return (<><PageHead title={t('Roll numbers')} /><Card><p className="m-0">{t('Only the owner and the office can set roll numbers.')}</p></Card></>);
  const { classes } = await serverApi<{ classes: { id: string; name: string; students: number }[] }>('/school/classes');
  const withKids = classes.filter((c) => c.students > 0);
  const classId = sp.classId && classes.some((c) => c.id === sp.classId) ? sp.classId : withKids[0]?.id;
  const r = classId ? await serverApi<Rolls>(`/classes/${classId}/rolls`) : null;
  return (
    <>
      <Link href="/students" className="min-h-12 content-center self-start">← {t('Students')}</Link>
      <PageHead title={t('Roll numbers')} sub={t('Pick a class, number the students, save. Roll numbers show in attendance and the class register.')} />
      <nav aria-label={t('Classes')} className="flex flex-wrap gap-2">
        {withKids.map((c) => (
          <Link key={c.id} href={`/students/rolls?classId=${c.id}`} aria-current={c.id === classId ? 'page' : undefined}
            className={`inline-flex min-h-12 items-center rounded-md border px-4 font-semibold no-underline ${c.id === classId ? 'border-brand bg-brand-soft text-brand' : 'border-border-strong bg-raised text-ink'}`}>
            {c.name} <span className="ml-1 text-[13px] font-normal text-muted">({c.students})</span>
          </Link>
        ))}
      </nav>
      {r ? <RollEditor key={r.section.id} r={r} /> : <Card><p className="m-0">{t('No students in any class yet.')}</p></Card>}
    </>
  );
}
