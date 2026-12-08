import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import { PageHead } from '@/components/ui';
import type { Plan } from '../types';
import { PlanEditor } from './plan-editor';

export default async function ClassPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, t] = await Promise.all([serverApi<Plan>(`/new-year/classes/${id}`), getT()]);
  return (
    <>
      <Link href="/new-year" className="min-h-12 content-center self-start">← {t('Next school year')}</Link>
      <PageHead title={t('{cls}: class in {name}', { cls: p.cls.name, name: p.next.name })} sub={p.cls.top ? t('This is the last class: students pass out by default. Pick a class only for a student who stays.') : t('Everyone goes to the next class by default. Change only the students who stay or are not coming back.')} />
      <PlanEditor p={p} />
    </>
  );
}
