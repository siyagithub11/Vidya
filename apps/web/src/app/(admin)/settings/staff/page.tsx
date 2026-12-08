import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import { PageHead } from '@/components/ui';
import { StaffTable, type Staff } from './staff-table';

export default async function StaffPage() {
  const t = await getT();
  const staff = await serverApi<Staff[]>('/staff');
  return (
    <>
      <PageHead title={t('Staff & roles')} sub={t('Everyone who can log in to Vidya for this school')} />
      <StaffTable initial={staff} />
    </>
  );
}
