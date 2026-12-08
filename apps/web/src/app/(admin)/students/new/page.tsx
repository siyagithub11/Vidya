import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { Card, NeedsSetup, PageHead } from '@/components/ui';
import { StudentForm } from '@/components/student-form';
import { getT } from '@/lib/i18n/server';

export default async function NewStudent() {
  const { classes, session } = await serverApi<{ session: { name: string } | null; classes: { id: string; name: string }[] }>('/school/classes');
  const t = await getT();
  if (!session || classes.length === 0) return (<><PageHead title={t('Add a student')} /><NeedsSetup what={t('add students')} t={t} /></>);
  return (
    <>
      <Link href="/students" className="min-h-12 content-center self-start">← {t('Students')}</Link>
      <PageHead title={t('Add a student')} sub={t('Joins session {name}', { name: session.name })} />
      <Card><StudentForm classes={classes} /></Card>
    </>
  );
}
