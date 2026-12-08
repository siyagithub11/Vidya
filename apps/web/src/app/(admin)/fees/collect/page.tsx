import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { NeedsSetup, PageHead } from '@/components/ui';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { Counter } from './counter';

export default async function CollectPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const sp = await searchParams;
  const t = await getT();
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('Collect fees')} /><NeedsSetup what={t('collect fees')} t={t} /></>);
  return (
    <>
      <Link href="/fees" className="min-h-12 content-center self-start">{t('← Fees')}</Link>
      <PageHead title={t('Collect fees')} sub={t('Find the student, check the dues, take the money, print the receipt.')} />
      <Counter initialStudentId={sp.student ?? null} canWaive={me.user.role === 'OWNER' || me.user.role === 'ADMIN'} />
    </>
  );
}
