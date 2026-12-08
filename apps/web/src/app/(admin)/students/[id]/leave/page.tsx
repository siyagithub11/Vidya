import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { Card, PageHead } from '@/components/ui';
import { LeaveForm, type Leaving } from './leave-form';
import { getT } from '@/lib/i18n/server';

export default async function LeavePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await serverApi<Me>('/auth/me');
  const t = await getT();
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') {
    return (<><PageHead title={t('Leaves school')} /><Card><p className="m-0">{t('Only the owner and the office can mark a student as left or issue a TC.')}</p></Card></>);
  }
  const d = await serverApi<Leaving>(`/students/${id}/leaving`);
  return (
    <>
      <Link href={`/students/${id}`} className="min-h-12 content-center self-start">← {d.student.name}</Link>
      <PageHead
        title={d.student.status === 'ACTIVE' ? t('Leaves school') : t('Left school')}
        sub={`${d.student.name} · ${d.cls ? t('Class {cls}', { cls: d.cls }) : t('no class')} · ${t('Adm. no.')} ${d.student.admissionNo}`}
      />
      <LeaveForm d={d} />
    </>
  );
}
