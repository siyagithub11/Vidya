import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { NeedsSetup, PageHead } from '@/components/ui';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { StructureEditor, type Structure } from './editor';

export default async function StructurePage() {
  const t = await getT();
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('Fee structure')} /><NeedsSetup what={t('set fees')} t={t} /></>);
  const s = await serverApi<Structure>('/fees/structure');
  const canEdit = (me.user.role === 'OWNER' || me.user.role === 'ADMIN') && s.session.status === 'OPEN';
  return (
    <>
      <Link href="/fees" className="min-h-12 content-center self-start">{t('← Fees')}</Link>
      <PageHead title={t('Fee structure')} sub={t('Session {session} · fees for each class, in rupees', { session: s.session.name })} />
      <StructureEditor initial={s} canEdit={canEdit} />
    </>
  );
}
