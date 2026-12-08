import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { Banner, NeedsSetup, PageHead } from '@/components/ui';
import { getT } from '@/lib/i18n/server';
import type { Me } from '@/lib/types';
import { AdmissionForm } from '../admission-form';
import type { ClassOpt } from '../types';

export default async function NewAdmissionPage() {
  const t = await getT();
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('New admission')} /><NeedsSetup what={t('admit children')} t={t} /></>);
  const cls = await serverApi<{ session: { name: string; status: string } | null; classes: ClassOpt[] }>('/school/classes');
  const canEdit = (me.user.role === 'OWNER' || me.user.role === 'ADMIN') && me.session.status === 'OPEN';
  return (
    <>
      <Link href="/admissions" className="min-h-12 content-center self-start">← {t('Admissions')}</Link>
      <PageHead title={t('New admission')} sub={t('Session {name} · takes about 3 minutes with the parent at the counter', { name: me.session.name })} />
      {!canEdit && <Banner tone="info">{t('Only the owner or office can add admissions.')}</Banner>}
      <AdmissionForm classes={cls.classes} sessionStartYear={Number(me.session.name.slice(0, 4))} canEdit={canEdit} />
    </>
  );
}
